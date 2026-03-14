from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer
import asyncio
import redis.asyncio as redis
import os
import json
from datetime import datetime
from typing import List
from .orchestrator import TickOrchestrator

app = FastAPI(title="CyberTwin Orchestration Engine")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Phase 6: Auth & RBAC ---
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")

def verify_token(token: str = Depends(oauth2_scheme)):
    # Mock JWT validation for Phase 6
    if token != "cybertwin-admin-jwt-token":
        raise HTTPException(status_code=401, detail="Invalid JWT Token")
    return {"role": "Admin"}

# --- Phase 2: WebSocket Manager (Redis Pub/Sub scalable) ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                pass

manager = ConnectionManager()
orchestrator = TickOrchestrator()
redis_client = redis.from_url(os.getenv("REDIS_URL", "redis://localhost:6379/0"))

# --- Phase 3 & 4: Core Engine Tick Loop (Background Task) ---
async def simulation_loop():
    """
    Background task that runs the simulation tick every 4 seconds.
    """
    while True:
        try:
            # Run the real AI-driven tick
            payload = await orchestrator.run_tick()
            # Broadcast to all connected clients
            await manager.broadcast(payload.json())
        except Exception as e:
            print(f"Simulation Loop Error: {e}")
        await asyncio.sleep(4)

@app.on_event("startup")
async def startup_event():
    # Start the simulation loop as a background task
    asyncio.create_task(simulation_loop())

@app.on_event("shutdown")
async def shutdown_event():
    await orchestrator.close()
    await redis_client.close()

@app.post("/simulate/tick")
async def trigger_tick(user: dict = Depends(verify_token)):
    """
    Manually trigger a simulation tick (Requires Admin JWT).
    """
    result = await orchestrator.run_tick()
    return result

@app.websocket("/ws/telemetry")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Keep connection alive
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

@app.get("/health")
async def health_check():
    return {"status": "operational", "engine": "CyberTwin V1.0"}
