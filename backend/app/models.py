from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, JSON, DateTime
from sqlalchemy.orm import relationship
from .database import Base

class Role(Base):
    __tablename__ = "roles"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    is_active = Column(Boolean, default=True)
    role_id = Column(Integer, ForeignKey("roles.id"))
    
    role = relationship("Role")

class PlayerProfile(Base):
    __tablename__ = "player_profiles"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    faction_preference = Column(String)
    unlocked_skills = Column(JSON)
    total_matches = Column(Integer, default=0)

class Match(Base):
    __tablename__ = "matches"
    id = Column(Integer, primary_key=True, index=True)
    scenario_type = Column(String)
    current_tick = Column(Integer, default=0)
    status = Column(String)
    grc_simulated_fines_usd = Column(Integer, default=0)
    match_code = Column(String(8), unique=True, index=True, nullable=True)
    match_type = Column(String, default="standard_64")  # standard_64|siege_1v1|siege_2v2|darknet_race|ghost_machine|syndicate_heist|endless_horde
    max_players = Column(Integer, default=64)
    scenario_tier = Column(Integer, default=1)
    started_at = Column(DateTime, nullable=True)
    finished_at = Column(DateTime, nullable=True)
    final_scores = Column(JSON, nullable=True)

class Scenario(Base):
    __tablename__ = "scenarios"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    tier = Column(Integer)
    description = Column(String)

from datetime import datetime

class MatchPlayer(Base):
    __tablename__ = "match_players"
    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    team = Column(String)  # "red" | "blue" | "purple"
    joined_at = Column(DateTime, default=datetime.utcnow)
    total_score = Column(Integer, default=0)

    match = relationship("Match")
    user = relationship("User")

class PlayerPrompt(Base):
    __tablename__ = "player_prompts"
    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    team = Column(String)
    prompt_text = Column(String)
    submitted_at = Column(DateTime, default=datetime.utcnow)
    tick_id = Column(Integer, nullable=True)

class TickScore(Base):
    __tablename__ = "tick_scores"
    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), index=True)
    tick_id = Column(Integer)
    team = Column(String)
    points_delta = Column(Integer)
    reason = Column(String)
    scored_at = Column(DateTime, default=datetime.utcnow)


# ─── CAMPAIGN TABLES ──────────────────────────────────────────────────────────

class Campaign(Base):
    __tablename__ = "campaigns"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    faction = Column(String)          # shadow_broker | liberation_front | ghost_protocol
    hub_level = Column(Integer, default=1)
    infamy = Column(Integer, default=0)
    currency = Column(Integer, default=0)  # dark-web credits
    created_at = Column(DateTime, default=datetime.utcnow)

    user = relationship("User")
    missions = relationship("CampaignMission", back_populates="campaign")


class CampaignMission(Base):
    __tablename__ = "campaign_missions"
    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), index=True)
    mission_id = Column(String, index=True)   # key like "t1_m1_telecom"
    status = Column(String, default="locked")  # locked|available|completed|failed
    choices_made = Column(JSON, default=dict)
    completed_at = Column(DateTime, nullable=True)

    campaign = relationship("Campaign", back_populates="missions")


class NarrativeState(Base):
    __tablename__ = "narrative_states"
    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), unique=True, index=True)
    flags = Column(JSON, default=dict)   # e.g. {"blackmailed_politician": true}

    campaign = relationship("Campaign")


class AIAdaptationProfile(Base):
    __tablename__ = "ai_adaptation_profiles"
    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), unique=True, index=True)
    tactic_history = Column(JSON, default=list)  # list of tactic strings, max 10

    campaign = relationship("Campaign")


# ─── INFAMY & BOUNTY ──────────────────────────────────────────────────────────

INFAMY_TITLES = [
    (5000, "The Architect"),
    (1000, "Black Hat Legend"),
    (500,  "Gray Hat"),
    (100,  "Script Kiddie"),
    (0,    "Unknown"),
]


def get_infamy_title(infamy: int) -> str:
    for threshold, title in INFAMY_TITLES:
        if infamy >= threshold:
            return title
    return "Unknown"


class BountyTarget(Base):
    __tablename__ = "bounty_targets"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True)
    bounty_value = Column(Integer, default=100)
    posted_at = Column(DateTime, default=datetime.utcnow)
    claimed_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    user = relationship("User", foreign_keys=[user_id])
    claimed_by = relationship("User", foreign_keys=[claimed_by_user_id])


# ─── COSMETICS ────────────────────────────────────────────────────────────────

THEME_DEFINITIONS = [
    {"key": "cyberpunk_blue",  "name": "Cyberpunk Blue",   "unlock_cost": 0,    "colors": {"bg": "#0a0a1a", "text": "#60a5fa", "accent": "#3b82f6", "border": "#1e3a5f", "glow": "#2563eb"}},
    {"key": "phosphor_green",  "name": "Phosphor Green",   "unlock_cost": 100,  "colors": {"bg": "#0a0f0a", "text": "#4ade80", "accent": "#22c55e", "border": "#14532d", "glow": "#16a34a"}},
    {"key": "crimson_blood",   "name": "Crimson Blood",    "unlock_cost": 500,  "colors": {"bg": "#0f0a0a", "text": "#f87171", "accent": "#ef4444", "border": "#7f1d1d", "glow": "#dc2626"}},
    {"key": "corporate_white", "name": "Corporate White",  "unlock_cost": 250,  "colors": {"bg": "#f8fafc", "text": "#1e293b", "accent": "#0ea5e9", "border": "#cbd5e1", "glow": "#38bdf8"}},
    {"key": "void_black",      "name": "Void Black",       "unlock_cost": 1000, "colors": {"bg": "#000000", "text": "#71717a", "accent": "#52525b", "border": "#27272a", "glow": "#3f3f46"}},
]

AUDIO_PACK_DEFINITIONS = [
    {"key": "default",     "name": "Default",    "unlock_cost": 0},
    {"key": "synthwave",   "name": "Synthwave",  "unlock_cost": 500},
    {"key": "glitch_core", "name": "Glitch Core","unlock_cost": 1000},
]


class TerminalTheme(Base):
    __tablename__ = "terminal_themes"
    id = Column(Integer, primary_key=True, index=True)
    key = Column(String, unique=True, index=True)
    name = Column(String)
    description = Column(String, default="")
    unlock_cost = Column(Integer, default=0)
    preview_colors = Column(JSON)


class PlayerCosmetics(Base):
    __tablename__ = "player_cosmetics"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True)
    active_theme = Column(String, default="cyberpunk_blue")
    unlocked_themes = Column(JSON, default=list)   # list of keys
    active_audio_pack = Column(String, default="default")
    unlocked_audio_packs = Column(JSON, default=list)

    user = relationship("User")


# ─── SEASONS ──────────────────────────────────────────────────────────────────

class Season(Base):
    __tablename__ = "seasons"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    start_date = Column(DateTime)
    end_date = Column(DateTime)
    is_active = Column(Boolean, default=False)


class SeasonRank(Base):
    __tablename__ = "season_ranks"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True)
    season_id = Column(Integer, ForeignKey("seasons.id"), index=True)
    infamy_earned_this_season = Column(Integer, default=0)
    rank_tier = Column(String, default="unranked")
    peak_rank = Column(Integer, default=0)

    user = relationship("User")
    season = relationship("Season")


# ─── MIDNIGHT PROTOCOL CYBERDECK & REPUTATION ─────────────────────────────────

class CyberdeckProfile(Base):
    __tablename__ = "cyberdeck_profiles"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, index=True)
    callsign = Column(String, default="DATA")
    credits = Column(Integer, default=600)
    equipped_deck = Column(String, default="mk1_homebrew")
    unlocked_decks = Column(JSON, default=list)
    unlocked_programs = Column(JSON, default=dict)
    equipped_programs = Column(JSON, default=list)
    white_hat = Column(Integer, default=10)
    grey_hat = Column(Integer, default=15)
    black_hat = Column(Integer, default=10)
    read_emails = Column(JSON, default=list)
    completed_contracts = Column(JSON, default=list)
    netruns_completed = Column(Integer, default=0)

    user = relationship("User")
