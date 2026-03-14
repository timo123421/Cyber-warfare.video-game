from fastapi import FastAPI, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from typing import List
import asyncio
import json
import redis.asyncio as redis
import os

from . import models, schemas, auth, database, engine

app = FastAPI(title="CyberTwin Orchestrator")

# Redis for WebSocket Pub/Sub
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

@app.on_event("startup")
async def startup_event():
    await engine.engine.initialize()
    asyncio.create_task(simulation_loop())

async def simulation_loop():
    while True:
        if engine.engine.is_running:
            await engine.engine.run_tick()
        await asyncio.sleep(15)

@app.post("/api/auth/guest", response_model=schemas.Token)
async def guest_login():
    # Dev Bypass: Generate a temporary JWT for testing
    access_token = auth.create_access_token(data={"sub": "guest_user"})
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
    r = await redis.from_url(REDIS_URL)
    pubsub = r.pubsub()
    await pubsub.subscribe("telemetry")
    
    try:
        while True:
            # Check for messages from Redis
            message = await pubsub.get_message(ignore_subscribe_messages=True)
            if message:
                await websocket.send_text(message['data'].decode('utf-8'))
            await asyncio.sleep(0.1)
    except WebSocketDisconnect:
        await pubsub.unsubscribe("telemetry")
        await r.close()
    except Exception as e:
        print(f"WebSocket Error: {e}")
        await websocket.close()
