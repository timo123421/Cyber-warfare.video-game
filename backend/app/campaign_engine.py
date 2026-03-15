"""
CampaignEngine — manages campaign state, narrative branching, and AI adaptation.
"""
from typing import Dict, List, Any, Optional
from sqlalchemy.orm import Session
from . import models
from .schemas import MissionBriefing, MissionObjective, CampaignState

# Tactic categories for adaptation tracking
TACTIC_TYPES = {"ddos", "stealth", "social_engineering", "exploit", "brute_force", "defend", "reroute", "hunter_killer"}
MAX_HISTORY = 10


class CampaignEngine:

    # ── Campaign lifecycle ────────────────────────────────────────────────────

    def load_campaign(self, campaign_id: int, db: Session) -> Optional[models.Campaign]:
        return db.query(models.Campaign).filter_by(id=campaign_id).first()

    def get_narrative_flags(self, campaign_id: int, db: Session) -> Dict[str, bool]:
        ns = db.query(models.NarrativeState).filter_by(campaign_id=campaign_id).first()
        if not ns:
            return {}
        return ns.flags or {}

    def get_campaign_state(self, campaign_id: int, db: Session) -> Optional[CampaignState]:
        campaign = self.load_campaign(campaign_id, db)
        if not campaign:
            return None
        flags = self.get_narrative_flags(campaign_id, db)
        missions = self.get_available_missions(campaign_id, db)
        return CampaignState(
            campaign_id=campaign.id,
            faction=campaign.faction,
            hub_level=campaign.hub_level,
            currency=campaign.currency,
            infamy=campaign.infamy,
            narrative_flags=flags,
            available_missions=missions,
        )

    # ── Mission availability ──────────────────────────────────────────────────

    def get_available_missions(self, campaign_id: int, db: Session) -> List[MissionBriefing]:
        from .mission_data import ALL_MISSIONS

        flags = self.get_narrative_flags(campaign_id, db)
        db_missions = {
            m.mission_id: m
            for m in db.query(models.CampaignMission).filter_by(campaign_id=campaign_id).all()
        }

        result: List[MissionBriefing] = []
        for m in ALL_MISSIONS:
            # Check flag prerequisites
            reqs_met = all(flags.get(f, False) for f in m.requires_flags)
            db_row = db_missions.get(m.mission_id)
            if db_row:
                status = db_row.status
            elif reqs_met:
                status = "available"
            else:
                status = "locked"
            result.append(m.model_copy(update={"status": status}))
        return result

    # ── Narrative choices ─────────────────────────────────────────────────────

    def apply_narrative_choice(self, campaign_id: int, choice_key: str, db: Session) -> Dict[str, bool]:
        from .mission_data import NARRATIVE_CHOICES

        choice = NARRATIVE_CHOICES.get(choice_key)
        if not choice:
            return {}

        ns = db.query(models.NarrativeState).filter_by(campaign_id=campaign_id).first()
        if not ns:
            ns = models.NarrativeState(campaign_id=campaign_id, flags={})
            db.add(ns)

        flags = dict(ns.flags or {})
        flags[choice["flag_set"]] = True
        ns.flags = flags
        db.commit()
        return flags

    # ── Tactic tracking & adaptation ─────────────────────────────────────────

    def record_tactic(self, campaign_id: int, tactic_type: str, db: Session) -> None:
        if tactic_type not in TACTIC_TYPES:
            return
        profile = db.query(models.AIAdaptationProfile).filter_by(campaign_id=campaign_id).first()
        if not profile:
            profile = models.AIAdaptationProfile(campaign_id=campaign_id, tactic_history=[])
            db.add(profile)

        history = list(profile.tactic_history or [])
        history.append(tactic_type)
        # Keep only last MAX_HISTORY entries
        profile.tactic_history = history[-MAX_HISTORY:]
        db.commit()

    def get_adaptation_modifiers(self, campaign_id: int, db: Session) -> Dict[str, Any]:
        profile = db.query(models.AIAdaptationProfile).filter_by(campaign_id=campaign_id).first()
        if not profile or not profile.tactic_history:
            return {}

        history = profile.tactic_history
        n = len(history)
        counts: Dict[str, int] = {}
        for t in history:
            counts[t] = counts.get(t, 0) + 1

        dominant = max(counts, key=lambda k: counts[k])
        dominant_pct = counts[dominant] / n

        if dominant_pct <= 0.6:
            return {}  # no strong pattern yet

        if dominant == "ddos":
            return {
                "ddos_effectiveness": 0.3,
                "enemy_bandwidth": 2.0,
                "scrubbers_active": True,
            }
        if dominant == "stealth":
            return {
                "detection_sensitivity": 1.5,
                "honeypot_density": 1.5,
            }
        if dominant == "social_engineering":
            return {
                "npc_suspicion": 1.5,
                "political_heat": 1.3,
            }
        if dominant == "exploit":
            return {
                "patch_speed": 1.5,
                "exploit_ttl": 0.5,
            }
        if dominant == "brute_force":
            return {
                "lockout_sensitivity": 1.5,
                "honeypot_density": 1.2,
            }
        return {}


campaign_engine = CampaignEngine()
