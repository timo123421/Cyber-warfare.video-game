from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

class AnimationTrigger(BaseModel):
    style: str = Field(..., description="E.g., pulse_red, shield_blue, laser_cyan")
    speed: str = Field(..., description="slow, medium, or fast")

class SimulationEvent(BaseModel):
    type: str = Field(..., pattern="^(ATTACK|DEFENSE|ERROR)$")
    framework: str
    technique: str
    vector_type: str = Field(..., pattern="^(Network|RF|Optical|Quantum)$")
    source_node_id: str
    target_node_id: str
    success: bool
    animation_trigger: AnimationTrigger

class PurpleTeamInsight(BaseModel):
    detection_gap: bool
    recommendation: str

class TelemetryPayload(BaseModel):
    tick_id: int
    timestamp: str
    kill_chain_stage: str
    events: List[SimulationEvent]
    purple_team_insight: PurpleTeamInsight
