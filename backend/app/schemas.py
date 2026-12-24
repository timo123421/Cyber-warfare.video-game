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


# --- MULTIPLAYER SCHEMAS ---

class MatchCreateRequest(BaseModel):
    scenario_tier: int = Field(ge=1, le=3)

class MatchJoinRequest(BaseModel):
    match_code: str = Field(min_length=6, max_length=6)
    team: str = Field(pattern="^(red|blue|purple)$")

class MatchInfo(BaseModel):
    match_id: int
    match_code: str
    status: str
    scenario_tier: int
    player_count: int
    team_counts: Dict[str, int]  # {red: n, blue: n, purple: n}

class PlayerPromptRequest(BaseModel):
    prompt_text: str = Field(min_length=1, max_length=500)

class TeamUpgradeRequest(BaseModel):
    bonus_type: str = Field(pattern="^(offensive|defensive|focus_only)$")
    focus: Optional[str] = Field(default=None, pattern="^(offensive|defensive)$")

class ScoreboardEntry(BaseModel):
    team: str
    total_score: int
    player_count: int

class MultiplayerTelemetry(TelemetryData):
    """TelemetryData extended with multiplayer scoring fields."""
    match_id: int
    scores: Dict[str, int]       # cumulative scores per team
    tick_delta: Dict[str, int]   # points earned this tick per team


# ─── CAMPAIGN SCHEMAS ─────────────────────────────────────────────────────────

class MissionObjective(BaseModel):
    id: str
    description: str
    completed: bool = False

class MissionBriefing(BaseModel):
    mission_id: str
    title: str
    type: str                    # infiltration | sabotage | defense
    briefing_text: str
    objectives: List[MissionObjective]
    difficulty: int              # 1–5
    reward_currency: int
    reward_infamy: int
    status: str = "locked"      # locked | available | completed | failed
    requires_flags: List[str] = []
    narrative_unlocks: List[str] = []

class NarrativeChoice(BaseModel):
    key: str
    label: str
    consequence_hint: str
    flag_set: str                # flag this choice sets

class MissionResult(BaseModel):
    mission_id: str
    success: bool
    choices_made: Dict[str, str] = {}
    currency_earned: int
    infamy_earned: int
    narrative_flags_set: List[str] = []

class HubUpgrade(BaseModel):
    current_level: int
    next_level: int
    cost: int
    unlocks: List[str]

class CampaignState(BaseModel):
    campaign_id: int
    faction: str
    hub_level: int
    currency: int
    infamy: int
    narrative_flags: Dict[str, bool] = {}
    available_missions: List[MissionBriefing] = []

    class Config:
        from_attributes = True

class CampaignCreateRequest(BaseModel):
    faction: str = Field(pattern="^(shadow_broker|liberation_front|ghost_protocol)$")

class MissionActionRequest(BaseModel):
    action_type: str = Field(pattern="^(ddos|stealth|social_engineering|exploit|brute_force|defend|reroute|hunter_killer)$")
    target: Optional[str] = None
    prompt_text: Optional[str] = None

class MissionChoiceRequest(BaseModel):
    choice_key: str


# ─── SIEGE SCHEMAS ────────────────────────────────────────────────────────────

class SiegePosition(BaseModel):
    x: float
    y: float

class SiegeTopologyPlacement(BaseModel):
    node_type: str = Field(
        pattern="^(honeypot|firewall|ice_tripwire|ice_blackhole|ice_counter_trace)$"
    )
    position: SiegePosition


# ─── DARKNET RACE SCHEMAS ─────────────────────────────────────────────────────

class RaceInfectRequest(BaseModel):
    node_id: str
    action_prompt: Optional[str] = None

class RaceStealRequest(BaseModel):
    node_id: str
    action_prompt: Optional[str] = None


# ─── GHOST MACHINE SCHEMAS ────────────────────────────────────────────────────

class GhostScanRequest(BaseModel):
    target_player_id: int

class GhostAttackRequest(BaseModel):
    target_player_id: int
    damage: int = Field(default=20, ge=1, le=50)


# ─── RANKED MATCHMAKING SCHEMAS ───────────────────────────────────────────────

class RankedMatchResult(BaseModel):
    status: str           # "queued" | "matched"
    queue_position: Optional[int] = None
    match_id: Optional[int] = None
    opponent_id: Optional[int] = None


# ─── HEIST SCHEMAS ────────────────────────────────────────────────────────────

class HeistJoinRequest(BaseModel):
    role: str = Field(pattern="^(scrapper|ghost|overwatch)$")

class HeistActionRequest(BaseModel):
    action: str


# ─── MIDNIGHT PROTOCOL & MULTI-MODE SCHEMAS ───────────────────────────────────

class DeckBuyRequest(BaseModel):
    item_type: str = Field(pattern="^(deck|program)$")
    key: str

class DeckEquipRequest(BaseModel):
    equipped_deck: Optional[str] = None
    equipped_programs: Optional[List[str]] = None

class CallsignUpdateRequest(BaseModel):
    callsign: str = Field(min_length=2, max_length=20)

class DeckCommandRequest(BaseModel):
    command: str = Field(min_length=1, max_length=300)
    target_node_id: Optional[str] = None

class InboxChoiceRequest(BaseModel):
    choice_key: str

class UniversalJoinRequest(BaseModel):
    match_code: str = Field(min_length=6, max_length=6)
    team: Optional[str] = Field(default="red", pattern="^(red|blue|purple)$")
    role: Optional[str] = Field(default="ghost", pattern="^(scrapper|ghost|overwatch)$")

class CreateModeRoomRequest(BaseModel):
    scenario_tier: int = Field(default=1, ge=1, le=3)
    vs_bot: bool = True
    contract_id: Optional[str] = None
    role: Optional[str] = None

class ToggleBotsRequest(BaseModel):
    enabled: bool
