from pydantic import BaseModel, Field
from typing import List, Optional, Dict
from datetime import datetime

class UserBase(BaseModel):
    username: str
    email: str

class UserCreate(UserBase):
    password: str
    role_id: int

class UserOut(UserBase):
    id: int
    role_id: int
    is_active: bool
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

# --- STRICT WEBSOCKET SCHEMA (Section 5) ---

class AnimationTrigger(BaseModel):
    style: str = Field(..., pattern="^(pulse_red|shield_blue|wave_amber|laser_cyan|satellite_beam|bgp_flash)$")
    speed: str

class GRCImpact(BaseModel):
    violated_frameworks: List[str]
    simulated_fines_usd: float

class WhiteTeamState(BaseModel):
    tiber_eu_phase: str
    conflict_level: str = Field(..., pattern="^(Peace|Gray Zone|Total War)$")
    grc_impact: GRCImpact

class RedTeamState(BaseModel):
    stealth_level: str
    active_c2_nodes: int

class SOCState(BaseModel):
    ticket_status: str
    phase: str

class SimulationEvent(BaseModel):
    type: str = Field(..., pattern="^(ATTACK|DEFENSE|INJECT|TUNE|CTI_UPDATE|ERROR)$")
    framework: str
    technique: str
    vector_type: str = Field(..., pattern="^(Network|RF|Optical|Quantum|DMA|Neural|Steganographic|BGP|Satellite)$")
    success: bool
    cti_payload: Dict[str, str]
    white_team_state: WhiteTeamState
    red_team_state: RedTeamState
    soc_state: SOCState
    animation_trigger: AnimationTrigger

class TelemetryData(BaseModel):
    tick_id: int
    timestamp: datetime
    kill_chain_stage: str
    events: List[SimulationEvent]
