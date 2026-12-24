from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import func
from sqlalchemy.orm import Session
from typing import List, Optional
import asyncio
import json
import redis.asyncio as aioredis
import os

from . import models, schemas, auth, database, engine, midnight_protocol
from .match_manager import match_manager
from .match_manager import (
    SiegeRoom as _SiegeRoom,
    DarknetRaceRoom as _DarknetRaceRoom,
    GhostMachineRoom as _GhostMachineRoom,
    HeistRoom as _HeistRoom,
    EndlessHordeRoom as _EndlessHordeRoom,
    MidnightNetrunRoom as _MidnightNetrunRoom,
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
    import secrets; username = f"guest_{secrets.token_hex(4)}"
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
            email=f"{username}@cybertwin.local",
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

async def _publish_match_event(match_id: int, payload: dict):
    """Publish a real-time lifecycle event to every player subscribed to this match."""
    r = aioredis.from_url(REDIS_URL)
    try:
        await r.publish(f"match:{match_id}:telemetry", json.dumps(payload))
    except Exception as e:
        print(f"[Match {match_id}] Failed to publish event {payload.get('type')}: {e}", flush=True)
    finally:
        await r.aclose()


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
    if room.status == "finished":
        raise HTTPException(status_code=400, detail="Match already finished")

    existing = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=room.match_id, user_id=current_user.id)
        .first()
    )
    if existing:
        existing.team = req.team
        db.commit()
    else:
        if room.status != "lobby":
            raise HTTPException(status_code=400, detail="Match already started")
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

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.human_teams.add(req.team)
    room.ensure_operator(current_user.id, prof, team=req.team)

    await _publish_match_event(
        room.match_id,
        {
            "type": "PLAYER_JOINED",
            "match_id": room.match_id,
            "player_count": len(all_players),
            "team_counts": team_counts,
        },
    )

    return schemas.MatchInfo(
        match_id=room.match_id,
        match_code=room.match_code,
        status=room.status,
        scenario_tier=room.scenario_tier,
        player_count=len(all_players),
        team_counts=team_counts,
    )


@app.get("/api/matches/{match_id}/state")
async def get_match_state(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    match_row = db.query(models.Match).filter_by(id=match_id).first()
    if not match_row:
        raise HTTPException(status_code=404, detail="Match not found")
    room = match_manager.get_room(match_id)
    mp = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=match_id, user_id=current_user.id)
        .first()
    )
    my_op = None
    if room:
        prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
        if mp and mp.team:
            room.human_teams.add(mp.team)
        my_op = room.ensure_operator(current_user.id, prof, team=(mp.team if mp else "red"))
    return {
        "match_id": match_id,
        "match_code": room.match_code if room else match_row.match_code,
        "status": room.status if room else match_row.status,
        "scenario_tier": room.scenario_tier if room else match_row.scenario_tier,
        "my_team": mp.team if mp else None,
        "level": room.get_level_for_team(mp.team if mp else "red") if room else None,
        "progression": room.team_progression if room else None,
        "bots_enabled": room.bots_enabled if room else True,
        "operators": list(room.operator_states.values()) if room else [],
        "my_operator": my_op,
    }


@app.post("/api/matches/{match_id}/reroll-level")
async def reroll_match_level(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status != "lobby":
        raise HTTPException(status_code=400, detail="Can only reroll level while in lobby")
    await room.reroll_level()
    mp = db.query(models.MatchPlayer).filter_by(match_id=match_id, user_id=current_user.id).first()
    return {"match_id": match_id, "level": room.get_level_for_team(mp.team if mp else "red")}


@app.post("/api/matches/{match_id}/upgrade")
async def upgrade_team_bonus(
    match_id: int,
    req: schemas.TeamUpgradeRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status == "finished":
        raise HTTPException(status_code=400, detail="Match already finished")
    mp = (
        db.query(models.MatchPlayer)
        .filter_by(match_id=match_id, user_id=current_user.id)
        .first()
    )
    if not mp:
        raise HTTPException(status_code=403, detail="Not a member of this match")

    prog = room.choose_upgrade(mp.team, req.bonus_type, req.focus)
    await _publish_match_event(
        match_id,
        {
            "type": "PROGRESSION_UPDATE",
            "match_id": match_id,
            "team": mp.team,
            "bonus_type": req.bonus_type,
            "progression": prog,
        },
    )
    return {"team": mp.team, "progression": prog}


@app.post("/api/matches/{match_id}/start")
async def start_match(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status == "active":
        await _publish_match_event(
            match_id,
            {
                "type": "MATCH_STARTED",
                "match_id": match_id,
                "scenario_tier": room.scenario_tier,
                "level": room.level_data,
                "progression": room.team_progression,
            },
        )
        return {"message": "Match already active", "match_id": match_id}
    if room.status != "lobby":
        raise HTTPException(status_code=400, detail="Match already finished")

    db.query(models.Match).filter_by(id=match_id).update({"status": "active"})
    db.commit()

    await room.start_tick_loop()
    await _publish_match_event(
        match_id,
        {
            "type": "MATCH_STARTED",
            "match_id": match_id,
            "scenario_tier": room.scenario_tier,
            "level": room.level_data,
            "progression": room.team_progression,
        },
    )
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
    team = mp.team if mp else None
    if not team and isinstance(room, _SiegeRoom):
        role = room.player_roles.get(current_user.id, "attacker")
        team = "blue" if role == "defender" else "red"
    elif not team and isinstance(room, _EndlessHordeRoom):
        team = "blue"
    if not team:
        raise HTTPException(status_code=403, detail="Not a member of this match")

    await room.add_prompt(team, req.prompt_text)

    db.add(models.PlayerPrompt(
        match_id=match_id,
        user_id=current_user.id,
        team=team,
        prompt_text=req.prompt_text,
    ))
    db.commit()

    return {"status": "queued", "team": team}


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


def _resolve_ws_viewer_role(match_id: int, token: Optional[str], explicit_role: Optional[str]) -> str:
    room = match_manager.get_room(match_id)
    if room and getattr(room, "match_type", "") == "midnight_netrun":
        return "attacker"
    if explicit_role in ("attacker", "defender", "full"):
        return explicit_role
    if token:
        try:
            payload = auth.jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
            username = payload.get("sub")
            if username:
                db = database.SessionLocal()
                try:
                    user = db.query(models.User).filter_by(username=username).first()
                    if user:
                        mp = db.query(models.MatchPlayer).filter_by(match_id=match_id, user_id=user.id).first()
                        if mp and mp.team:
                            return "defender" if mp.team in ("blue", "purple") else "attacker"
                finally:
                    db.close()
        except Exception:
            pass
    return "attacker"


@app.websocket("/ws/match/{match_id}")
async def websocket_match(websocket: WebSocket, match_id: int):
    """Per-match WebSocket — subscribes to match-scoped Redis channel and enforces per-role Fog-of-War."""
    from .fog_of_war import project_level_for_role
    await websocket.accept()
    token = websocket.query_params.get("token")
    explicit_role = websocket.query_params.get("role")
    r = await aioredis.from_url(REDIS_URL)
    pubsub = r.pubsub()
    channel = f"match:{match_id}:telemetry"
    await pubsub.subscribe(channel)

    try:
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True)
            if message:
                raw = message["data"]
                text = raw if isinstance(raw, str) else raw.decode("utf-8")
                try:
                    data = json.loads(text)
                    room = match_manager.get_room(match_id)
                    if room and isinstance(data, dict) and ("level" in data or "netrun_state" in data):
                        viewer_role = _resolve_ws_viewer_role(match_id, token, explicit_role)
                        if data.get("level") is not None:
                            # Always project from authoritative room.level_data so hidden nodes never leak!
                            data["level"] = project_level_for_role(
                                room.level_data or data["level"],
                                viewer_role=viewer_role,
                                match_status=room.status,
                            )
                        if isinstance(data.get("netrun_state"), dict) and data["netrun_state"].get("level") is not None:
                            proj_lvl = project_level_for_role(
                                room.level_data or data["netrun_state"]["level"],
                                viewer_role="attacker",
                                match_status=room.status,
                            )
                            data["netrun_state"]["level"] = proj_lvl
                            vis_ids = {n["id"] for n in (proj_lvl.get("nodes") or [])}
                            kn = data["netrun_state"].get("kraken_node_id")
                            if kn and room.status != "finished" and kn not in vis_ids:
                                data["netrun_state"]["kraken_node_id"] = None
                        text = json.dumps(data)
                except Exception:
                    pass
                await websocket.send_text(text)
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
        "match_code": room.match_code,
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
    db: Session = Depends(database.get_db),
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

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.register_ghost_player(current_user.id, callsign=prof.callsign)

    intel = room.submit_scan(attacker_id=current_user.id, target_id=req.target_player_id)
    if "error" in intel:
        raise HTTPException(status_code=404, detail=intel["error"])
    await _publish_match_event(match_id, {"type": "GHOST_SCAN_ALERT", "target_id": req.target_player_id})
    bot_move = room.bot_counter_turn(current_user.id)
    if bot_move:
        intel["bot_counter"] = bot_move
        await _publish_match_event(match_id, {"type": "GHOST_SCAN_ALERT", "from": "KRAKEN_GHOST_AI", **bot_move})
    return intel


@app.post("/api/matches/{match_id}/ghost/attack")
async def ghost_attack(
    match_id: int,
    req: schemas.GhostAttackRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Direct attack — only available after target is fully revealed via scans."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _GhostMachineRoom):
        raise HTTPException(status_code=404, detail="Ghost machine match not found")
    if room.status != "active":
        raise HTTPException(status_code=400, detail="Match not active")

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.register_ghost_player(current_user.id, callsign=prof.callsign)
    result = room.direct_attack(
        attacker_id=current_user.id,
        target_id=req.target_player_id,
        damage=req.damage,
    )
    if "error" in result:
        raise HTTPException(status_code=403, detail=result["error"])
    if result.get("target_eliminated"):
        room.status = "finished"
        midnight_protocol.add_credits_and_rep(db, current_user.id, credits_delta=250, infamy_delta=20, grey=10)
    else:
        bot_move = room.bot_counter_turn(current_user.id)
        if bot_move:
            result["bot_counter"] = bot_move
            await _publish_match_event(match_id, {"type": "GHOST_SCAN_ALERT", "from": "KRAKEN_GHOST_AI", **bot_move})
    return result


@app.get("/api/matches/{match_id}/ghost/status")
async def ghost_status(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    """Return caller's own ghost_address and hp, plus opponents and scan intel."""
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _GhostMachineRoom):
        raise HTTPException(status_code=404, detail="Ghost machine match not found")

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.register_ghost_player(current_user.id, callsign=prof.callsign)
    my_id = current_user.id
    scans_by_target = room.scan_counts.get(my_id, {})
    revealed_targets = room.revealed.get(my_id, {})
    opponents = room.get_opponents(my_id)
    winner = None
    if room.player_hp.get(my_id, 100) <= 0:
        winner = "opponent"
    elif opponents and all(o["eliminated"] for o in opponents):
        winner = "me"

    return {
        "match_id": match_id,
        "match_code": room.match_code,
        "vs_bot": room.vs_bot,
        "my_ghost_address": room.ghost_addresses.get(my_id, "UNREGISTERED"),
        "my_hp": room.player_hp.get(my_id, 100),
        "opponents": opponents,
        "winner": winner,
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


# ─── MIDNIGHT PROTOCOL CYBERDECK & BLACK MARKET ───────────────────────────────

@app.get("/api/cyberdeck")
async def get_cyberdeck(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    campaign = db.query(models.Campaign).filter_by(user_id=current_user.id).first()
    return midnight_protocol.serialize_cyberdeck(prof, user_infamy=(campaign.infamy if campaign else 0))


@app.post("/api/cyberdeck/buy")
async def buy_cyberdeck_item(
    req: schemas.DeckBuyRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    if req.item_type == "deck":
        deck = midnight_protocol.DECK_BY_KEY.get(req.key)
        if not deck:
            raise HTTPException(status_code=404, detail="Cyberdeck not found")
        unlocked = list(prof.unlocked_decks or ["mk1_homebrew"])
        if req.key in unlocked:
            raise HTTPException(status_code=400, detail="Deck already owned")
        eff_cost, _ = midnight_protocol._deck_effective_cost(deck, prof)
        if (prof.credits or 0) < eff_cost:
            raise HTTPException(status_code=400, detail=f"Need {eff_cost} Credits")
        prof.credits -= eff_cost
        prof.unlocked_decks = unlocked + [req.key]
        prof.equipped_deck = req.key
    else:
        prog = midnight_protocol.PROGRAM_BY_KEY.get(req.key)
        if not prog:
            raise HTTPException(status_code=404, detail="Program not found")
        unlocked = dict(prof.unlocked_programs or midnight_protocol.STARTER_PROGRAMS)
        curr_lvl = int(unlocked.get(req.key, 0))
        if curr_lvl >= 3:
            raise HTTPException(status_code=400, detail="Program already max level (v3)")
        cost = int(prog["upgrade_costs"][curr_lvl])
        if (prof.credits or 0) < cost:
            raise HTTPException(status_code=400, detail=f"Need {cost} Credits")
        prof.credits -= cost
        unlocked[req.key] = curr_lvl + 1
        prof.unlocked_programs = unlocked
        # Auto-equip into open slot if < 5 equipped
        eq = list(prof.equipped_programs or [])
        if req.key not in eq and len(eq) < midnight_protocol.MAX_EQUIPPED_SLOTS:
            prof.equipped_programs = eq + [req.key]

    campaign = db.query(models.Campaign).filter_by(user_id=current_user.id).first()
    if campaign:
        campaign.currency = prof.credits
    db.commit()
    db.refresh(prof)
    return midnight_protocol.serialize_cyberdeck(prof, user_infamy=(campaign.infamy if campaign else 0))


@app.post("/api/cyberdeck/equip")
async def equip_cyberdeck_loadout(
    req: schemas.DeckEquipRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    if req.equipped_deck is not None:
        if req.equipped_deck not in (prof.unlocked_decks or ["mk1_homebrew"]):
            raise HTTPException(status_code=403, detail="Deck not owned")
        prof.equipped_deck = req.equipped_deck
    if req.equipped_programs is not None:
        owned = set((prof.unlocked_programs or {}).keys())
        cleaned = []
        for k in req.equipped_programs:
            if k in owned and k not in cleaned:
                cleaned.append(k)
        if not cleaned:
            raise HTTPException(status_code=400, detail="Must equip at least 1 program")
        prof.equipped_programs = cleaned[:midnight_protocol.MAX_EQUIPPED_SLOTS]
    db.commit()
    db.refresh(prof)
    campaign = db.query(models.Campaign).filter_by(user_id=current_user.id).first()
    return midnight_protocol.serialize_cyberdeck(prof, user_infamy=(campaign.infamy if campaign else 0))


@app.post("/api/cyberdeck/callsign")
async def update_callsign(
    req: schemas.CallsignUpdateRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    prof.callsign = req.callsign.strip().upper()[:20]
    db.commit()
    db.refresh(prof)
    return {"callsign": prof.callsign}


# ─── ENCRYPTED FIXER INBOX & MORAL ALIGNMENT CONTRACTS ────────────────────────

@app.get("/api/inbox")
async def get_inbox(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    read_set = set(prof.read_emails or [])
    done_set = set(prof.completed_contracts or [])
    resolved_choices = {x.split(":")[0]: x.split(":")[1] for x in done_set if ":" in x}
    emails = []
    for m in midnight_protocol.FIXER_INBOX:
        emails.append({
            **m,
            "read": m["id"] in read_set,
            "completed": m["id"] in done_set or m["id"] in resolved_choices,
            "choice_taken": resolved_choices.get(m["id"]),
        })
    unread = sum(1 for e in emails if not e["read"])
    return {
        "emails": emails,
        "unread_count": unread,
        "alignment": midnight_protocol.alignment_summary(prof),
        "credits": prof.credits or 0,
    }


@app.post("/api/inbox/{email_id}/read")
async def mark_inbox_read(
    email_id: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    if email_id not in midnight_protocol.INBOX_BY_ID:
        raise HTTPException(status_code=404, detail="Email not found")
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    reads = list(prof.read_emails or [])
    if email_id not in reads:
        prof.read_emails = reads + [email_id]
        db.commit()
    return {"email_id": email_id, "read": True}


@app.post("/api/inbox/{email_id}/resolve")
async def resolve_inbox_choice(
    email_id: str,
    req: schemas.InboxChoiceRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    mail = midnight_protocol.INBOX_BY_ID.get(email_id)
    if not mail:
        raise HTTPException(status_code=404, detail="Email not found")
    choice = next((c for c in mail["choices"] if c["key"] == req.choice_key), None)
    if not choice:
        raise HTTPException(status_code=400, detail="Invalid choice key")

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    done = list(prof.completed_contracts or [])
    if any(x.startswith(f"{email_id}:") for x in done):
        raise HTTPException(status_code=400, detail="Contract dilemma already resolved")

    align = choice["alignment"]
    rep = int(choice["rep_delta"])
    bonus = int(choice["bonus_credits"])
    prof = midnight_protocol.add_credits_and_rep(
        db,
        current_user.id,
        credits_delta=bonus,
        infamy_delta=15,
        white=rep if align == "white" else 0,
        grey=rep if align == "grey" else 4,
        black=rep if align == "black" else 0,
    )
    prof.completed_contracts = list(prof.completed_contracts or []) + [f"{email_id}:{choice['key']}"]
    if email_id not in (prof.read_emails or []):
        prof.read_emails = list(prof.read_emails or []) + [email_id]
    db.commit()
    db.refresh(prof)
    return {
        "email_id": email_id,
        "choice": choice,
        "credits": prof.credits,
        "alignment": midnight_protocol.alignment_summary(prof),
    }


@app.post("/api/inbox/{email_id}/launch")
async def launch_inbox_contract(
    email_id: str,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    mail = midnight_protocol.INBOX_BY_ID.get(email_id)
    if not mail:
        raise HTTPException(status_code=404, detail="Email not found")
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    if email_id not in (prof.read_emails or []):
        prof.read_emails = list(prof.read_emails or []) + [email_id]
        db.commit()
    return await _create_netrun_internal(db, current_user, tier=mail["tier"], contract_id=email_id)


# ─── MIDNIGHT NETRUN (1-4P CO-OP / SOLO) & REAL-TIME CYBERDECK COMMANDS ──────

async def _create_netrun_internal(db: Session, user: models.User, tier: int, contract_id: Optional[str] = None):
    code = match_manager._generate_code()
    match_obj = models.Match(
        scenario_type="midnight_netrun",
        match_type="midnight_netrun",
        status="active",
        match_code=code,
        max_players=4,
        scenario_tier=tier,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _MidnightNetrunRoom(match_obj.id, code, scenario_tier=tier, contract_id=contract_id)
    await room.initialize_netrun()
    prof = midnight_protocol.get_or_create_cyberdeck(db, user)
    room.ensure_operator(user.id, prof, team="red")
    match_manager._rooms[match_obj.id] = room
    return room.get_netrun_state(caller_user_id=user.id)


@app.post("/api/netrun/create")
async def create_netrun(
    req: schemas.CreateModeRoomRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    return await _create_netrun_internal(db, current_user, tier=req.scenario_tier, contract_id=req.contract_id)


@app.get("/api/matches/{match_id}/netrun/state")
async def get_netrun_state(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _MidnightNetrunRoom):
        raise HTTPException(status_code=404, detail="Midnight Netrun room not found")
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.ensure_operator(current_user.id, prof, team="red")
    return room.get_netrun_state(caller_user_id=current_user.id)


@app.post("/api/matches/{match_id}/deck/command")
async def execute_deck_command(
    match_id: int,
    req: schemas.DeckCommandRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    if room.status == "finished":
        raise HTTPException(status_code=400, detail="Match already finished")

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    if isinstance(room, _MidnightNetrunRoom):
        res = room.execute_netrun_command(current_user.id, prof, req.command, req.target_node_id, db)
        await _publish_match_event(
            match_id,
            {
                "type": "DECK_EVENT",
                "mode": "midnight_netrun",
                "match_id": match_id,
                "user_id": current_user.id,
                "callsign": prof.callsign,
                **res,
            },
        )
        return res

    # Standard War Room real-time Cyberdeck command
    mp = db.query(models.MatchPlayer).filter_by(match_id=match_id, user_id=current_user.id).first()
    team = mp.team if mp else "red"
    res = room.execute_deck_command(current_user.id, prof, team, req.command, req.target_node_id, db)
    broadcast_payload = {
        "type": "DECK_EVENT",
        "mode": "standard_64",
        "match_id": match_id,
        "user_id": current_user.id,
        "callsign": prof.callsign,
        **res,
        "level": room.level_data,  # websocket_match projects per-client viewer_role!
    }
    await _publish_match_event(match_id, broadcast_payload)
    return res


@app.post("/api/matches/{match_id}/bots")
async def toggle_match_bots(
    match_id: int,
    req: schemas.ToggleBotsRequest,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room:
        raise HTTPException(status_code=404, detail="Match not found")
    room.bots_enabled = req.enabled
    await _publish_match_event(match_id, {"type": "BOTS_TOGGLED", "bots_enabled": room.bots_enabled})
    return {"match_id": match_id, "bots_enabled": room.bots_enabled}


# ─── MULTI-MODE ROOM CREATORS (SIEGE, RACE, HORDE, GHOST, HEIST) ──────────────

@app.post("/api/siege/create")
async def create_siege(
    req: schemas.CreateModeRoomRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    code = match_manager._generate_code()
    match_obj = models.Match(
        scenario_type="siege_1v1",
        match_type="siege_1v1",
        status="lobby",
        match_code=code,
        max_players=4,
        scenario_tier=req.scenario_tier,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _SiegeRoom(match_obj.id, code, scenario_tier=req.scenario_tier, vs_bot=req.vs_bot)
    role = req.role if req.role in ("defender", "attacker") else "defender"
    room.player_roles[current_user.id] = role
    await room.start_build_phase()
    match_manager._rooms[match_obj.id] = room
    return {
        "match_id": match_obj.id,
        "match_code": code,
        "role": role,
        "build_phase": room.build_phase,
        "vs_bot": room.vs_bot,
    }


@app.get("/api/matches/{match_id}/siege/state")
async def get_siege_state(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _SiegeRoom):
        raise HTTPException(status_code=404, detail="Siege match not found")
    if current_user.id not in room.player_roles:
        # Assign opposite role to joiners automatically
        existing = list(room.player_roles.values())
        room.player_roles[current_user.id] = "attacker" if "defender" in existing else "defender"
    return {
        "match_id": match_id,
        "match_code": room.match_code,
        "status": room.status,
        "build_phase": room.build_phase,
        "my_role": room.player_roles[current_user.id],
        "trace_timer_secs": max(0, room.trace_timer_secs),
        "vault_breach_pct": round(room.vault_breach_pct, 1),
        "topology": room.topology_patches,
        "ice_events": room.ice_events[-10:],
        "vs_bot": room.vs_bot,
    }


@app.post("/api/matches/{match_id}/build/ready")
async def siege_build_ready(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _SiegeRoom):
        raise HTTPException(status_code=404, detail="Siege match not found")
    await room.end_build_phase_now()
    return {"status": room.status, "build_phase": room.build_phase, "topology": room.topology_patches}


@app.post("/api/race/create")
async def create_race(
    req: schemas.CreateModeRoomRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    code = match_manager._generate_code()
    match_obj = models.Match(
        scenario_type="darknet_race",
        match_type="darknet_race",
        status="active",
        match_code=code,
        max_players=8,
        scenario_tier=req.scenario_tier,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _DarknetRaceRoom(match_obj.id, code, scenario_tier=req.scenario_tier, vs_bots=(3 if req.vs_bot else 0))
    room.register_player(current_user.id)
    await room.start_tick_loop()
    match_manager._rooms[match_obj.id] = room
    return {"match_id": match_obj.id, "match_code": code, "nodes_count": len(room.nodes)}


@app.post("/api/horde/create")
async def create_horde(
    req: schemas.CreateModeRoomRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    code = match_manager._generate_code()
    match_obj = models.Match(
        scenario_type="endless_horde",
        match_type="endless_horde",
        status="active",
        match_code=code,
        max_players=4,
        scenario_tier=req.scenario_tier,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _EndlessHordeRoom(match_obj.id, code, scenario_tier=req.scenario_tier)
    await room.start_tick_loop()
    match_manager._rooms[match_obj.id] = room
    return room.snapshot()


@app.get("/api/matches/{match_id}/horde/state")
async def get_horde_state(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _EndlessHordeRoom):
        raise HTTPException(status_code=404, detail="Horde match not found")
    return room.snapshot()


@app.post("/api/matches/{match_id}/horde/defend")
async def horde_defend_now(
    match_id: int,
    req: schemas.PlayerPromptRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _EndlessHordeRoom):
        raise HTTPException(status_code=404, detail="Horde match not found")
    state = room.defend_now(req.prompt_text)
    if state.get("killed"):
        midnight_protocol.add_credits_and_rep(db, current_user.id, credits_delta=len(state["killed"]) * 12, white=2)
    await _publish_match_event(match_id, state)
    return state


@app.post("/api/ghost/create")
async def create_ghost_duel(
    req: schemas.CreateModeRoomRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    code = match_manager._generate_code()
    match_obj = models.Match(
        scenario_type="ghost_machine",
        match_type="ghost_machine",
        status="active",
        match_code=code,
        max_players=2,
        scenario_tier=req.scenario_tier,
    )
    db.add(match_obj)
    db.commit()
    db.refresh(match_obj)

    room = _GhostMachineRoom(match_obj.id, code, scenario_tier=req.scenario_tier, vs_bot=req.vs_bot)
    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    room.register_ghost_player(current_user.id, callsign=prof.callsign)
    room.status = "active"
    match_manager._rooms[match_obj.id] = room
    return {
        "match_id": match_obj.id,
        "match_code": code,
        "vs_bot": room.vs_bot,
        "opponents": room.get_opponents(current_user.id),
    }


@app.get("/api/matches/{match_id}/heist/state")
async def get_heist_state(
    match_id: int,
    current_user: models.User = Depends(auth.get_current_user),
):
    room = match_manager.get_room(match_id)
    if not room or not isinstance(room, _HeistRoom):
        raise HTTPException(status_code=404, detail="Heist match not found")
    return {
        "match_id": match_id,
        "match_code": room.match_code,
        "heist_id": room.heist_id,
        "status": room.status,
        "my_role": room.player_roles.get(current_user.id),
        "alert_level": round(room.alert_level, 1),
        "current_stage": room.current_stage,
        "stage_objectives_done": list(room.stage_objectives_done.get(room.current_stage, set())),
    }


# ─── UNIVERSAL LOBBY ROOM BROWSER & CODE JOINER ──────────────────────────────

@app.get("/api/rooms/open")
async def list_open_rooms(current_user: models.User = Depends(auth.get_current_user)):
    return {"rooms": match_manager.list_open_rooms()}


@app.post("/api/rooms/join-code")
async def join_any_room_by_code(
    req: schemas.UniversalJoinRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(database.get_db),
):
    room = match_manager.get_room_by_code(req.match_code.upper())
    if not room:
        raise HTTPException(status_code=404, detail="No active room found with that 6-character code")
    if room.status == "finished":
        raise HTTPException(status_code=400, detail="Match has already finished")

    prof = midnight_protocol.get_or_create_cyberdeck(db, current_user)
    mtype = getattr(room, "match_type", "standard_64")

    if isinstance(room, _MidnightNetrunRoom):
        room.ensure_operator(current_user.id, prof, team="red")
        await _publish_match_event(
            room.match_id,
            {"type": "PLAYER_JOINED", "match_id": room.match_id, "operators": list(room.operator_states.values())},
        )
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/netrun/{room.match_id}"}

    if isinstance(room, _SiegeRoom):
        if current_user.id not in room.player_roles:
            existing = list(room.player_roles.values())
            room.player_roles[current_user.id] = "attacker" if "defender" in existing else "defender"
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/siege/{room.match_id}"}

    if isinstance(room, _DarknetRaceRoom):
        room.register_player(current_user.id)
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/race/{room.match_id}"}

    if isinstance(room, _HeistRoom):
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/heist/{room.match_id}?heist={room.heist_id}"}

    if isinstance(room, _EndlessHordeRoom):
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/horde/{room.match_id}"}

    if isinstance(room, _GhostMachineRoom):
        room.register_ghost_player(current_user.id, callsign=prof.callsign)
        return {"match_id": room.match_id, "match_code": room.match_code, "mode": mtype, "route": f"/ghost/{room.match_id}"}

    # Standard 64-player War Room
    team = req.team or "red"
    existing = db.query(models.MatchPlayer).filter_by(match_id=room.match_id, user_id=current_user.id).first()
    if existing:
        existing.team = team
    else:
        db.add(models.MatchPlayer(match_id=room.match_id, user_id=current_user.id, team=team))
    db.commit()
    room.ensure_operator(current_user.id, prof, team=team)
    return {"match_id": room.match_id, "match_code": room.match_code, "mode": "standard_64", "route": f"/match/{room.match_id}"}
