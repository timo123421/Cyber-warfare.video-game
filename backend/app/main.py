from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import List, Optional
import asyncio
import json
import redis.asyncio as aioredis
import os

from . import models, schemas, auth, database, engine
from .match_manager import match_manager
from .match_manager import (
    SiegeRoom as _SiegeRoom,
    DarknetRaceRoom as _DarknetRaceRoom,
    GhostMachineRoom as _GhostMachineRoom,
    HeistRoom as _HeistRoom,
    HEIST_ROLES as _HEIST_ROLES,
)
from .campaign_engine import campaign_engine
from .mission_runner import mission_runner

app = FastAPI(title="CyberTwin Orchestrator")

# ─── RANKED MATCHMAKING STATE ─────────────────────────────────────────────────
# In-memory ranked queue: list of {"user_id": int, "infamy": int}
_ranked_queue: list = []
_ranked_queue_lock = asyncio.Lock()
RANKED_INFAMY_RANGE = 200   # max infamy gap for a ranked match

# Redis for WebSocket Pub/Sub
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

@app.on_event("startup")
async def startup_event():
    database.create_tables()
    await engine.engine.initialize()
    asyncio.create_task(simulation_loop())

async def simulation_loop():
    while True:
        if engine.engine.is_running:
            await engine.engine.run_tick()
        await asyncio.sleep(15)

@app.post("/api/auth/guest", response_model=schemas.Token)
async def guest_login(db: Session = Depends(database.get_db)):
    """Create (or find) a guest user and return a JWT. Idempotent."""
    username = "guest_user"
    user = db.query(models.User).filter(models.User.username == username).first()
    if not user:
        # Ensure a default role exists
        role = db.query(models.Role).filter(models.Role.name == "PLAYER").first()
        if not role:
            role = models.Role(name="PLAYER")
            db.add(role)
            db.commit()
            db.refresh(role)
        user = models.User(
            username=username,
            email="guest@cybertwin.local",
            hashed_password="$guest$no_password_needed",
            is_active=True,
            role_id=role.id,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    access_token = auth.create_access_token(data={"sub": username})
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/users/me", response_model=schemas.UserOut)
async def read_users_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user

@app.post("/simulate/start")
async def start_simulation(tier: int, current_user: models.User = Depends(auth.get_current_user)):
    if current_user.role.name not in ["ADMIN", "WHITE_TEAM"]:
        raise HTTPException(status_code=403, detail="Not authorized to start simulation")
    await engine.engine.set_scenario(tier)
    engine.engine.is_running = True
    return {"message": f"Simulation started at Tier {tier}"}

@app.post("/simulate/tick")
async def trigger_tick(telemetry: Optional[schemas.TelemetryData] = None, current_user: models.User = Depends(auth.get_current_user)):
    if current_user.role.name not in ["ADMIN", "WHITE_TEAM"]:
        raise HTTPException(status_code=403, detail="Not authorized to trigger tick")
    
    telemetry_dict = telemetry.model_dump() if telemetry else None
    await engine.engine.run_tick(external_telemetry=telemetry_dict)
    return {"message": "Tick executed"}

@app.get("/simulate/report")
async def get_simulation_report(current_user: models.User = Depends(auth.get_current_user)):
    return engine.engine.generate_report()

# --- WEBSOCKET ENDPOINT (Section 5) ---

@app.websocket("/ws/telemetry")
async def websocket_telemetry(websocket: WebSocket):
    await websocket.accept()
    r = await aioredis.from_url(REDIS_URL)
    pubsub = r.pubsub()
    await pubsub.subscribe("telemetry")

    try:
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True)
            if message:
                raw = message["data"]
                await websocket.send_text(
                    raw if isinstance(raw, str) else raw.decode("utf-8")
                )
            await asyncio.sleep(0.1)
    except WebSocketDisconnect:
        await pubsub.unsubscribe("telemetry")
        await r.aclose()
    except Exception as e:
        print(f"WebSocket Error: {e}")
        await websocket.close()


# ─── MULTIPLAYER ENDPOINTS ────────────────────────────────────────────────────

@app.post("/api/matches", response_model=schemas.MatchInfo)
async def create_match(
    req: schemas.MatchCreateRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = await match_manager.create_match(db, req.scenario_tier, current_user.id)
    return schemas.MatchInfo(
        match_id=room.match_id,
        match_code=room.match_code,
        status=room.status,
        scenario_tier=room.scenario_tier,
        player_count=0,
        team_counts={"red": 0, "blue": 0, "purple": 0},
    )


@app.post("/api/matches/join", response_model=schemas.MatchInfo)
async def join_match(
    req: schemas.MatchJoinRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room_by_code(req.match_code.upper())
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status != "lobby":
        raise HTTPException(status_code=400, detail="Match already started")

    # Check player not already in this match
    existing = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=room.match_id, user_id=current_user.id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Already joined this match")

    # Check team capacity (max 22 per team for 64 total)
    team_count = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=room.match_id, team=req.team)
        .count()
    )
    if team_count >= 22:
        raise HTTPException(status_code=400, detail="Team is full")

    db.add(models.MatchPlayer(
        match_id=room.match_id,
        user_id=current_user.id,
        team=req.team,
    ))
    db.commit()

    all_players = (
        db.query(models.MatchPlayer).filter_by(match_id=room.match_id).all()
    )
    team_counts = {"red": 0, "blue": 0, "purple": 0}
    for p in all_players:
        team_counts[p.team] = team_counts.get(p.team, 0) + 1

    return schemas.MatchInfo(
        match_id=room.match_id,
        match_code=room.match_code,
        status=room.status,
        scenario_tier=room.scenario_tier,
        player_count=len(all_players),
        team_counts=team_counts,
    )


@app.post("/api/matches/{match_id}/start")
async def start_match(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status != "lobby":
        raise HTTPException(status_code=400, detail="Match not in lobby state")

    db.query(models.Match).filter_by(id=match_id).update({"status": "active"})
    db.commit()

    await room.start_tick_loop()
    return {"message": "Match started", "match_id": match_id}


@app.post("/api/matches/{match_id}/prompt")
async def submit_prompt(
    match_id: int,
    req: schemas.PlayerPromptRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room or room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    mp = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=match_id, user_id=current_user.id)
        .first()
    )
    if not mp:
        raise HTTPException(status_code=403, detail="Not a member of this match")

    await room.add_prompt(mp.team, req.prompt_text)

    db.add(models.PlayerPrompt(
        match_id=match_id,
        user_id=current_user.id,
        team=mp.team,
        prompt_text=req.prompt_text,
    ))
    db.commit()

    return {"status": "queued", "team": mp.team}


@app.get("/api/matches/{match_id}/scoreboard", response_model=List[schemas.ScoreboardEntry])
async def get_scoreboard(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    results = (
        db.query(
            models.MatchPlayer.team,
            func.sum(models.MatchPlayer.total_score).label("total"),
            func.count(models.MatchPlayer.id).label("count"),
        )
        .filter(models.MatchPlayer.match_id == match_id)
        .group_by(models.MatchPlayer.team)
        .all()
    )
    return [
        schemas.ScoreboardEntry(
            team=r.team,
            total_score=r.total or 0,
            player_count=r.count,
        )
        for r in results
    ]


@app.websocket("/ws/match/{match_id}")
async def websocket_match(websocket: WebSocket, match_id: int):
    """Per-match WebSocket — subscribes to match-scoped Redis channel."""
    await websocket.accept()
    r = await aioredis.from_url(REDIS_URL)
    pubsub = r.pubsub()
    channel = f"match:{match_id}:telemetry"
    await pubsub.subscribe(channel)

    try:
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True)
            if message:
                raw = message["data"]
                await websocket.send_text(
                    raw if isinstance(raw, str) else raw.decode("utf-8")
                )
            await asyncio.sleep(0.05)
    except WebSocketDisconnect:
        await pubsub.unsubscribe(channel)
        await r.aclose()
    except Exception as e:
        print(f"Match WebSocket Error: {e}")
        await websocket.close()


# ─── CAMPAIGN ENDPOINTS ───────────────────────────────────────────────────────

import json as _json

def _load_hub_config():
    import pathlib
    p = pathlib.Path(__file__).parent / "missions" / "hub_config.json"
    with open(p) as f:
        return _json.load(f)


@app.post("/api/campaign", response_model=schemas.CampaignState)
async def create_campaign(
    req: schemas.CampaignCreateRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = models.Campaign(user_id=current_user.id, faction=req.faction)
    db.add(campaign)
    db.flush()

    # Create linked narrative state and adaptation profile
    db.add(models.NarrativeState(campaign_id=campaign.id, flags={}))
    db.add(models.AIAdaptationProfile(campaign_id=campaign.id, tactic_history=[]))
    db.commit()

    state = campaign_engine.get_campaign_state(campaign.id, db)
    return state


@app.get("/api/campaign/{campaign_id}", response_model=schemas.CampaignState)
async def get_campaign(
    campaign_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    state = campaign_engine.get_campaign_state(campaign_id, db)
    return state


@app.get("/api/campaign/{campaign_id}/missions", response_model=List[schemas.MissionBriefing])
async def list_missions(
    campaign_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")
    return campaign_engine.get_available_missions(campaign_id, db)


@app.post("/api/campaign/{campaign_id}/missions/{mission_id}/start")
async def start_mission(
    campaign_id: int,
    mission_id: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")

    modifiers = campaign_engine.get_adaptation_modifiers(campaign_id, db)
    try:
        state = mission_runner.start_mission(campaign_id, mission_id, modifiers, db)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    return state.to_dict()


@app.post("/api/campaign/{campaign_id}/missions/{mission_id}/action")
async def mission_action(
    campaign_id: int,
    mission_id: str,
    req: schemas.MissionActionRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")

    active = mission_runner.get_active(campaign_id)
    if not active or active.mission_id != mission_id:
        raise HTTPException(status_code=400, detail="Mission not active")

    # Record tactic for adaptation
    campaign_engine.record_tactic(campaign_id, req.action_type, db)

    result = mission_runner.process_action(campaign_id, req.action_type, req.target, db)

    # Auto-complete if terminal state reached
    if result.get("failed") or result.get("succeeded"):
        mission_runner.complete_mission(
            campaign_id, mission_id, bool(result.get("succeeded")), {}, db
        )

    return result


@app.post("/api/campaign/{campaign_id}/missions/{mission_id}/choice")
async def mission_choice(
    campaign_id: int,
    mission_id: str,
    req: schemas.MissionChoiceRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")

    flags = campaign_engine.apply_narrative_choice(campaign_id, req.choice_key, db)
    return {"flags": flags, "choice_applied": req.choice_key}


@app.post("/api/campaign/{campaign_id}/hub/upgrade")
async def upgrade_hub(
    campaign_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    campaign = db.query(models.Campaign).filter_by(id=campaign_id, user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=404, detail="Campaign not found")

    hub_config = _load_hub_config()
    next_level = campaign.hub_level + 1
    if str(next_level) not in hub_config:
        raise HTTPException(status_code=400, detail="Already at maximum hub level")

    cost = hub_config[str(next_level)]["cost"]
    if campaign.currency < cost:
        raise HTTPException(status_code=400, detail=f"Insufficient credits (need {cost})")

    campaign.currency -= cost
    campaign.hub_level = next_level
    db.commit()

    return {
        "hub_level": campaign.hub_level,
        "currency": campaign.currency,
        "unlocks": hub_config[str(next_level)]["unlocks"],
        "name": hub_config[str(next_level)]["name"],
    }


# ─── SIEGE ENDPOINTS ──────────────────────────────────────────────────────────

import random as _random

@app.post("/api/matches/{match_id}/build/place")
async def siege_place_topology(
    match_id: int,
    req: schemas.SiegeTopologyPlacement,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _SiegeRoom):
        raise HTTPException(status_code=404, detail="Siege match not found")
    if not room.build_phase:
        raise HTTPException(status_code=400, detail="Build phase has ended")

    accepted = room.add_topology_patch(
        req.node_type, {"x": req.position.x, "y": req.position.y}
    )
    if not accepted:
        raise HTTPException(status_code=400, detail="Placement rejected")

    return {
        "status": "placed",
        "node_type": req.node_type,
        "position": {"x": req.position.x, "y": req.position.y},
        "total_placements": len(room.topology_patches),
    }


# ─── DARKNET RACE ENDPOINTS ───────────────────────────────────────────────────

@app.post("/api/matches/{match_id}/race/infect")
async def race_infect(
    match_id: int,
    req: schemas.RaceInfectRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _DarknetRaceRoom):
        raise HTTPException(status_code=404, detail="Darknet race match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    strength = _random.uniform(70.0, 95.0)
    changed = room.infect_node(current_user.id, req.node_id, strength)
    node = next((n for n in room.nodes if n["id"] == req.node_id), None)

    return {
        "node_id": req.node_id,
        "owned": changed,
        "strength": round(strength, 1),
        "node": node,
        "your_score": room.scores().get(current_user.id, 0),
    }


@app.post("/api/matches/{match_id}/race/steal")
async def race_steal(
    match_id: int,
    req: schemas.RaceStealRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _DarknetRaceRoom):
        raise HTTPException(status_code=404, detail="Darknet race match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    strength = _random.uniform(75.0, 100.0)
    flipped = room.steal_node(current_user.id, req.node_id, strength)
    node = next((n for n in room.nodes if n["id"] == req.node_id), None)

    return {
        "node_id": req.node_id,
        "flipped": flipped,
        "attack_strength": round(strength, 1),
        "node": node,
        "your_score": room.scores().get(current_user.id, 0),
    }


@app.get("/api/matches/{match_id}/race/map")
async def race_map(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _DarknetRaceRoom):
        raise HTTPException(status_code=404, detail="Darknet race match not found")

    return {
        "nodes": room.nodes,
        "scores": {str(k): v for k, v in room.scores().items()},
        "time_remaining": room.time_remaining,
        "total_nodes": len(room.nodes),
    }


# ─── GHOST MACHINE ENDPOINTS ──────────────────────────────────────────────────

@app.post("/api/matches/{match_id}/ghost/scan")
async def ghost_scan(
    match_id: int,
    req: schemas.GhostScanRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """
    Scan a target player. After SCAN_REVEAL_THRESHOLD successful scans,
    the target's ghost_address is fully revealed and direct attacks unlock.
    """
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _GhostMachineRoom):
        raise HTTPException(status_code=404, detail="Ghost machine match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    # Auto-register caller on first action
    room.register_ghost_player(current_user.id)

    intel = room.submit_scan(attacker_id=current_user.id, target_id=req.target_player_id)
    if "error" in intel:
        raise HTTPException(status_code=404, detail=intel["error"])
    return intel


@app.post("/api/matches/{match_id}/ghost/attack")
async def ghost_attack(
    match_id: int,
    req: schemas.GhostAttackRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Direct attack — only available after target is fully revealed via scans."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _GhostMachineRoom):
        raise HTTPException(status_code=404, detail="Ghost machine match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    room.register_ghost_player(current_user.id)
    result = room.direct_attack(
        attacker_id=current_user.id,
        target_id=req.target_player_id,
        damage=req.damage,
    )
    if "error" in result:
        raise HTTPException(status_code=403, detail=result["error"])
    return result


@app.get("/api/matches/{match_id}/ghost/status")
async def ghost_status(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Return caller's own ghost_address and hp, plus their scan intel on all targets."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _GhostMachineRoom):
        raise HTTPException(status_code=404, detail="Ghost machine match not found")

    room.register_ghost_player(current_user.id)
    my_id = current_user.id
    scans_by_target = room.scan_counts.get(my_id, {})
    revealed_targets = room.revealed.get(my_id, {})

    return {
        "my_ghost_address": room.ghost_addresses.get(my_id, "UNREGISTERED"),
        "my_hp": room.player_hp.get(my_id, 100),
        "scans": {
            str(tid): {
                "count": cnt,
                "revealed": revealed_targets.get(tid, False),
            }
            for tid, cnt in scans_by_target.items()
        },
    }


# ─── RANKED MATCHMAKING ───────────────────────────────────────────────────────

@app.post("/api/matchmaking/ranked", response_model=schemas.RankedMatchResult)
async def ranked_matchmaking(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """
    Queue for a ranked Ghost Machine 1v1 match.
    Matches players within ±200 infamy. Returns immediately with status
    'matched' (match_id included) or 'queued' (position included).
    """
    # Fetch caller's infamy from their campaign (if any), default 0
    campaign_row = (
        db.query(models.Campaign)
        .filter(models.Campaign.user_id == current_user.id)
        .first()
    )
    my_infamy = campaign_row.infamy if campaign_row else 0

    async with _ranked_queue_lock:
        # Remove any stale entry for this player
        global _ranked_queue
        _ranked_queue = [e for e in _ranked_queue if e["user_id"] != current_user.id]

        # Try to find an existing queued opponent within infamy range
        opponent_entry = None
        for entry in _ranked_queue:
            if abs(entry["infamy"] - my_infamy) <= RANKED_INFAMY_RANGE:
                opponent_entry = entry
                break

        if opponent_entry:
            # Match found — remove opponent from queue
            _ranked_queue = [e for e in _ranked_queue if e["user_id"] != opponent_entry["user_id"]]

            # Create GhostMachineRoom
            code = "".join(__import__("secrets").choice(__import__("string").ascii_uppercase + __import__("string").digits) for _ in range(6))
            match_obj = models.Match(
                scenario_type="ghost_machine",
                status="active",
                match_code=code,
                max_players=2,
                scenario_tier=1,
            )
            db.add(match_obj)
            db.commit()
            db.refresh(match_obj)

            room = _GhostMachineRoom(match_obj.id, code, scenario_tier=1)
            room.register_ghost_player(current_user.id)
            room.register_ghost_player(opponent_entry["user_id"])
            room.status = "active"
            match_manager._rooms[match_obj.id] = room

            return schemas.RankedMatchResult(
                status="matched",
                match_id=match_obj.id,
                opponent_id=opponent_entry["user_id"],
            )
        else:
            # Add to queue
            _ranked_queue.append({"user_id": current_user.id, "infamy": my_infamy})
            return schemas.RankedMatchResult(
                status="queued",
                queue_position=len(_ranked_queue),
            )


# ─── HEIST ENDPOINTS ──────────────────────────────────────────────────────────

@app.post("/api/heists/{heist_id}/create")
async def create_heist(
    heist_id: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Create a new heist lobby for the given heist_id."""
    import string as _s, secrets as _sec
    code = "".join(_sec.choice(_s.ascii_uppercase + _s.digits) for _ in range(6))
    match_obj = models.Match(
        scenario_type=f"heist_{heist_id}",
        status="lobby",
        match_code=code,
        max_players=4,
        scenario_tier=2,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _HeistRoom(match_obj.id, code, scenario_tier=2, heist_id=heist_id)
    match_manager._rooms[match_obj.id] = room
    return {"match_id": match_obj.id, "match_code": code, "heist_id": heist_id}


@app.post("/api/matches/{match_id}/heist/join")
async def heist_join(
    match_id: int,
    req: schemas.HeistJoinRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Assign this player a role in the heist."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _HeistRoom):
        raise HTTPException(status_code=404, detail="Heist match not found")
    if not room.assign_role(current_user.id, req.role):
        raise HTTPException(status_code=400, detail="Invalid role")
    return {"role": req.role, "allowed_actions": _HEIST_ROLES[req.role]}


@app.post("/api/matches/{match_id}/heist/start")
async def heist_start(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Start the heist (transition from lobby → active)."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _HeistRoom):
        raise HTTPException(status_code=404, detail="Heist match not found")
    if len(room.player_roles) < 1:
        raise HTTPException(status_code=400, detail="At least 1 player must have a role")
    room.status = "active"
    return {"status": "active", "heist_id": room.heist_id}


@app.post("/api/matches/{match_id}/heist/action")
async def heist_action(
    match_id: int,
    req: schemas.HeistActionRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    """Submit a heist action. Role is validated server-side."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _HeistRoom):
        raise HTTPException(status_code=404, detail="Heist match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Heist not active")

    result = room.process_heist_action(current_user.id, req.action)
    if "error" in result:
        raise HTTPException(status_code=403, detail=result["error"])

    # Broadcast via Redis
    import json as _j
    redis_client = __import__("redis.asyncio", fromlist=["from_url"]).from_url(REDIS_URL)
    try:
        await redis_client.publish(room.redis_channel, _j.dumps({"type": "HEIST_STATE", **result}))
    finally:
        await redis_client.aclose()

    return result


# ─── INFAMY LEADERBOARD (21.2 + 21.3) ────────────────────────────────────────

def _award_infamy(user_id: int, amount: int, db: Session):
    """Award infamy to a user's campaign. Auto-post bounty if infamy > 2000."""
    campaign = db.query(models.Campaign).filter_by(user_id=user_id).first()
    if not campaign:
        return
    campaign.infamy = (campaign.infamy or 0) + amount

    # Also update SeasonRank
    active_season = db.query(models.Season).filter_by(is_active=True).first()
    if active_season:
        sr = db.query(models.SeasonRank).filter_by(user_id=user_id, season_id=active_season.id).first()
        if not sr:
            sr = models.SeasonRank(user_id=user_id, season_id=active_season.id)
            db.add(sr)
        sr.infamy_earned_this_season = (sr.infamy_earned_this_season or 0) + amount

    # Auto-post bounty if infamy > 2000
    if campaign.infamy > 2000:
        existing = db.query(models.BountyTarget).filter_by(user_id=user_id).first()
        if not existing:
            bounty = models.BountyTarget(user_id=user_id, bounty_value=campaign.infamy // 20)
            db.add(bounty)

    db.commit()


@app.get("/api/leaderboard/infamy")
async def infamy_leaderboard(
    limit: int = 100,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Top players by campaign infamy with title, bounty info."""
    campaigns = (
        db.query(models.Campaign)
        .order_by(models.Campaign.infamy.desc())
        .limit(limit)
        .all()
    )
    bounties = {b.user_id: b for b in db.query(models.BountyTarget).all()}
    result = []
    for i, c in enumerate(campaigns):
        bounty = bounties.get(c.user_id)
        result.append({
            "rank": i + 1,
            "user_id": c.user_id,
            "username": c.user.username if c.user else f"user_{c.user_id}",
            "faction": c.faction,
            "infamy": c.infamy,
            "title": models.get_infamy_title(c.infamy or 0),
            "is_bounty": bounty is not None and bounty.claimed_by_user_id is None,
            "bounty_value": bounty.bounty_value if bounty else 0,
            "is_me": c.user_id == current_user.id,
        })
    return result


# ─── COSMETICS (22.1 seed + 22.2 endpoints) ───────────────────────────────────

@app.on_event("startup")
async def seed_cosmetics():
    """Seed TerminalTheme rows and create active season if none exists."""
    db = database.SessionLocal()
    try:
        for td in models.THEME_DEFINITIONS:
            if not db.query(models.TerminalTheme).filter_by(key=td["key"]).first():
                db.add(models.TerminalTheme(
                    key=td["key"], name=td["name"],
                    unlock_cost=td["unlock_cost"], preview_colors=td["colors"],
                ))
        # Seed active season if none
        if not db.query(models.Season).filter_by(is_active=True).first():
            from datetime import timedelta
            now = __import__("datetime").datetime.utcnow()
            db.add(models.Season(
                name="Season 1: Ghost Protocol",
                start_date=now,
                end_date=now + timedelta(days=90),
                is_active=True,
            ))
        db.commit()
    finally:
        db.close()


@app.get("/api/cosmetics")
async def get_cosmetics(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Return user's cosmetics state and all available items."""
    pc = db.query(models.PlayerCosmetics).filter_by(user_id=current_user.id).first()
    if not pc:
        pc = models.PlayerCosmetics(
            user_id=current_user.id,
            unlocked_themes=["cyberpunk_blue"],
            unlocked_audio_packs=["default"],
        )
        db.add(pc)
        db.commit()
        db.refresh(pc)

    campaign = db.query(models.Campaign).filter_by(user_id=current_user.id).first()
    my_infamy = campaign.infamy if campaign else 0

    all_themes = []
    for td in models.THEME_DEFINITIONS:
        all_themes.append({
            **td,
            "owned": td["key"] in (pc.unlocked_themes or []),
            "active": pc.active_theme == td["key"],
            "can_afford": my_infamy >= td["unlock_cost"],
        })

    all_audio = []
    for ad in models.AUDIO_PACK_DEFINITIONS:
        all_audio.append({
            **ad,
            "owned": ad["key"] in (pc.unlocked_audio_packs or []),
            "active": pc.active_audio_pack == ad["key"],
            "can_afford": my_infamy >= ad["unlock_cost"],
        })

    return {
        "active_theme": pc.active_theme,
        "active_audio_pack": pc.active_audio_pack,
        "unlocked_themes": pc.unlocked_themes,
        "unlocked_audio_packs": pc.unlocked_audio_packs,
        "themes": all_themes,
        "audio_packs": all_audio,
    }


@app.post("/api/cosmetics/unlock")
async def unlock_cosmetic(
    item_type: str,
    key: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Unlock a theme or audio pack by spending infamy."""
    campaign = db.query(models.Campaign).filter_by(user_id=current_user.id).first()
    if not campaign:
        raise HTTPException(status_code=400, detail="No campaign found — create one first")

    pc = db.query(models.PlayerCosmetics).filter_by(user_id=current_user.id).first()
    if not pc:
        pc = models.PlayerCosmetics(user_id=current_user.id, unlocked_themes=["cyberpunk_blue"], unlocked_audio_packs=["default"])
        db.add(pc)

    if item_type == "theme":
        td = next((t for t in models.THEME_DEFINITIONS if t["key"] == key), None)
        if not td:
            raise HTTPException(status_code=404, detail="Theme not found")
        if key in (pc.unlocked_themes or []):
            raise HTTPException(status_code=400, detail="Already owned")
        if (campaign.infamy or 0) < td["unlock_cost"]:
            raise HTTPException(status_code=400, detail="Insufficient infamy")
        campaign.infamy -= td["unlock_cost"]
        pc.unlocked_themes = list(pc.unlocked_themes or []) + [key]
    elif item_type == "audio":
        ad = next((a for a in models.AUDIO_PACK_DEFINITIONS if a["key"] == key), None)
        if not ad:
            raise HTTPException(status_code=404, detail="Audio pack not found")
        if key in (pc.unlocked_audio_packs or []):
            raise HTTPException(status_code=400, detail="Already owned")
        if (campaign.infamy or 0) < ad["unlock_cost"]:
            raise HTTPException(status_code=400, detail="Insufficient infamy")
        campaign.infamy -= ad["unlock_cost"]
        pc.unlocked_audio_packs = list(pc.unlocked_audio_packs or []) + [key]
    else:
        raise HTTPException(status_code=400, detail="item_type must be 'theme' or 'audio'")

    db.commit()
    return {"unlocked": key, "remaining_infamy": campaign.infamy}


@app.post("/api/cosmetics/equip")
async def equip_cosmetic(
    item_type: str,
    key: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Equip an owned theme or audio pack."""
    pc = db.query(models.PlayerCosmetics).filter_by(user_id=current_user.id).first()
    if not pc:
        raise HTTPException(status_code=404, detail="No cosmetics profile found")

    if item_type == "theme":
        if key not in (pc.unlocked_themes or []):
            raise HTTPException(status_code=403, detail="Theme not owned")
        pc.active_theme = key
    elif item_type == "audio":
        if key not in (pc.unlocked_audio_packs or []):
            raise HTTPException(status_code=403, detail="Audio pack not owned")
        pc.active_audio_pack = key
    else:
        raise HTTPException(status_code=400, detail="item_type must be 'theme' or 'audio'")

    db.commit()

    # Return CSS variable map for theme
    td = next((t for t in models.THEME_DEFINITIONS if t["key"] == pc.active_theme), None)
    return {"active_theme": pc.active_theme, "css_vars": td["colors"] if td else {}}


# ─── SEASONS (23.2) ───────────────────────────────────────────────────────────

@app.get("/api/seasons/current")
async def current_season(db: Session = Depends(database.get_db)):
    """Return the active season details."""
    season = db.query(models.Season).filter_by(is_active=True).first()
    if not season:
        raise HTTPException(status_code=404, detail="No active season")
    return {
        "id": season.id,
        "name": season.name,
        "start_date": season.start_date.isoformat() if season.start_date else None,
        "end_date": season.end_date.isoformat() if season.end_date else None,
    }


@app.get("/api/seasons/current/rankings")
async def season_rankings(
    limit: int = 100,
    db: Session = Depends(database.get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    """Top 100 season rankings by infamy earned this season."""
    season = db.query(models.Season).filter_by(is_active=True).first()
    if not season:
        raise HTTPException(status_code=404, detail="No active season")

    ranks = (
        db.query(models.SeasonRank)
        .filter_by(season_id=season.id)
        .order_by(models.SeasonRank.infamy_earned_this_season.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "rank": i + 1,
            "user_id": sr.user_id,
            "username": sr.user.username if sr.user else f"user_{sr.user_id}",
            "infamy_earned": sr.infamy_earned_this_season,
            "rank_tier": sr.rank_tier,
            "is_me": sr.user_id == current_user.id,
        }
        for i, sr in enumerate(ranks)
    ]
