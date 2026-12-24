import asyncio
import json
import os
import secrets
import string
from datetime import datetime
from typing import Any, Dict, List, Optional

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
        self.match_type = "standard_64"
        self.status = "lobby"  # lobby | active | finished
        self.redis_channel = f"match:{match_id}:telemetry"

        # Lazy-imported to avoid circular deps at module load
        self._engine = None

        # Procedurally & Gemini-generated level (topology + mission + suggested prompts)
        self.level_data: Optional[dict] = None
        self._level_task: Optional[asyncio.Task] = None

        # Midnight Protocol live operator Cyberdeck states & optional AI bot commanders
        self.operator_states: Dict[int, Dict[str, Any]] = {}
        self.human_teams: set = set()
        self.bots_enabled: bool = True

        # In-match team progression & stacking offensive/defensive bonuses
        self.team_progression: Dict[str, Dict[str, Any]] = {
            t: {
                "level": 1,
                "xp": 0,
                "xp_to_next": 80,
                "offensive_stacks": 0,
                "defensive_stacks": 0,
                "unspent_points": 1,
                "focus": "offensive" if t == "red" else "defensive",
            }
            for t in ("red", "blue", "purple")
        }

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
        from .level_generator import generate_procedural_fallback_level

        self._engine = SimulationEngine()
        await self._engine.initialize()
        await self._engine.set_scenario(self.scenario_tier)

        # Immediately seed a randomized procedural level (<1ms), then upgrade asynchronously via Gemini
        self.level_data = generate_procedural_fallback_level(self.scenario_tier)
        self._level_task = asyncio.create_task(self._upgrade_level_async(only_if_unstarted=True))

    async def _upgrade_level_async(self, only_if_unstarted: bool = False) -> dict:
        from .level_generator import generate_gemini_level

        new_level = await generate_gemini_level(self.scenario_tier)
        if only_if_unstarted and self._engine and self._engine.tick_id > 0:
            return self.level_data or new_level
        self.level_data = new_level
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            await redis_client.publish(
                self.redis_channel,
                json.dumps({
                    "type": "LEVEL_GENERATED",
                    "match_id": self.match_id,
                    "level": self.level_data,
                }),
            )
        except Exception as pub_err:
            print(f"[MatchRoom {self.match_id}] Failed to publish LEVEL_GENERATED: {pub_err}", flush=True)
        finally:
            await redis_client.aclose()
        return self.level_data

    async def reroll_level(self) -> dict:
        """Generate a brand-new Gemini AI level on demand while in lobby and broadcast it to all players."""
        lvl = await self._upgrade_level_async(only_if_unstarted=False)
        entry_id = lvl.get("entry_node_id") or (lvl["nodes"][0]["id"] if lvl.get("nodes") else "a0")
        for op in self.operator_states.values():
            op["node_id"] = entry_id
            op["trace"] = 0.0
            op["poisoned_slices"] = 0
        self._sync_node_markers()
        return lvl

    def _sync_node_markers(self):
        if not self.level_data:
            return
        nodes = self.level_data.get("nodes") or []
        by_node: Dict[str, List[Dict[str, Any]]] = {}
        for op in self.operator_states.values():
            if not op.get("jacked_out"):
                by_node.setdefault(op["node_id"], []).append({
                    "user_id": op["user_id"],
                    "callsign": op["callsign"],
                    "team": op["team"],
                    "trace": op["trace"],
                })
        kraken_id = getattr(self, "kraken_node_id", None)
        for n in nodes:
            n["operators_here"] = by_node.get(n["id"], [])
            n["kraken_here"] = bool(kraken_id and n["id"] == kraken_id)

    def get_viewer_role(self, team: Optional[str]) -> str:
        if self.match_type == "midnight_netrun":
            return "attacker"
        if team in ("blue", "purple"):
            return "defender"
        return "attacker"

    def get_level_for_role(self, viewer_role: str) -> Optional[dict]:
        from .fog_of_war import project_level_for_role
        return project_level_for_role(self.level_data, viewer_role=viewer_role, match_status=self.status)

    def get_level_for_team(self, team: Optional[str]) -> Optional[dict]:
        return self.get_level_for_role(self.get_viewer_role(team))

    def ensure_operator(self, user_id: int, profile: models.CyberdeckProfile, team: str = "red") -> Dict[str, Any]:
        from .midnight_protocol import init_operator_state, DECK_BY_KEY, DECK_CHASSIS, MAX_EQUIPPED_SLOTS, STARTER_EQUIPPED, STARTER_PROGRAMS
        if user_id not in self.operator_states:
            self.operator_states[user_id] = init_operator_state(user_id, profile, self.level_data or {}, team=team)
        else:
            op = self.operator_states[user_id]
            op["team"] = team
            op["callsign"] = profile.callsign or op.get("callsign", "DATA")
            deck = DECK_BY_KEY.get(profile.equipped_deck, DECK_CHASSIS[0])
            op["max_slices"] = int(deck["max_slices"])
            op["deck_key"] = deck["key"]
            op["deck_bonuses"] = dict(deck.get("bonuses") or {})
            op["equipped_programs"] = list(profile.equipped_programs or STARTER_EQUIPPED)[:MAX_EQUIPPED_SLOTS]
            op["program_levels"] = {k: int(v) for k, v in (profile.unlocked_programs or STARTER_PROGRAMS).items()}
        self._sync_node_markers()
        return self.operator_states[user_id]

    def get_slice_bonuses(self) -> Dict[str, Dict[str, float]]:
        out = {t: {"off": 0.0, "def": 0.0} for t in ("red", "blue", "purple")}
        for op in self.operator_states.values():
            t = op.get("team", "red")
            if t not in out:
                continue
            alloc = op.get("allocated_slices") or {}
            off_s = int(alloc.get("dagger", 0)) + int(alloc.get("hive", 0)) + int(alloc.get("rainbow", 0))
            def_s = int(alloc.get("cloak", 0)) + int(alloc.get("gatekeeper", 0)) + int(alloc.get("mask", 0))
            out[t]["off"] = min(0.15, out[t]["off"] + off_s * 0.025)
            out[t]["def"] = min(0.15, out[t]["def"] + def_s * 0.025)
        return out

    def execute_deck_command(
        self,
        user_id: int,
        profile: models.CyberdeckProfile,
        team: str,
        raw_cmd: str,
        explicit_target: Optional[str],
        db,
    ) -> Dict[str, Any]:
        from .midnight_protocol import parse_and_execute_command

        op = self.ensure_operator(user_id, profile, team=team)
        viewer_role = self.get_viewer_role(team)
        res = parse_and_execute_command(
            level=self.level_data or {},
            op=op,
            raw_cmd=raw_cmd,
            explicit_target=explicit_target,
            db=db,
            is_netrun=False,
            viewer_role=viewer_role,
            all_operators=list(self.operator_states.values()),
        )
        self._sync_node_markers()

        prog_events: List[str] = []
        scaled_pts = 0
        if res.get("ok") and team in self.team_progression:
            base_pts = int(res.get("score_delta") or 0)
            prog = self.team_progression[team]
            if base_pts > 0:
                if team == "blue":
                    mult = 1.0 + 0.12 * prog["defensive_stacks"] + 0.08 * prog["offensive_stacks"]
                else:
                    mult = 1.0 + 0.12 * prog["offensive_stacks"] + 0.08 * prog["defensive_stacks"]
                scaled_pts = int(round(base_pts * mult))
                db.add(models.TickScore(
                    match_id=self.match_id,
                    tick_id=self._engine.tick_id if self._engine else 0,
                    team=team,
                    points_delta=scaled_pts,
                    reason=f"deck:{res.get('command')}",
                ))
                db.query(models.MatchPlayer).filter(
                    models.MatchPlayer.match_id == self.match_id,
                    models.MatchPlayer.team == team,
                ).update(
                    {models.MatchPlayer.total_score: models.MatchPlayer.total_score + scaled_pts},
                    synchronize_session=False,
                )
            if res.get("lockdown"):
                # SysOp lockdown awards Blue Team counter-trace bonus
                db.query(models.MatchPlayer).filter(
                    models.MatchPlayer.match_id == self.match_id,
                    models.MatchPlayer.team == "blue",
                ).update(
                    {models.MatchPlayer.total_score: models.MatchPlayer.total_score + 15},
                    synchronize_session=False,
                )
            xp_add = int(res.get("xp_delta") or 0)
            if xp_add > 0:
                prog["xp"] += xp_add
                while prog["xp"] >= prog["xp_to_next"] and prog["level"] < 10:
                    prog["xp"] -= prog["xp_to_next"]
                    prog["level"] += 1
                    prog["unspent_points"] += 1
                    prog_events.append(f"{team.upper()} reached Level {prog['level']} (+1 Upgrade Point)")
            db.commit()

        return {
            **res,
            "team": team,
            "scaled_score_delta": scaled_pts,
            "progression": self.team_progression,
            "progression_events": prog_events,
            "level": self.get_level_for_team(team),
            "operators": list(self.operator_states.values()),
        }

    def choose_upgrade(
        self,
        team: str,
        bonus_type: str,
        focus: Optional[str] = None,
    ) -> Dict[str, Dict[str, Any]]:
        """Spend an unspent level-up point on a stacking Offensive or Defensive bonus, or toggle auto-focus."""
        prog = self.team_progression.get(team)
        if not prog:
            return self.team_progression
        if focus in ("offensive", "defensive"):
            prog["focus"] = focus
        if bonus_type in ("offensive", "defensive") and prog["unspent_points"] > 0:
            prog["unspent_points"] -= 1
            if bonus_type == "offensive":
                prog["offensive_stacks"] += 1
            else:
                prog["defensive_stacks"] += 1
            prog["focus"] = bonus_type
        return self.team_progression

    def apply_tick_progression(
        self,
        tick_outcomes: Dict[str, bool],
        had_prompts: Dict[str, bool],
    ) -> List[str]:
        """Grant XP, level-ups, and streak momentum stacks based on successful actions this tick."""
        events: List[str] = []
        xp_gain = {"red": 0, "blue": 0, "purple": 0}

        if tick_outcomes.get("red_attack_succeeded"):
            xp_gain["red"] += 45
            if had_prompts.get("red"):
                xp_gain["red"] += 20
        if tick_outcomes.get("node_was_compromised"):
            xp_gain["red"] += 35

        if tick_outcomes.get("detection_fired"):
            xp_gain["blue"] += 30
        if tick_outcomes.get("attack_was_blocked"):
            xp_gain["blue"] += 45
        if tick_outcomes.get("node_recovered"):
            xp_gain["blue"] += 30
        if had_prompts.get("blue") and (
            tick_outcomes.get("detection_fired") or tick_outcomes.get("attack_was_blocked")
        ):
            xp_gain["blue"] += 20

        if tick_outcomes.get("sigma_rule_generated"):
            xp_gain["purple"] += 35
            if had_prompts.get("purple"):
                xp_gain["purple"] += 20
        if tick_outcomes.get("detection_gap_found"):
            xp_gain["purple"] += 25
        if tick_outcomes.get("purple_rule_caught_red"):
            xp_gain["purple"] += 40

        streak_triggers = {
            "red": bool(tick_outcomes.get("node_was_compromised") and had_prompts.get("red")),
            "blue": bool(tick_outcomes.get("attack_was_blocked") and had_prompts.get("blue")),
            "purple": bool(tick_outcomes.get("purple_rule_caught_red") and had_prompts.get("purple")),
        }

        for team in ("red", "blue", "purple"):
            prog = self.team_progression[team]
            prog["xp"] += xp_gain[team]
            while prog["xp"] >= prog["xp_to_next"] and prog["level"] < 10:
                prog["xp"] -= prog["xp_to_next"]
                prog["level"] += 1
                prog["unspent_points"] += 1
                events.append(f"{team.upper()} reached Level {prog['level']} (+1 Upgrade Point)")
            if streak_triggers[team]:
                if prog["focus"] == "offensive":
                    prog["offensive_stacks"] += 1
                    events.append(f"{team.upper()} momentum streak -> +1 Offensive Stack")
                else:
                    prog["defensive_stacks"] += 1
                    events.append(f"{team.upper()} momentum streak -> +1 Defensive Stack")

        return events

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
                human_prompted = {t: bool(prompt_contexts[t]) for t in ("red", "blue", "purple")}
                if self.bots_enabled and self.level_data:
                    sug = self.level_data.get("suggested_prompts") or {}
                    for bt in ("red", "blue", "purple"):
                        # Only auto-command teams with NO human players so human defenders
                        # always keep full control over when they initiate the Threat Hunt!
                        if not prompt_contexts[bt] and bt not in self.human_teams:
                            opts = sug.get(bt) or []
                            if opts:
                                prompt_contexts[bt] = f"[AI Commander Bot]: {opts[self._engine.tick_id % len(opts)]}"
                had_prompts = {t: bool(prompt_contexts[t]) for t in ("red", "blue", "purple")}

                try:
                    tick_outcomes = await self._engine.run_tick_multiplayer(
                        match_id=self.match_id,
                        prompt_contexts=prompt_contexts,
                        redis_channel=self.redis_channel,
                        level_data=self.level_data,
                        team_progression=self.team_progression,
                        slice_bonuses=self.get_slice_bonuses(),
                    )
                except Exception as tick_err:
                    print(f"[MatchRoom {self.match_id}] Tick error: {tick_err}")
                    # Continue loop; engine already published mock telemetry as fallback
                    await asyncio.sleep(15)
                    continue

                # Progress realistic Asymmetric Fog-of-War from tick outcomes
                if self.level_data:
                    from .fog_of_war import (
                        pick_next_attacker_frontier,
                        reveal_attacker_recon,
                        establish_attacker_pivot,
                        defender_hunt_segment_or_node,
                        defender_eradicate_node,
                    )
                    fog_changed = False
                    if had_prompts["red"] and tick_outcomes.get("red_attack_succeeded"):
                        fid = pick_next_attacker_frontier(self.level_data)
                        if fid:
                            reveal_attacker_recon(self.level_data, fid, radius=1)
                            establish_attacker_pivot(self.level_data, fid)
                            target_n = next((n for n in (self.level_data.get("nodes") or []) if n["id"] == fid), None)
                            if target_n and (tick_outcomes.get("node_was_compromised") or target_n.get("network_side") != "WAN"):
                                target_n["status"] = "infected"
                            fog_changed = True
                    # Defenders only sweep/hunt when a human defender submits a prompt OR an AI defender bot is filling an empty team
                    def_active = (
                        human_prompted["blue"]
                        or human_prompted["purple"]
                        or (had_prompts["blue"] and "blue" not in self.human_teams and "purple" not in self.human_teams)
                    )
                    if def_active:
                        defender_hunt_segment_or_node(self.level_data, None)
                        if tick_outcomes.get("attack_was_blocked") or tick_outcomes.get("node_recovered"):
                            defender_eradicate_node(
                                self.level_data,
                                target_id=None,
                                armor_boost=40,
                                operators=list(self.operator_states.values()),
                            )
                        fog_changed = True
                    if fog_changed:
                        self._sync_node_markers()
                        await redis_client.publish(
                            self.redis_channel,
                            json.dumps({
                                "type": "LEVEL_GENERATED",
                                "match_id": self.match_id,
                                "level": self.level_data,
                            }),
                        )

                db = SessionLocal()
                try:
                    score_deltas = calculate_tick_scores(
                        self.match_id,
                        self._engine.tick_id,
                        tick_outcomes,
                        db,
                        team_progression=self.team_progression,
                    )
                    prog_events = self.apply_tick_progression(tick_outcomes, had_prompts)
                    # Publish score + progression update on same channel
                    await redis_client.publish(
                        self.redis_channel,
                        json.dumps({
                            "type": "SCORE_UPDATE",
                            "deltas": score_deltas,
                            "progression": self.team_progression,
                            "progression_events": prog_events,
                        }),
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

    def __init__(self, match_id: int, match_code: str, scenario_tier: int, vs_bot: bool = False):
        super().__init__(match_id, match_code, scenario_tier)
        self.match_type = "siege_1v1"
        self.vs_bot: bool = vs_bot
        self.player_roles: Dict[int, str] = {}
        self.build_phase: bool = True
        self.topology_patches: List[dict] = []
        self._build_task: Optional[asyncio.Task] = None
        self.trace_timer_secs: int = SIEGE_TRACE_SECS
        self.vault_breach_pct: float = 0.0
        self.ice_events: List[str] = []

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

    async def end_build_phase_now(self):
        """Allow Defender to lock defenses early and start the Siege immediately."""
        if not self.build_phase:
            return
        if self._build_task and not self._build_task.done():
            self._build_task.cancel()
        await self._transition_to_siege()

    async def _build_timer(self):
        try:
            await asyncio.sleep(BUILD_PHASE_SECONDS)
            await self._transition_to_siege()
        except asyncio.CancelledError:
            return

    async def _transition_to_siege(self):
        if not self.build_phase:
            return
        self.build_phase = False
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            await redis_client.publish(
                self.redis_channel,
                json.dumps({"type": "BUILD_PHASE_END", "topology": self.topology_patches}),
            )
        finally:
            await redis_client.aclose()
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
                if self.vs_bot:
                    if not red_prompt and "attacker" not in self.player_roles.values():
                        red_prompt = "AI Attacker probes vault perimeter with Dagger & Rainbow"
                    if not blue_prompt and "defender" not in self.player_roles.values():
                        blue_prompt = "AI Defender rotates firewall ACLs and activates counter-trace"

                # Advance trace timer
                self.trace_timer_secs -= 15
                if blue_prompt:
                    self.trace_timer_secs -= DEFENDER_ALERT_REDUCTION

                # Attacker breach progress (mitigated by placed ICE/Firewalls)
                if red_prompt:
                    import random as _r
                    ice_mitigation = min(0.45, len(self.topology_patches) * 0.06)
                    gain = _r.uniform(10.0, 18.0) * (1.0 - ice_mitigation)
                    self.vault_breach_pct = min(SIEGE_VAULT_WIN, self.vault_breach_pct + gain)
                    if self.topology_patches and _r.random() < 0.5:
                        p = _r.choice(self.topology_patches)
                        self.ice_events.append(f"Triggered {p['node_type']} at ({p['position']['x']},{p['position']['y']})")
                        if p["node_type"] == "ice_counter_trace":
                            self.trace_timer_secs -= 20

                state_msg = {
                    "type": "SIEGE_STATE",
                    "build_phase": self.build_phase,
                    "trace_timer_secs": max(0, self.trace_timer_secs),
                    "vault_breach_pct": round(self.vault_breach_pct, 1),
                    "topology": self.topology_patches,
                    "ice_events": self.ice_events[-10:],
                }
                await redis_client.publish(self.redis_channel, json.dumps(state_msg))

                if self.vault_breach_pct >= SIEGE_VAULT_WIN:
                    await self._siege_end(redis_client, winner="attacker")
                    return
                if self.trace_timer_secs <= 0:
                    await self._siege_end(redis_client, winner="defender")
                    return

                await asyncio.sleep(10)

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

    def __init__(self, match_id: int, match_code: str, scenario_tier: int, vs_bots: int = 3):
        super().__init__(match_id, match_code, scenario_tier)
        self.match_type = "darknet_race"
        self.vs_bots = max(0, min(5, vs_bots))
        self.nodes: List[dict] = _build_race_map()
        self.time_remaining: int = RACE_DURATION_SECS
        # Map player_id → prompt buffer (individual, not team-based)
        self.player_prompts: Dict[int, List[str]] = {}
        self.bot_ids: List[int] = [9001 + i for i in range(self.vs_bots)]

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

                # AI rival botnet actions
                for bid in self.bot_ids:
                    unowned = [n for n in self.nodes if n["owner"] is None]
                    if unowned and _r.random() < 0.75:
                        pick = _r.choice(unowned)
                        self.infect_node(bid, pick["id"], _r.uniform(55.0, 82.0))
                    else:
                        rivals = [n for n in self.nodes if n["owner"] is not None and n["owner"] != bid]
                        if rivals:
                            pick = _r.choice(rivals)
                            self.steal_node(bid, pick["id"], _r.uniform(60.0, 90.0))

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
        self.match_type = "syndicate_heist"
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

    def __init__(self, match_id: int, match_code: str, scenario_tier: int, vs_bot: bool = False):
        super().__init__(match_id, match_code, scenario_tier)
        self.match_type = "ghost_machine"
        self.vs_bot = vs_bot
        # ghost_address per player_id
        self.ghost_addresses: Dict[int, str] = {}
        self.callsigns: Dict[int, str] = {}
        # scan_counts[attacker_id][target_id] = count
        self.scan_counts: Dict[int, Dict[int, int]] = {}
        # revealed[attacker_id][target_id] = True once threshold reached
        self.revealed: Dict[int, Dict[int, bool]] = {}
        # Cached partial intel so it's consistent across scans
        self._intel_cache: Dict[int, dict] = {}
        # Player health / attack points
        self.player_hp: Dict[int, int] = {}
        self.attack_log: Dict[int, list] = {}
        if self.vs_bot:
            self.register_ghost_player(-1, callsign="KRAKEN_GHOST_AI")

    def register_ghost_player(self, player_id: int, callsign: Optional[str] = None):
        if player_id not in self.ghost_addresses:
            import random as _r
            self.ghost_addresses[player_id] = _generate_ghost_address()
            self.callsigns[player_id] = callsign or (f"OP_{player_id}" if player_id > 0 else "KRAKEN_GHOST_AI")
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
        elif callsign:
            self.callsigns[player_id] = callsign

    def get_opponents(self, caller_id: int) -> List[Dict[str, Any]]:
        return [
            {
                "player_id": pid,
                "callsign": self.callsigns.get(pid, f"OP_{pid}"),
                "eliminated": self.player_hp.get(pid, 100) <= 0,
                "hp": self.player_hp.get(pid, 100),
            }
            for pid in self.ghost_addresses.keys()
            if pid != caller_id
        ]

    def bot_counter_turn(self, human_id: int) -> Optional[dict]:
        """In vs_bot mode, Kraken Ghost AI scans back and strikes once it locks on."""
        if not self.vs_bot or self.player_hp.get(-1, 0) <= 0 or human_id not in self.ghost_addresses:
            return None
        if not self.revealed.get(-1, {}).get(human_id, False):
            intel = self.submit_scan(-1, human_id)
            return {"bot_action": "scan", "scan_count": intel.get("scan_count", 1)}
        import random as _r
        dmg = _r.randint(10, 18)
        res = self.direct_attack(-1, human_id, damage=dmg)
        return {"bot_action": "attack", "damage": dmg, "your_hp": res.get("target_hp", 100)}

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
        self.match_type = "endless_horde"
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
        if self.current_wave == 0:
            self._spawn_wave()
        self._horde_task = asyncio.create_task(self._horde_loop())

    def snapshot(self, extra: Optional[dict] = None) -> dict:
        msg = {
            "type": "HORDE_STATE",
            "match_id": self.match_id,
            "match_code": self.match_code,
            "wave": self.current_wave,
            "is_boss_wave": self.current_wave in BOSS_WAVES,
            "enemies": self.active_enemies,
            "server_hp": self.server_hp,
            "total_score": self.total_score,
            "status": self.status,
        }
        if extra:
            msg.update(extra)
        return msg

    def defend_now(self, team_prompt: str) -> dict:
        if self.status != "active":
            return self.snapshot({"event": "FINISHED"})
        if not self.active_enemies:
            self._spawn_wave()
        result = self.defend(team_prompt)
        if not self.active_enemies and self.status == "active":
            self._spawn_wave()
            result["next_wave_spawned"] = self.current_wave
        return self.snapshot(result)

    async def _horde_loop(self):
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            # Broadcast Wave 1 immediately
            await redis_client.publish(self.redis_channel, json.dumps(self.snapshot()))
            while self.status == "active":
                await asyncio.sleep(WAVE_INTERVAL_SECS)
                if self.status != "active":
                    break
                if not self.active_enemies:
                    self._spawn_wave()
                team_prompt = self.drain_prompts("red") or self.drain_prompts("blue") or self.drain_prompts("purple")
                result = self.defend(team_prompt)
                if not self.active_enemies and self.status == "active":
                    self._spawn_wave()
                msg = self.snapshot(result)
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


class MidnightNetrunRoom(MatchRoom):
    """
    Dedicated 1-4 Player Co-op / Solo Midnight Protocol tactical netrun.
    Navigate hex nodes, allocate Slices, crack concealed ICE, evade Kraken Hunter,
    siphon Credits & Data, crack Crown Jewel Vault (v0), and /jackout alive!
    """

    def __init__(self, match_id: int, match_code: str, scenario_tier: int, contract_id: Optional[str] = None):
        super().__init__(match_id, match_code, scenario_tier)
        self.match_type = "midnight_netrun"
        self.contract_id = contract_id
        self.status = "active"
        self.kraken_node_id: Optional[str] = None
        self.kraken_stun: int = 0
        self.victory: Optional[bool] = None
        self.completion_summary: Optional[dict] = None
        self.action_log: List[str] = []

    async def initialize_netrun(self):
        from .level_generator import generate_procedural_fallback_level
        self.level_data = generate_procedural_fallback_level(self.scenario_tier)
        nodes = self.level_data.get("nodes") or []
        vault_id = self.level_data.get("vault_node_id")
        sec = next((n["id"] for n in nodes if n.get("mp_role") == "security"), None)
        self.kraken_node_id = sec or vault_id or (nodes[-1]["id"] if nodes else None)
        self._sync_node_markers()
        # Upgrade asynchronously with Gemini ONLY if no actions have been taken yet
        self._level_task = asyncio.create_task(self._upgrade_netrun_level_async())

    async def _upgrade_netrun_level_async(self):
        from .level_generator import generate_gemini_level
        new_lvl = await generate_gemini_level(self.scenario_tier)
        if any(op.get("actions_taken", 0) > 0 for op in self.operator_states.values()):
            return
        self.level_data = new_lvl
        entry_id = new_lvl.get("entry_node_id") or (new_lvl["nodes"][0]["id"] if new_lvl.get("nodes") else "a0")
        for op in self.operator_states.values():
            op["node_id"] = entry_id
        sec = next((n["id"] for n in new_lvl.get("nodes", []) if n.get("mp_role") == "security"), None)
        self.kraken_node_id = sec or new_lvl.get("vault_node_id")
        self._sync_node_markers()
        redis_client = aioredis.from_url(REDIS_URL)
        try:
            await redis_client.publish(
                self.redis_channel,
                json.dumps({"type": "LEVEL_GENERATED", "match_id": self.match_id, "level": self.level_data}),
            )
        except Exception:
            pass
        finally:
            await redis_client.aclose()

    def get_objectives(self) -> Dict[str, Any]:
        nodes = (self.level_data or {}).get("nodes") or []
        data_nodes = [n for n in nodes if n.get("mp_role") == "data"]
        data_done = sum(1 for n in data_nodes if n.get("data_extracted"))
        data_target = min(2, len(data_nodes)) if data_nodes else 1
        vault_id = (self.level_data or {}).get("vault_node_id")
        vault = next((n for n in nodes if n["id"] == vault_id), None)
        vault_done = bool(vault and vault.get("cipher_lock", 0) == 0 and vault.get("data_extracted"))
        any_jacked = any(op.get("jacked_out") for op in self.operator_states.values())
        return {
            "data_extracted": data_done,
            "data_required": data_target,
            "data_complete": data_done >= data_target,
            "vault_id": vault_id,
            "vault_cracked": bool(vault and vault.get("cipher_lock", 0) == 0),
            "vault_complete": vault_done,
            "primary_ready_for_jackout": (data_done >= data_target and vault_done),
            "extracted_alive": any_jacked,
        }

    def execute_netrun_command(
        self,
        user_id: int,
        profile: models.CyberdeckProfile,
        raw_cmd: str,
        explicit_target: Optional[str],
        db,
    ) -> Dict[str, Any]:
        from .midnight_protocol import parse_and_execute_command, add_credits_and_rep, INBOX_BY_ID

        op = self.ensure_operator(user_id, profile, team="red")
        res = parse_and_execute_command(
            level=self.level_data or {},
            op=op,
            raw_cmd=raw_cmd,
            explicit_target=explicit_target,
            db=db,
            kraken_node_id=self.kraken_node_id,
            kraken_stun=self.kraken_stun,
            is_netrun=True,
            viewer_role="attacker",
            all_operators=list(self.operator_states.values()),
        )
        self.kraken_node_id = res.get("kraken_node_id", self.kraken_node_id)
        self.kraken_stun = int(res.get("kraken_stun", self.kraken_stun))
        self._sync_node_markers()

        for ln in res.get("logs") or []:
            self.action_log.insert(0, f"[{op['callsign']}] {ln}")
        self.action_log = self.action_log[:80]

        objs = self.get_objectives()
        if self.status == "active":
            if res.get("jacked_out") and objs["primary_ready_for_jackout"]:
                self.status = "finished"
                self.victory = True
                contract = INBOX_BY_ID.get(self.contract_id) if self.contract_id else None
                bonus = (220 + self.scenario_tier * 110) + (int(contract["reward_credits"]) if contract else 0)
                for uid, uop in self.operator_states.items():
                    p = add_credits_and_rep(db, uid, credits_delta=bonus, infamy_delta=25, grey=12)
                    if p:
                        p.netruns_completed = (p.netruns_completed or 0) + 1
                        if self.contract_id and self.contract_id not in (p.completed_contracts or []):
                            p.completed_contracts = list(p.completed_contracts or []) + [self.contract_id]
                        db.commit()
                self.completion_summary = {
                    "victory": True,
                    "bonus_credits": bonus,
                    "infamy_earned": 25,
                    "grey_hat_earned": 12,
                    "contract_id": self.contract_id,
                    "message": "NETRUN COMPLETE — All objectives extracted and crew jacked out cleanly!",
                }
                res["sfx"] = "victory"
            elif res.get("lockdown"):
                all_burned = all(
                    float(uop.get("trace", 0.0)) >= 100.0 or uop.get("jacked_out")
                    for uop in self.operator_states.values()
                )
                if all_burned:
                    self.status = "finished"
                    self.victory = False
                    self.completion_summary = {
                        "victory": False,
                        "bonus_credits": 0,
                        "infamy_earned": 5,
                        "grey_hat_earned": 2,
                        "contract_id": self.contract_id,
                        "message": "SYSOP LOCKDOWN — 100% Trace reached before extraction!",
                    }

        return {
            **res,
            "netrun_state": self.get_netrun_state(caller_user_id=user_id),
        }

    def get_netrun_state(self, caller_user_id: Optional[int] = None, raw: bool = False) -> Dict[str, Any]:
        from .fog_of_war import project_level_for_role, ensure_fog_state
        self._sync_node_markers()
        lvl = self.level_data if raw else project_level_for_role(self.level_data, viewer_role="attacker", match_status=self.status)
        visible_ids = {n["id"] for n in ((lvl or {}).get("nodes") or [])}
        visible_kraken = self.kraken_node_id if (raw or self.status == "finished" or self.kraken_node_id in visible_ids) else None
        return {
            "match_id": self.match_id,
            "match_code": self.match_code,
            "status": self.status,
            "scenario_tier": self.scenario_tier,
            "contract_id": self.contract_id,
            "level": lvl,
            "operators": list(self.operator_states.values()),
            "my_operator": self.operator_states.get(caller_user_id) if caller_user_id else None,
            "kraken_node_id": visible_kraken,
            "kraken_stun": self.kraken_stun,
            "objectives": self.get_objectives(),
            "victory": self.victory,
            "completion_summary": self.completion_summary,
            "action_log": self.action_log[:30],
        }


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
            match_type="standard_64",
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

    def list_open_rooms(self) -> List[Dict[str, Any]]:
        route_map = {
            "standard_64": "/match",
            "midnight_netrun": "/netrun",
            "siege_1v1": "/siege",
            "darknet_race": "/race",
            "syndicate_heist": "/heist",
            "endless_horde": "/horde",
            "ghost_machine": "/ghost",
        }
        rooms_out: List[Dict[str, Any]] = []
        for r in list(self._rooms.values()):
            if r.status == "finished":
                continue
            mtype = getattr(r, "match_type", "standard_64")
            base_route = route_map.get(mtype, "/match")
            if isinstance(r, MidnightNetrunRoom):
                pcount = len(r.operator_states)
                max_p = 4
                title = (r.level_data or {}).get("operation_name") or "Midnight Netrun"
            elif isinstance(r, HeistRoom):
                pcount = len(r.player_roles)
                max_p = 4
                title = f"Heist: {r.heist_id.replace('_', ' ').title()}"
            elif isinstance(r, GhostMachineRoom):
                pcount = len([pid for pid in r.ghost_addresses if pid > 0])
                max_p = 2
                title = "Ghost 1v1 Duel" + (" (vs Kraken AI)" if r.vs_bot else "")
            elif isinstance(r, SiegeRoom):
                pcount = max(1, len(r.player_roles))
                max_p = 4
                title = "Server Siege" + (" (Build Phase)" if r.build_phase else "")
            elif isinstance(r, DarknetRaceRoom):
                pcount = max(1, len(r.player_prompts))
                max_p = 8
                title = "Darknet Botnet Race"
            elif isinstance(r, EndlessHordeRoom):
                pcount = 1
                max_p = 4
                title = f"Endless Horde (Wave {r.current_wave})"
            else:
                pcount = max(1, len(r.operator_states))
                max_p = 64
                title = (r.level_data or {}).get("operation_name") or f"War Room Tier {r.scenario_tier}"
            rooms_out.append({
                "match_id": r.match_id,
                "match_code": r.match_code,
                "mode": mtype,
                "title": title,
                "status": r.status,
                "scenario_tier": r.scenario_tier,
                "player_count": pcount,
                "max_players": max_p,
                "route": f"{base_route}/{r.match_id}",
            })
        return rooms_out


# Module-level singleton
match_manager = MatchManager()
