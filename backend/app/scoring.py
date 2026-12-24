from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from . import models

POINTS = {
    "red": {
        "attack_success": 10,
        "node_compromised": 20,
        "kill_chain_advanced": 5,
    },
    "blue": {
        "attack_blocked": 10,
        "node_recovered": 15,
        "detection_fired": 5,
    },
    "purple": {
        "sigma_rule_generated": 10,
        "detection_gap_found": 5,
        "purple_rule_caught_red": 15,
    },
}

# Maps outcome keys to (team, points_key)
OUTCOME_MAP = {
    "red_attack_succeeded":   ("red",    "attack_success"),
    "node_was_compromised":   ("red",    "node_compromised"),
    "kill_chain_advanced":    ("red",    "kill_chain_advanced"),
    "attack_was_blocked":     ("blue",   "attack_blocked"),
    "node_recovered":         ("blue",   "node_recovered"),
    "detection_fired":        ("blue",   "detection_fired"),
    "sigma_rule_generated":   ("purple", "sigma_rule_generated"),
    "detection_gap_found":    ("purple", "detection_gap_found"),
    "purple_rule_caught_red": ("purple", "purple_rule_caught_red"),
}


def calculate_tick_scores(
    match_id: int,
    tick_id: int,
    tick_outcomes: Dict[str, bool],
    db: Session,
    team_progression: Optional[Dict[str, Any]] = None,
) -> Dict[str, int]:
    """
    Calculate points earned this tick for each team (scaled by stacking offensive/defensive
    bonuses), persist TickScore rows, and update MatchPlayer.total_score.
    """
    deltas: Dict[str, int] = {"red": 0, "blue": 0, "purple": 0}
    prog = team_progression or {}

    for outcome_key, (team, points_key) in OUTCOME_MAP.items():
        if tick_outcomes.get(outcome_key):
            base_pts = POINTS[team][points_key]
            tp = prog.get(team) or {}
            off_s = int(tp.get("offensive_stacks", 0))
            def_s = int(tp.get("defensive_stacks", 0))
            if team == "blue":
                mult = 1.0 + 0.12 * def_s + 0.08 * off_s
            else:
                mult = 1.0 + 0.12 * off_s + 0.08 * def_s
            pts = int(round(base_pts * mult))
            deltas[team] += pts
            db.add(models.TickScore(
                match_id=match_id,
                tick_id=tick_id,
                team=team,
                points_delta=pts,
                reason=outcome_key,
            ))

    # Bulk-update cumulative scores per team in one pass
    for team, pts in deltas.items():
        if pts > 0:
            db.query(models.MatchPlayer).filter(
                models.MatchPlayer.match_id == match_id,
                models.MatchPlayer.team == team,
            ).update(
                {models.MatchPlayer.total_score: models.MatchPlayer.total_score + pts},
                synchronize_session=False,
            )

    db.commit()
    return deltas
