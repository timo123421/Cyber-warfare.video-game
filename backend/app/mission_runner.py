"""
MissionRunner — per-session mission state machine.
Manages alert levels, timers, waves, and scoring for all mission types.
"""
import random
from typing import Dict, Any, Optional
from datetime import datetime
from sqlalchemy.orm import Session
from . import models
from .mission_data import ALL_MISSIONS, NARRATIVE_CHOICES

# Alert noise per action type (base values)
ACTION_NOISE: Dict[str, float] = {
    "ddos":                 25.0,
    "brute_force":          20.0,
    "exploit":              10.0,
    "stealth":               5.0,
    "social_engineering":    8.0,
    "defend":                0.0,
    "reroute":               0.0,
    "hunter_killer":         0.0,
}

# Currency cost for hunter-killer
HUNTER_KILLER_COST = 200

MAX_ALERT = 100
SABOTAGE_COUNTDOWN_SECS = 360   # 6 minutes
INFILTRATION_MAX_TICKS = 20
DEFENSE_WAVES = 5               # default; tier3 uses 10


class MissionState:
    def __init__(self, campaign_id: int, mission_id: str, mission_def, modifiers: Dict[str, Any]):
        self.campaign_id = campaign_id
        self.mission_id = mission_id
        self.mission_def = mission_def
        self.modifiers = modifiers
        self.tick = 0
        self.alert_level: float = 0.0
        self.completed_objectives: set = set()
        self.failed = False
        self.succeeded = False
        self.pending_choices: list = []
        self.narrative_flags_set: list = []

        # Sabotage state
        self.countdown_remaining = SABOTAGE_COUNTDOWN_SECS
        self.damage_meters: Dict[str, float] = {}

        # Defense state
        self.current_wave = 0
        self.total_waves = DEFENSE_WAVES
        self.traceback_pct: float = 0.0
        self.enemies_in_wave: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {
            "campaign_id": self.campaign_id,
            "mission_id": self.mission_id,
            "mission_type": self.mission_def.type,
            "tick": self.tick,
            "alert_level": round(self.alert_level, 1),
            "completed_objectives": list(self.completed_objectives),
            "failed": self.failed,
            "succeeded": self.succeeded,
            "pending_choices": self.pending_choices,
            "countdown_remaining": self.countdown_remaining,
            "damage_meters": self.damage_meters,
            "current_wave": self.current_wave,
            "total_waves": self.total_waves,
            "traceback_pct": round(self.traceback_pct, 1),
            "enemies_in_wave": self.enemies_in_wave,
        }


class MissionRunner:
    # Active mission states keyed by campaign_id
    _active: Dict[int, MissionState] = {}

    # ── Lifecycle ─────────────────────────────────────────────────────────────

    def start_mission(self, campaign_id: int, mission_id: str, modifiers: Dict[str, Any], db: Session) -> MissionState:
        mission_def = next((m for m in ALL_MISSIONS if m.mission_id == mission_id), None)
        if not mission_def:
            raise ValueError(f"Unknown mission: {mission_id}")

        state = MissionState(campaign_id, mission_id, mission_def, modifiers)

        # Defense: scale waves for tier 3
        if mission_def.type == "defense" and "t3" in mission_id:
            state.total_waves = 10

        # Sabotage: initialise damage meters
        if mission_def.type == "sabotage":
            state.damage_meters = {"transformer_a": 0.0, "transformer_b": 0.0, "control_room": 0.0}

        self._active[campaign_id] = state

        # Create/update DB row
        row = db.query(models.CampaignMission).filter_by(
            campaign_id=campaign_id, mission_id=mission_id
        ).first()
        if not row:
            row = models.CampaignMission(campaign_id=campaign_id, mission_id=mission_id)
            db.add(row)
        row.status = "available"
        db.commit()

        return state

    def get_active(self, campaign_id: int) -> Optional[MissionState]:
        return self._active.get(campaign_id)

    # ── Action processing ─────────────────────────────────────────────────────

    def process_action(self, campaign_id: int, action_type: str, target: Optional[str], db: Session) -> Dict[str, Any]:
        state = self._active.get(campaign_id)
        if not state:
            raise ValueError("No active mission")
        if state.failed or state.succeeded:
            return state.to_dict()

        state.tick += 1
        mtype = state.mission_def.type
        modifiers = state.modifiers

        if mtype == "infiltration":
            result = self._infiltration_tick(state, action_type, modifiers)
        elif mtype == "sabotage":
            result = self._sabotage_tick(state, action_type, modifiers)
        elif mtype == "defense":
            result = self._defense_tick(state, action_type, modifiers, db)
        else:
            result = {"event": "unknown mission type"}

        # Hunter-killer — works in any mode
        if action_type == "hunter_killer":
            campaign = db.query(models.Campaign).filter_by(id=campaign_id).first()
            if campaign and campaign.currency >= HUNTER_KILLER_COST:
                campaign.currency -= HUNTER_KILLER_COST
                state.traceback_pct = max(0.0, state.traceback_pct - 30.0)
                result["hunter_killer_deployed"] = True
                db.commit()
            else:
                result["hunter_killer_deployed"] = False
                result["error"] = "Insufficient credits"

        return {**state.to_dict(), **result}

    def _infiltration_tick(self, state: MissionState, action: str, mods: Dict) -> Dict:
        base_noise = ACTION_NOISE.get(action, 10.0)

        # Apply adaptation modifiers
        if action == "ddos":
            base_noise *= (1.0 / mods.get("ddos_effectiveness", 1.0))
        detection_mult = mods.get("detection_sensitivity", 1.0)
        noise = base_noise * detection_mult

        # Random jitter ±20%
        noise *= random.uniform(0.8, 1.2)
        state.alert_level = min(MAX_ALERT, state.alert_level + noise)

        # Objective progression (probabilistic based on action quality)
        success = random.random() < self._action_success_rate(action, mods)
        obj_count = len(state.mission_def.objectives)
        if success and len(state.completed_objectives) < obj_count:
            next_obj = state.mission_def.objectives[len(state.completed_objectives)]
            state.completed_objectives.add(next_obj.id)

        # Failure / success conditions
        if state.alert_level >= MAX_ALERT:
            state.failed = True
            return {"event": "MISSION_FAILED", "reason": "Alert level reached 100%"}

        if len(state.completed_objectives) >= obj_count:
            state.succeeded = True
            return {"event": "MISSION_COMPLETE"}

        # Narrative fork trigger
        if "senator" in state.mission_id and len(state.completed_objectives) == 2 and not state.pending_choices:
            state.pending_choices = [
                NARRATIVE_CHOICES["blackmail_senator"],
                NARRATIVE_CHOICES["expose_senator"],
            ]
        if "evidence" in state.mission_id and len(state.completed_objectives) == 2 and not state.pending_choices:
            state.pending_choices = [
                NARRATIVE_CHOICES["leak_archive"],
                NARRATIVE_CHOICES["sell_archive"],
            ]

        return {"event": "TICK", "noise_applied": round(noise, 1)}

    def _sabotage_tick(self, state: MissionState, action: str, mods: Dict) -> Dict:
        state.countdown_remaining = max(0, state.countdown_remaining - 15)  # 15s per tick

        if state.countdown_remaining <= 0:
            state.failed = True
            return {"event": "MISSION_FAILED", "reason": "Physical lockdown triggered"}

        success = random.random() < self._action_success_rate(action, mods)
        if success and action in ("exploit", "brute_force", "ddos"):
            for key in state.damage_meters:
                state.damage_meters[key] = min(100.0, state.damage_meters[key] + random.uniform(15, 30))

        obj_count = len(state.mission_def.objectives)
        total_damage = sum(state.damage_meters.values())
        if total_damage >= 200.0 and "o2" not in state.completed_objectives:
            state.completed_objectives.add("o2")
        if len(state.completed_objectives) == 0 and success:
            state.completed_objectives.add("o1")

        if len(state.completed_objectives) >= obj_count - 1 and state.countdown_remaining > 0:
            state.completed_objectives.add("o3")
            state.succeeded = True
            return {"event": "MISSION_COMPLETE"}

        return {"event": "TICK", "countdown_remaining": state.countdown_remaining}

    def _defense_tick(self, state: MissionState, action: str, mods: Dict, db: Session) -> Dict:
        # Traceback advances each tick unless reroute/defend used
        base_traceback = 8.0 * mods.get("detection_sensitivity", 1.0)
        if action in ("defend", "reroute"):
            base_traceback *= 0.3
        state.traceback_pct = min(100.0, state.traceback_pct + base_traceback * random.uniform(0.8, 1.2))

        if state.traceback_pct >= 100.0:
            state.failed = True
            return {"event": "MISSION_FAILED", "reason": "Location compromised — traceback complete"}

        # Every 3 ticks, advance wave
        if state.tick % 3 == 0 and state.current_wave < state.total_waves:
            state.current_wave += 1
            state.enemies_in_wave = state.current_wave * 2 + random.randint(0, 3)
            return {"event": "WAVE_START", "wave": state.current_wave, "enemies": state.enemies_in_wave}

        if state.current_wave >= state.total_waves and state.traceback_pct < 100.0:
            state.succeeded = True
            return {"event": "MISSION_COMPLETE"}

        return {"event": "TICK", "traceback_pct": round(state.traceback_pct, 1)}

    def _action_success_rate(self, action: str, mods: Dict) -> float:
        base = {"ddos": 0.7, "stealth": 0.85, "social_engineering": 0.75, "exploit": 0.8, "brute_force": 0.6}.get(action, 0.7)
        if action == "ddos":
            base *= mods.get("ddos_effectiveness", 1.0)
        return min(0.95, max(0.05, base))

    # ── Completion ────────────────────────────────────────────────────────────

    def complete_mission(
        self,
        campaign_id: int,
        mission_id: str,
        success: bool,
        choices_made: Dict[str, str],
        db: Session,
    ) -> Dict[str, Any]:
        mission_def = next((m for m in ALL_MISSIONS if m.mission_id == mission_id), None)
        campaign = db.query(models.Campaign).filter_by(id=campaign_id).first()
        if not campaign or not mission_def:
            return {}

        currency_earned = mission_def.reward_currency if success else mission_def.reward_currency // 4
        infamy_earned = mission_def.reward_infamy if success else 0

        campaign.currency += currency_earned
        campaign.infamy += infamy_earned

        row = db.query(models.CampaignMission).filter_by(
            campaign_id=campaign_id, mission_id=mission_id
        ).first()
        if not row:
            row = models.CampaignMission(campaign_id=campaign_id, mission_id=mission_id)
            db.add(row)

        row.status = "completed" if success else "failed"
        row.choices_made = choices_made
        row.completed_at = datetime.utcnow()

        # Apply narrative unlocks
        if success:
            ns = db.query(models.NarrativeState).filter_by(campaign_id=campaign_id).first()
            if not ns:
                ns = models.NarrativeState(campaign_id=campaign_id, flags={})
                db.add(ns)
            flags = dict(ns.flags or {})
            for flag in mission_def.narrative_unlocks:
                flags[flag] = True
            ns.flags = flags

        db.commit()

        # Clear active state
        self._active.pop(campaign_id, None)

        return {
            "mission_id": mission_id,
            "success": success,
            "currency_earned": currency_earned,
            "infamy_earned": infamy_earned,
            "narrative_flags_set": mission_def.narrative_unlocks if success else [],
        }


mission_runner = MissionRunner()
