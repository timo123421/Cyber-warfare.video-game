import asyncio
import json
import os
import secrets
import string
from datetime import datetime
from typing import Dict, List, Optional

import redis.asyncio as aioredis

from .database import SessionLocal
from . import models

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
MAX_TICKS = 20  # 20 × 15s = 5-minute match


class MatchRoom:
    def __init__(self, match_id: int, match_code: str, scenario_tier: int):
        self.match_id = match_id
        self.match_code = match_code
        self.scenario_tier = scenario_tier
        self.status = "lobby"  # lobby | active | finished
        self.redis_channel = f"match:{match_id}:telemetry"

        # Lazy-imported to avoid circular deps at module load
        self._engine = None

        # Prompt buffer: keyed by team, cleared after each tick
        self.prompt_buffer: Dict[str, List[str]] = {
            "red": [],
            "blue": [],
            "purple": [],
        }
        self._prompt_lock = asyncio.Lock()
        self._tick_task: Optional[asyncio.Task] = None

    async def initialize(self):
        from .engine import SimulationEngine
        self._engine = SimulationEngine()
        await self._engine.initialize()

    async def add_prompt(self, team: str, prompt_text: str):
        async with self._prompt_lock:
            self.prompt_buffer[team].append(prompt_text)

    def drain_prompts(self, team: str) -> str:
        """Return all buffered prompts as a numbered list and clear the buffer."""
        prompts = self.prompt_buffer.get(team, [])
        self.prompt_buffer[team] = []
        if not prompts:
            return ""
        return "\n".join(
            f"[Player directive {i + 1}]: {p}" for i, p in enumerate(prompts)
        )

    async def start_tick_loop(self):
        self.status = "active"
        self._tick_task = asyncio.create_task(self._tick_loop())

    async def _tick_loop(self):
        from .scoring import calculate_tick_scores

        redis_client = aioredis.from_url(REDIS_URL)

        try:
            while self.status == "active" and self._engine.tick_id < MAX_TICKS:
                prompt_contexts = {
                    "red": self.drain_prompts("red"),
                    "blue": self.drain_prompts("blue"),
                    "purple": self.drain_prompts("purple"),
                }

                try:
                    tick_outcomes = await self._engine.run_tick_multiplayer(
                        match_id=self.match_id,
                        prompt_contexts=prompt_contexts,
                        redis_channel=self.redis_channel,
                    )
                except Exception as tick_err:
                    print(f"[MatchRoom {self.match_id}] Tick error: {tick_err}")
                    # Continue loop; engine already published mock telemetry as fallback
                    await asyncio.sleep(15)
                    continue

                db = SessionLocal()
                try:
                    score_deltas = calculate_tick_scores(
                        self.match_id,
                        self._engine.tick_id,
                        tick_outcomes,
                        db,
                    )
                    # Publish score update on same channel
                    await redis_client.publish(
                        self.redis_channel,
                        json.dumps({"type": "SCORE_UPDATE", "deltas": score_deltas}),
                    )
                except Exception as score_err:
                    print(f"[MatchRoom {self.match_id}] Score error: {score_err}")
                finally:
                    db.close()

                await asyncio.sleep(15)

            await self._finalize_match(redis_client)
        except Exception as loop_err:
            print(f"[MatchRoom {self.match_id}] Fatal tick loop error: {loop_err}")
        finally:
            await redis_client.aclose()

    async def _finalize_match(self, redis_client):
        self.status = "finished"

        db = SessionLocal()
        try:
            # Aggregate final scores from MatchPlayer rows
            players = (
                db.query(models.MatchPlayer)
                .filter(models.MatchPlayer.match_id == self.match_id)
                .all()
            )
            team_totals: Dict[str, int] = {"red": 0, "blue": 0, "purple": 0}
            for p in players:
                team_totals[p.team] = team_totals.get(p.team, 0) + p.total_score

            winner = max(team_totals, key=lambda t: team_totals[t])

            db.query(models.Match).filter(
                models.Match.id == self.match_id
            ).update(
                {
                    "status": "finished",
                    "finished_at": datetime.utcnow(),
                    "final_scores": team_totals,
                },
                synchronize_session=False,
            )
            db.commit()
        finally:
            db.close()

        await redis_client.publish(
            self.redis_channel,
            json.dumps(
                {
                    "type": "MATCH_FINISHED",
                    "winner": winner,
                    "final_scores": team_totals,
                }
            ),
        )

    async def end_match(self):
        """Manually end the match early."""
        self.status = "finished"
        if self._tick_task:
            self._tick_task.cancel()


VALID_ICE = {"tripwire", "blackhole", "counter_trace"}
VALID_NODE_TYPES = {"honeypot", "firewall", "ice_tripwire", "ice_blackhole", "ice_counter_trace"}
BUILD_PHASE_SECONDS = 60
SIEGE_TRACE_SECS = 600       # 10 minutes — Defender wins if attacker doesn't breach in time
SIEGE_VAULT_WIN = 100.0      # Attacker wins when vault breach reaches 100%
DEFENDER_ALERT_REDUCTION = 30  # Seconds removed from trace timer per Defender response


class SiegeRoom(MatchRoom):
    """
    MatchRoom subclass for asymmetric 1v1/2v2 siege matches.
    Adds a 60-second pre-game build phase where the Defender places topology items.
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int):
        super().__init__(match_id, match_code, scenario_tier)
        self.build_phase: bool = True
        self.topology_patches: List[dict] = []
        self._build_task: Optional[asyncio.Task] = None
        self.trace_timer_secs: int = SIEGE_TRACE_SECS
        self.vault_breach_pct: float = 0.0

    def add_topology_patch(self, node_type: str, position: dict) -> bool:
        """
        Place a topology item during the build phase.
        Returns True if accepted, False if build phase is over or invalid type.
        """
        if not self.build_phase:
            return False
        if node_type not in VALID_NODE_TYPES:
            return False
        self.topology_patches.append({"node_type": node_type, "position": position})
        return True

    async def start_build_phase(self):
        """Start the 60-second build timer. Transitions to active on expiry."""
        self._build_task = asyncio.create_task(self._build_timer())

    async def _build_timer(self):
        await asyncio.sleep(BUILD_PHASE_SECONDS)
        self.build_phase = False
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            await redis_client.publish(
                self.redis_channel,
                json.dumps({"type": "BUILD_PHASE_END", "topology": self.topology_patches}),
            )
        finally:
            await redis_client.aclose()
        # Start siege tick loop (overrides parent)
        self.status = "active"
        self._tick_task = asyncio.create_task(self._siege_tick_loop())

    async def _siege_tick_loop(self):
        """
        Siege-specific tick loop.
        - Trace timer counts down 15s per tick (+ extra 30s per Defender alert response)
        - Attacker breach actions increment vault_breach_pct
        - Defender wins when trace_timer_secs <= 0
        - Attacker wins when vault_breach_pct >= 100
        """
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            while self.status == "active":
                red_prompt = self.drain_prompts("red")
                blue_prompt = self.drain_prompts("blue")

                # Advance trace timer
                self.trace_timer_secs -= 15
                if blue_prompt:
                    # Defender alert response — buys extra time
                    self.trace_timer_secs -= DEFENDER_ALERT_REDUCTION

                # Attacker breach progress
                if red_prompt:
                    import random as _r
                    self.vault_breach_pct = min(
                        SIEGE_VAULT_WIN, self.vault_breach_pct + _r.uniform(8.0, 14.0)
                    )

                state_msg = {
                    "type": "SIEGE_STATE",
                    "trace_timer_secs": max(0, self.trace_timer_secs),
                    "vault_breach_pct": round(self.vault_breach_pct, 1),
                    "topology": self.topology_patches,
                }
                await redis_client.publish(self.redis_channel, json.dumps(state_msg))

                # Win conditions
                if self.vault_breach_pct >= SIEGE_VAULT_WIN:
                    await self._siege_end(redis_client, winner="attacker")
                    return
                if self.trace_timer_secs <= 0:
                    await self._siege_end(redis_client, winner="defender")
                    return

                await asyncio.sleep(15)

            await self._siege_end(redis_client, winner="defender")
        finally:
            await redis_client.aclose()

    async def _siege_end(self, redis_client, winner: str):
        self.status = "finished"
        await redis_client.publish(
            self.redis_channel,
            json.dumps({
                "type": "MATCH_FINISHED",
                "winner": winner,
                "vault_breach_pct": round(self.vault_breach_pct, 1),
                "trace_timer_secs": max(0, self.trace_timer_secs),
            }),
        )


RACE_CIVILIAN_NODES = 50
RACE_CORPORATE_NODES = 20
RACE_TICK_SECS = 8
RACE_DURATION_SECS = 900   # 15 minutes
CORPORATE_SCORE_MULT = 3   # corporate nodes worth 3× civilian


def _build_race_map() -> List[dict]:
    nodes = []
    for i in range(RACE_CIVILIAN_NODES):
        nodes.append({
            "id": f"civ_{i}",
            "type": "civilian",
            "owner": None,
            "infection_strength": 0,
        })
    for i in range(RACE_CORPORATE_NODES):
        nodes.append({
            "id": f"corp_{i}",
            "type": "corporate",
            "owner": None,
            "infection_strength": 0,
        })
    return nodes


class DarknetRaceRoom(MatchRoom):
    """
    Free-for-all botnet infection race. Players individually own nodes.
    No teams — winner has most (weighted) nodes when 15-min timer expires.
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int):
        super().__init__(match_id, match_code, scenario_tier)
        self.nodes: List[dict] = _build_race_map()
        self.time_remaining: int = RACE_DURATION_SECS
        # Map player_id → prompt buffer (individual, not team-based)
        self.player_prompts: Dict[int, List[str]] = {}

    def register_player(self, player_id: int):
        if player_id not in self.player_prompts:
            self.player_prompts[player_id] = []

    async def add_player_prompt(self, player_id: int, text: str):
        async with self._prompt_lock:
            self.player_prompts.setdefault(player_id, []).append(text)

    def infect_node(self, player_id: int, node_id: str, strength: float) -> bool:
        """Infect a node. Returns True if ownership changed or strengthened."""
        node = next((n for n in self.nodes if n["id"] == node_id), None)
        if not node:
            return False
        if node["owner"] is None or strength > node["infection_strength"]:
            node["owner"] = player_id
            node["infection_strength"] = min(100.0, strength)
            return True
        return False

    def steal_node(self, attacker_id: int, node_id: str, attack_strength: float) -> bool:
        """Attacker reduces defender's infection; flips ownership if attack > current strength."""
        node = next((n for n in self.nodes if n["id"] == node_id), None)
        if not node or node["owner"] == attacker_id or node["owner"] is None:
            return False
        if attack_strength > node["infection_strength"]:
            # Attacker is stronger — flip ownership
            node["owner"] = attacker_id
            node["infection_strength"] = attack_strength - node["infection_strength"]
            return True
        else:
            # Defender holds, but weakened
            node["infection_strength"] -= attack_strength * 0.3
            return False

    def scores(self) -> Dict[int, int]:
        totals: Dict[int, int] = {}
        for n in self.nodes:
            if n["owner"] is not None:
                mult = CORPORATE_SCORE_MULT if n["type"] == "corporate" else 1
                totals[n["owner"]] = totals.get(n["owner"], 0) + mult
        return totals

    async def start_tick_loop(self):
        self.status = "active"
        self._tick_task = asyncio.create_task(self._race_tick_loop())

    async def _race_tick_loop(self):
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            while self.status == "active" and self.time_remaining > 0:
                await asyncio.sleep(RACE_TICK_SECS)
                self.time_remaining = max(0, self.time_remaining - RACE_TICK_SECS)

                # Auto-spread: each owned node weakly infects adjacent unowned nodes
                import random as _r
                for node in self.nodes:
                    if node["owner"] is not None and node["infection_strength"] > 50:
                        candidates = [n for n in self.nodes if n["owner"] is None]
                        if candidates:
                            target = _r.choice(candidates)
                            target["owner"] = node["owner"]
                            target["infection_strength"] = _r.uniform(10.0, 25.0)

                current_scores = self.scores()
                state_msg = {
                    "type": "RACE_STATE",
                    "time_remaining": self.time_remaining,
                    "scores": current_scores,
                    "nodes": self.nodes,
                }
                await redis_client.publish(self.redis_channel, json.dumps(state_msg))

            # Match over
            final_scores = self.scores()
            winner_id = max(final_scores, key=lambda k: final_scores[k]) if final_scores else None
            self.status = "finished"
            await redis_client.publish(
                self.redis_channel,
                json.dumps({
                    "type": "MATCH_FINISHED",
                    "winner": str(winner_id),
                    "final_scores": {str(k): v for k, v in final_scores.items()},
                }),
            )
        finally:
            await redis_client.aclose()


SCAN_REVEAL_THRESHOLD = 3

# ─── HEIST ROLE SYSTEM ────────────────────────────────────────────────────────

HEIST_ROLES: dict = {
    "scrapper":  ["brute_force", "firewall_smash", "ddos_burst"],
    "ghost":     ["silent_bypass", "camera_loop", "log_wipe"],
    "overwatch": ["jam_reinforcements", "share_resources", "boost_teammate"],
}

GHOST_ALERT_PENALTY = 30  # alert jump when Ghost is detected

_GHOST_REGIONS = ["NA-EAST", "NA-WEST", "EU-CENTRAL", "EU-NORTH", "APAC-EAST", "APAC-SOUTH", "SA-NORTH", "AF-SOUTH"]
_GHOST_OS = ["Linux/Debian", "Windows Server 2019", "FreeBSD 13", "Alpine Linux", "CentOS 7", "Ubuntu 22.04"]
_GHOST_PORTS = [
    [22, 80, 443],
    [22, 3306, 8080],
    [80, 443, 8443],
    [21, 22, 25, 110],
    [22, 6379, 27017],
    [443, 8080, 9090],
]


def _generate_ghost_address() -> str:
    return "0x" + secrets.token_hex(4).upper()


class HeistRoom(MatchRoom):
    """
    Co-op PvE heist match. Up to 4 players, each with a role.
    Stages advance when all role objectives for the stage are met.
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int, heist_id: str):
        super().__init__(match_id, match_code, scenario_tier)
        self.heist_id = heist_id
        self.player_roles: Dict[int, str] = {}
        self.current_stage: int = 0
        self.alert_level: float = 0.0
        self.stage_objectives_done: Dict[int, set] = {}  # stage_idx → set of roles that completed
        self._heist_def: Optional[dict] = self._load_heist(heist_id)
        self.boost_pending: Dict[int, float] = {}  # player_id → bonus success prob

    @staticmethod
    def _load_heist(heist_id: str) -> Optional[dict]:
        import json, os
        path = os.path.join(os.path.dirname(__file__), "missions", "heists.json")
        with open(path) as f:
            data = json.load(f)
        return next((h for h in data["heists"] if h["id"] == heist_id), None)

    def assign_role(self, player_id: int, role: str) -> bool:
        if role not in HEIST_ROLES:
            return False
        self.player_roles[player_id] = role
        return True

    def validate_action(self, player_id: int, action: str) -> bool:
        role = self.player_roles.get(player_id)
        if not role:
            return False
        return action in HEIST_ROLES[role]

    def process_heist_action(self, player_id: int, action: str) -> dict:
        """Process a single player action within the current stage. Returns result dict."""
        import random as _r

        role = self.player_roles.get(player_id)
        if not role:
            return {"error": "player_not_registered"}
        if not self.validate_action(player_id, action):
            return {"error": "Role cannot perform this action", "allowed": HEIST_ROLES.get(role, [])}

        if not self._heist_def or self.current_stage >= len(self._heist_def["stages"]):
            return {"error": "heist_complete_or_invalid"}

        stage = self._heist_def["stages"][self.current_stage]

        # Base noise per action
        noise_map = {"brute_force": 20.0, "ddos_burst": 25.0, "firewall_smash": 18.0,
                     "silent_bypass": 4.0, "camera_loop": 5.0, "log_wipe": 3.0,
                     "jam_reinforcements": 8.0, "share_resources": 0.0, "boost_teammate": 0.0}
        noise = noise_map.get(action, 10.0) * _r.uniform(0.8, 1.2)

        # Ghost caught check (random 15% chance if ghost action is noisy roll)
        ghost_caught = False
        if role == "ghost" and noise > 5.5:
            if _r.random() < 0.12:
                ghost_caught = True
                self.alert_level = min(100.0, self.alert_level + GHOST_ALERT_PENALTY)

        if not ghost_caught:
            self.alert_level = min(100.0, self.alert_level + noise)

        # Overwatch boost — gives next action of target a bonus
        if action == "boost_teammate":
            for pid in self.player_roles:
                if pid != player_id:
                    self.boost_pending[pid] = self.boost_pending.get(pid, 0) + 0.20

        # Success probability
        base_prob = {"brute_force": 0.6, "firewall_smash": 0.65, "ddos_burst": 0.7,
                     "silent_bypass": 0.85, "camera_loop": 0.88, "log_wipe": 0.82,
                     "jam_reinforcements": 0.75, "share_resources": 1.0, "boost_teammate": 1.0}.get(action, 0.7)
        bonus = self.boost_pending.pop(player_id, 0.0)
        success_prob = min(0.97, base_prob + bonus)
        success = not ghost_caught and _r.random() < success_prob

        # Mark role objective complete for this stage
        if success and not ghost_caught:
            if self.current_stage not in self.stage_objectives_done:
                self.stage_objectives_done[self.current_stage] = set()
            self.stage_objectives_done[self.current_stage].add(role)

        # Check if stage is complete (all roles with objectives in this stage done)
        stage_roles_needed = set(stage["objectives"].keys())
        roles_present = set(self.player_roles.values())
        roles_done = self.stage_objectives_done.get(self.current_stage, set())
        stage_complete = stage_roles_needed.intersection(roles_present).issubset(roles_done)

        event = "TICK"
        if stage_complete:
            self.current_stage += 1
            if self.current_stage >= len(self._heist_def["stages"]):
                self.status = "finished"
                event = "HEIST_COMPLETE"
            else:
                event = "STAGE_ADVANCE"

        if self.alert_level >= 100.0:
            self.status = "finished"
            event = "HEIST_FAILED"

        return {
            "event": event,
            "role": role,
            "action": action,
            "success": success,
            "ghost_caught": ghost_caught,
            "alert_level": round(self.alert_level, 1),
            "current_stage": self.current_stage,
            "stage_name": self._heist_def["stages"][min(self.current_stage, len(self._heist_def["stages"]) - 1)]["name"],
            "stage_objectives_done": list(self.stage_objectives_done.get(self.current_stage - (1 if stage_complete else 0), set())),
        }


class GhostMachineRoom(MatchRoom):
    """
    Ranked blind 1v1 mode. Each player has a hidden ghost_address.
    Scanning reveals partial intel. 3 successful scans on same target reveals full address.
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int):
        super().__init__(match_id, match_code, scenario_tier)
        # ghost_address per player_id
        self.ghost_addresses: Dict[int, str] = {}
        # scan_counts[attacker_id][target_id] = count
        self.scan_counts: Dict[int, Dict[int, int]] = {}
        # revealed[attacker_id][target_id] = True once threshold reached
        self.revealed: Dict[int, Dict[int, bool]] = {}
        # Cached partial intel so it's consistent across scans
        self._intel_cache: Dict[int, dict] = {}
        # Player health / attack points
        self.player_hp: Dict[int, int] = {}
        self.attack_log: Dict[int, list] = {}

    def register_ghost_player(self, player_id: int):
        if player_id not in self.ghost_addresses:
            import random as _r
            self.ghost_addresses[player_id] = _generate_ghost_address()
            self.scan_counts[player_id] = {}
            self.revealed[player_id] = {}
            self.player_hp[player_id] = 100
            self.attack_log[player_id] = []
            # Generate stable partial intel for this player
            self._intel_cache[player_id] = {
                "region": _r.choice(_GHOST_REGIONS),
                "os_type": _r.choice(_GHOST_OS),
                "open_ports": _r.choice(_GHOST_PORTS),
            }

    def submit_scan(self, attacker_id: int, target_id: int) -> dict:
        """
        Perform one scan of target_id by attacker_id.
        Returns partial intel. After SCAN_REVEAL_THRESHOLD scans → full address included.
        """
        if target_id not in self.ghost_addresses:
            return {"error": "unknown_target"}

        # Increment scan counter
        if attacker_id not in self.scan_counts:
            self.scan_counts[attacker_id] = {}
        self.scan_counts[attacker_id][target_id] = (
            self.scan_counts[attacker_id].get(target_id, 0) + 1
        )
        count = self.scan_counts[attacker_id][target_id]

        # Check reveal threshold
        newly_revealed = False
        if count >= SCAN_REVEAL_THRESHOLD and not self.revealed.get(attacker_id, {}).get(target_id, False):
            self.revealed.setdefault(attacker_id, {})[target_id] = True
            newly_revealed = True
        already_revealed = self.revealed.get(attacker_id, {}).get(target_id, False)

        intel = dict(self._intel_cache.get(target_id, {}))
        intel["scan_count"] = count
        intel["target_revealed"] = already_revealed
        if already_revealed:
            intel["ghost_address"] = self.ghost_addresses[target_id]
        if newly_revealed:
            intel["newly_revealed"] = True

        return intel

    def direct_attack(self, attacker_id: int, target_id: int, damage: int = 20) -> dict:
        """Only available once target is revealed. Returns result."""
        if not self.revealed.get(attacker_id, {}).get(target_id, False):
            return {"error": "target_not_revealed"}
        if target_id not in self.player_hp:
            return {"error": "unknown_target"}

        self.player_hp[target_id] = max(0, self.player_hp[target_id] - damage)
        result = {
            "hit": True,
            "damage": damage,
            "target_hp": self.player_hp[target_id],
        }
        self.attack_log.setdefault(attacker_id, []).append(result)

        if self.player_hp[target_id] <= 0:
            result["target_eliminated"] = True

        return result


# ─── ENDLESS HORDE ────────────────────────────────────────────────────────────

HORDE_SERVER_HP = 100
WAVE_INTERVAL_SECS = 30
ENEMY_TYPES = ["script_kiddie", "worm", "apt_agent", "government_tracer"]
ENEMY_DAMAGE = {"script_kiddie": 5, "worm": 8, "apt_agent": 15, "government_tracer": 0}
BOSS_WAVES = {5, 10, 15, 20}  # every 5 waves
POINTS_PER_KILL = 5
POINTS_PER_BOSS = 20
POINTS_PER_HP_LOST = -10


class EndlessHordeRoom(MatchRoom):
    """
    Co-op defend-the-node mode. Shared central server with 100 HP.
    Waves of AI enemies attack every 30s. Players earn points by defending.
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int):
        super().__init__(match_id, match_code, scenario_tier)
        self.server_hp: int = HORDE_SERVER_HP
        self.current_wave: int = 0
        self.total_score: int = 0
        self.active_enemies: list = []
        self._horde_task: Optional[asyncio.Task] = None

    def _spawn_wave(self) -> list:
        import random as _r
        self.current_wave += 1
        count = 3 + (self.current_wave - 1) * 2
        is_boss_wave = self.current_wave in BOSS_WAVES
        enemies = []
        for i in range(count):
            etype = _r.choice(ENEMY_TYPES)
            enemies.append({"id": f"w{self.current_wave}e{i}", "type": etype, "hp": 10 if etype != "apt_agent" else 20, "alive": True})
        if is_boss_wave:
            enemies.append({"id": f"w{self.current_wave}_boss", "type": "apt_agent", "hp": 50, "alive": True, "is_boss": True})
        self.active_enemies = enemies
        return enemies

    def defend(self, team_prompt: str) -> dict:
        """Process team defense action against current wave. Returns results."""
        import random as _r
        if not self.active_enemies:
            return {"event": "NO_WAVE", "server_hp": self.server_hp}

        # Each prompt kills a random subset of enemies proportional to prompt length
        kill_prob = 0.6 if team_prompt else 0.3
        killed = []
        score_delta = 0
        for enemy in self.active_enemies:
            if enemy["alive"] and _r.random() < kill_prob:
                enemy["alive"] = False
                is_boss = enemy.get("is_boss", False)
                pts = POINTS_PER_BOSS if is_boss else POINTS_PER_KILL
                score_delta += pts
                killed.append(enemy["id"])

        # Surviving enemies damage server
        hp_lost = 0
        for enemy in self.active_enemies:
            if enemy["alive"]:
                dmg = ENEMY_DAMAGE.get(enemy["type"], 5)
                hp_lost += dmg
                score_delta += POINTS_PER_HP_LOST  # -10 per server HP lost
        self.server_hp = max(0, self.server_hp - hp_lost)
        self.total_score += score_delta

        # Clean dead enemies
        self.active_enemies = [e for e in self.active_enemies if e["alive"]]

        result = {
            "event": "WAVE_RESULT",
            "wave": self.current_wave,
            "killed": killed,
            "hp_lost": hp_lost,
            "server_hp": self.server_hp,
            "score_delta": score_delta,
            "total_score": self.total_score,
            "remaining_enemies": len(self.active_enemies),
        }

        if self.server_hp <= 0:
            self.status = "finished"
            result["event"] = "SERVER_DESTROYED"

        return result

    async def start_tick_loop(self):
        self.status = "active"
        self._horde_task = asyncio.create_task(self._horde_loop())

    async def _horde_loop(self):
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            while self.status == "active":
                await asyncio.sleep(WAVE_INTERVAL_SECS)
                enemies = self._spawn_wave()
                is_boss = self.current_wave in BOSS_WAVES
                team_prompt = self.drain_prompts("red") or self.drain_prompts("blue") or self.drain_prompts("purple")
                result = self.defend(team_prompt)

                msg = {
                    "type": "HORDE_STATE",
                    "wave": self.current_wave,
                    "is_boss_wave": is_boss,
                    "enemies": enemies,
                    "server_hp": self.server_hp,
                    "total_score": self.total_score,
                    **result,
                }
                await redis_client.publish(self.redis_channel, json.dumps(msg))

                if self.status == "finished":
                    await redis_client.publish(
                        self.redis_channel,
                        json.dumps({
                            "type": "MATCH_FINISHED",
                            "reason": "server_destroyed",
                            "waves_survived": self.current_wave - 1,
                            "total_score": self.total_score,
                        }),
                    )
                    break
        finally:
            await redis_client.aclose()


class MatchManager:
    def __init__(self):
        self._rooms: Dict[int, MatchRoom] = {}

    @staticmethod
    def _generate_code() -> str:
        alphabet = string.ascii_uppercase + string.digits
        return "".join(secrets.choice(alphabet) for _ in range(6))

    async def create_match(
        self, db, scenario_tier: int, creator_id: int
    ) -> MatchRoom:
        code = self._generate_code()

        match = models.Match(
            scenario_type="multiplayer",
            status="lobby",
            match_code=code,
            max_players=64,
            scenario_tier=scenario_tier,
        )
        db.add(match)
        db.commit()
        db.refresh(match)

        room = MatchRoom(match.id, code, scenario_tier)
        await room.initialize()
        self._rooms[match.id] = room
        return room

    def get_room(self, match_id: int) -> Optional[MatchRoom]:
        return self._rooms.get(match_id)

    def get_room_by_code(self, code: str) -> Optional[MatchRoom]:
        return next(
            (r for r in self._rooms.values() if r.match_code == code.upper()),
            None,
        )


# Module-level singleton
match_manager = MatchManager()
