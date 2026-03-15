# CyberTwin Apex — Installation & Developer Guide

A 64-player multiplayer cybersecurity simulation platform with single-player campaign, ranked 1v1, co-op heists, and endless horde modes — powered by Google Gemini AI.

---

## 1. Prerequisites

| Tool | Version | Purpose |
|---|---|---|
| **Node.js** | v18+ (v20 recommended) | Angular frontend |
| **npm** | bundled with Node | Package management |
| **Python** | 3.10–3.13 (⚠ avoid 3.14 — bcrypt issues) | FastAPI backend |
| **Docker & Docker Compose** | v24+ | PostgreSQL + Redis |
| **Git** | any | Version control |

> **Python 3.14 note**: `passlib` bcrypt has a known compatibility issue with Python 3.14. Use Python 3.10–3.13 for production. The guest login bypass works on 3.14 for development.

---

## 2. Quick Start

### 2.1 Clone & Install Frontend

```bash
git clone <repo-url>
cd githhub32
npm install
```

### 2.2 Environment Configuration

```bash
cp .env.example .env   # or create .env manually
```

Edit `.env` with your values:

```env
# Required — get from https://aistudio.google.com/apikey
GEMINI_API_KEY=your_gemini_api_key_here

# Optional — OpenAI fallback
OPENAI_API_KEY=sk-...

# Backend (no change needed for local dev)
BACKEND_URL=http://localhost:8000
REDIS_URL=redis://localhost:6379/0
DATABASE_URL=postgresql://cybertwin_admin:cyber_secure_password@localhost:5432/cybertwin_db

# Neo4j (used by legacy graph features)
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=cyber_secure_password

# JWT secret
SECRET_KEY=cyber_twin_ultra_secret_key_999
```

### 2.3 Start Infrastructure (Docker)

```bash
docker compose up postgres redis -d
```

This starts PostgreSQL on port `5432` and Redis on port `6379`.

### 2.4 Backend Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Run the backend:

```bash
set -a && source ../.env && set +a
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The backend will auto-create all DB tables on first startup.

### 2.5 Frontend Dev Server

In a separate terminal from the project root:

```bash
npm run ng -- serve --host 0.0.0.0 --port 4200
```

Open **http://localhost:4200**

> The Angular dev server proxies `/api` and `/ws` to `http://localhost:8000` via `proxy.conf.json`. No CORS configuration needed.

---

## 3. Project Structure

```
githhub32/
├── src/app/                        # Angular frontend (standalone components)
│   ├── app.ts                      # Root component — applies CSS theme vars
│   ├── app.routes.ts               # All routes
│   ├── login.ts                    # Login → calls /api/auth/guest
│   ├── lobby.ts                    # Main lobby (create/join match, campaign)
│   │
│   ├── # ── Multiplayer ──────────────────────────────────
│   ├── match.service.ts            # Match state, WebSocket, scoreboard
│   ├── war-room-multiplayer.ts     # 64-player war room layout
│   ├── scoreboard-widget.ts        # Live team scoreboard
│   ├── team-command-console.ts     # Prompt submission per team
│   │
│   ├── # ── Campaign ─────────────────────────────────────
│   ├── campaign.service.ts         # Campaign state & API calls
│   ├── campaign-hub.ts             # Hub with mission board
│   ├── mission-view.ts             # Shared mission runner view
│   ├── infiltration-hud.ts         # Alert bar, objectives
│   ├── sabotage-hud.ts             # Countdown, damage meters
│   ├── defense-hud.ts              # Wave counter, traceback bar
│   ├── narrative-choice-modal.ts   # Branching story choices
│   │
│   ├── # ── Game Modes ───────────────────────────────────
│   ├── siege-builder.ts            # Server Siege — defender build phase
│   ├── siege-attacker-hud.ts       # Siege attacker view
│   ├── siege-defender-hud.ts       # Siege defender view
│   ├── darknet-race-view.ts        # Darknet Race — botnet infection map
│   ├── ghost-machine-view.ts       # Ghost Machine — ranked 1v1 scan/reveal
│   ├── heist-view.ts               # Syndicate Heist — co-op role-based
│   ├── horde-view.ts               # Endless Horde — wave defense
│   │
│   ├── # ── Meta-Progression ─────────────────────────────
│   ├── cosmetics.service.ts        # Theme/audio pack state + CSS vars
│   ├── cosmetics-shop.ts           # Shop with hover preview
│   ├── infamy-leaderboard.ts       # Top 100 with bounty badges
│   └── season-panel.ts             # Current season + player rank widget
│
├── backend/app/
│   ├── main.py                     # FastAPI app, all endpoints
│   ├── models.py                   # SQLAlchemy ORM models
│   ├── schemas.py                  # Pydantic request/response schemas
│   ├── auth.py                     # JWT auth
│   ├── database.py                 # DB session + create_all
│   ├── engine.py                   # Simulation engine (Gemini AI)
│   ├── agents.py                   # AI agent prompts
│   ├── scoring.py                  # Tick scoring rules
│   ├── match_manager.py            # MatchRoom + all subclasses
│   ├── campaign_engine.py          # Campaign state + AI adaptation
│   ├── mission_runner.py           # Mission state machine
│   ├── mission_data.py             # 17 campaign missions
│   └── missions/
│       ├── heists.json             # Syndicate heist definitions
│       └── hub_config.json         # Hub upgrade levels
│
├── proxy.conf.json                 # Angular dev proxy → backend:8000
├── docker-compose.yml              # PostgreSQL + Redis + Neo4j
└── .env                            # Environment variables (git-ignored)
```

---

## 4. API Reference

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/guest` | Create guest user + JWT (idempotent) |
| `POST` | `/token` | Standard OAuth2 login |

### Multiplayer Matches

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/matches` | Create match → returns `match_code` |
| `POST` | `/api/matches/join` | Join by code + pick team |
| `POST` | `/api/matches/{id}/start` | Start tick loop |
| `POST` | `/api/matches/{id}/prompt` | Submit team prompt |
| `GET`  | `/api/matches/{id}/scoreboard` | Live scores |
| `WS`   | `/ws/match/{id}` | Per-match telemetry stream |

### Campaign

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/campaign` | Create campaign (pick faction) |
| `GET`  | `/api/campaign/{id}` | Load campaign state |
| `POST` | `/api/campaign/{id}/missions/{mid}/start` | Start mission |
| `POST` | `/api/campaign/{id}/missions/{mid}/action` | Submit action |
| `POST` | `/api/campaign/{id}/missions/{mid}/choice` | Narrative choice |
| `POST` | `/api/campaign/{id}/hub/upgrade` | Upgrade hub |

### Game Modes

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/matches/{id}/build/place` | Siege — place topology item |
| `POST` | `/api/matches/{id}/race/infect` | Darknet Race — infect node |
| `POST` | `/api/matches/{id}/race/steal` | Darknet Race — steal node |
| `GET`  | `/api/matches/{id}/race/map` | Darknet Race — full map state |
| `POST` | `/api/matchmaking/ranked` | Ghost Machine — queue for 1v1 |
| `POST` | `/api/matches/{id}/ghost/scan` | Scan opponent (3 → reveal) |
| `POST` | `/api/matches/{id}/ghost/attack` | Direct attack (after reveal) |
| `GET`  | `/api/matches/{id}/ghost/status` | Your HP + scan intel |
| `POST` | `/api/heists/{heist_id}/create` | Create heist lobby |
| `POST` | `/api/matches/{id}/heist/join` | Pick role (scrapper/ghost/overwatch) |
| `POST` | `/api/matches/{id}/heist/action` | Submit heist action |

### Meta-Progression

| Method | Endpoint | Description |
|---|---|---|
| `GET`  | `/api/leaderboard/infamy` | Top 100 by infamy |
| `GET`  | `/api/cosmetics` | Player cosmetics state |
| `POST` | `/api/cosmetics/unlock` | Spend infamy to unlock theme/audio |
| `POST` | `/api/cosmetics/equip` | Equip owned theme/audio |
| `GET`  | `/api/seasons/current` | Active season info |
| `GET`  | `/api/seasons/current/rankings` | Season leaderboard |

### WebSocket Messages

| Channel | Message Type | Payload |
|---|---|---|
| `/ws/telemetry` | telemetry frame | `TelemetryData` (solo) |
| `/ws/match/{id}` | `SCORE_UPDATE` | `{deltas: {red,blue,purple}}` |
| `/ws/match/{id}` | `MATCH_FINISHED` | `{winner, final_scores}` |
| `/ws/match/{id}` | `RACE_STATE` | `{nodes, scores, time_remaining}` |
| `/ws/match/{id}` | `SIEGE_STATE` | `{vault_breach_pct, trace_timer_secs}` |
| `/ws/match/{id}` | `HORDE_STATE` | `{wave, enemies, server_hp, total_score}` |
| `/ws/match/{id}` | `HEIST_STATE` | `{event, alert_level, current_stage}` |

---

## 5. Frontend Routes

| Route | Component | Description |
|---|---|---|
| `/login` | `LoginComponent` | Entry point |
| `/lobby` | `LobbyComponent` | Create/join match, campaign, solo |
| `/match/:id` | `WarRoomMultiplayerComponent` | 64-player war room |
| `/ghost/:id` | `GhostMachineViewComponent` | Ranked 1v1 |
| `/heist/:id?heist=<id>` | `HeistViewComponent` | Co-op heist |
| `/horde/:id` | `HordeViewComponent` | Endless wave defense |
| `/campaign` | `CampaignHubComponent` | Campaign hub |
| `/campaign/mission/:id` | `MissionViewComponent` | Mission runner |
| `/leaderboard` | `InfamyLeaderboardComponent` | Infamy top 100 |
| `/cosmetics` | `CosmeticsShopComponent` | Theme shop |
| `/dashboard` | `DashboardComponent` | Solo practice (legacy) |

---

## 6. Game Modes Overview

### 64-Player Multiplayer (Standard)
Teams: Red / Blue / Purple. 20 ticks × 15s = 5-minute match. Submit natural language prompts to direct AI agents. Most points wins.

**Scoring**: attack_success +10, node_compromised +20, attack_blocked (Blue) +10, sigma_rule_generated (Purple) +10

### Campaign — The Zero-Day War
17 missions across 3 acts. Branching narrative with 4 choice forks. AI adapts to your tactic patterns (DDoS-heavy → reduced effectiveness). Hub upgrades unlock new capabilities. Three factions: Shadow Broker, Liberation Front, Ghost Protocol.

### Server Siege (Asymmetric 1v1/2v2)
60-second build phase where Defender places topology (Firewall, Honeypot, ICE). Then Attacker tries to breach vault (reach 100%) before 10-minute trace timer expires.

### Darknet Race (Free-for-All Botnet)
70-node map (50 civilian + 20 corporate). Players infect and steal nodes. Corporate nodes worth 3×. 15-minute timer. Auto-spread every 8s tick. Most weighted nodes wins.

### Ghost Machine (Ranked 1v1)
Hidden `ghost_address` per player. Submit 3 scans → partial intel revealed (region, OS, ports). 3rd scan fully reveals address and unlocks direct attacks. Matched by infamy ±200.

### Syndicate Heists (Co-op PvE, 2–4 players)
Roles: Scrapper (brute force), Ghost (silent bypass), Overwatch (boost/jam). Stage advances when all present roles complete objectives. Ghost caught → +30% alert penalty.
- `nsa_datacenter`: 3-stage raid
- `omnicorp_mainframe`: 2-stage breach

### Endless Horde (Co-op Wave Defense)
Central server with 100 HP. Wave N = `3 + (N-1)×2` enemies. Boss every 5 waves. Enemy types: script_kiddie, worm, apt_agent, government_tracer. Server destroyed → game over.

---

## 7. Database Schema

All tables are auto-created on backend startup via `Base.metadata.create_all()`.

**Key tables**: `users`, `roles`, `matches`, `match_players`, `player_prompts`, `tick_scores`, `campaigns`, `campaign_missions`, `narrative_states`, `ai_adaptation_profiles`, `bounty_targets`, `terminal_themes`, `player_cosmetics`, `seasons`, `season_ranks`

> If you change model columns, drop and recreate the schema:
> ```bash
> python3 -c "
> from app.database import engine
> from sqlalchemy import text
> with engine.connect() as c:
>     c.execute(text('DROP SCHEMA public CASCADE'))
>     c.execute(text('CREATE SCHEMA public'))
>     c.commit()
> from app.database import Base
> from app import models
> Base.metadata.create_all(bind=engine)
> "
> ```

---

## 8. Troubleshooting

### "Failed to create match" / 401 errors
The JWT token is invalid or the guest user doesn't exist in the DB.
- Click **Enter Simulation Environment** on the login page — this calls `POST /api/auth/guest` which creates the user and returns a real JWT.
- Old `mock_token` values from localStorage won't work. Clear `localStorage` in DevTools and log in again.

### Port 3000 already in use
```bash
lsof -ti :3000 | xargs kill -9
# Or use port 4200:
npm run ng -- serve --port 4200
```

### Backend 500 errors on startup
Check `/tmp/backend.log`. Common causes:
- **DB column missing**: Schema is out of date — run the drop/recreate script above.
- **bcrypt crash on Python 3.14**: Use Python 3.10–3.13, or the guest endpoint avoids bcrypt automatically.
- **Redis not running**: `docker compose up redis -d`
- **PostgreSQL not running**: `docker compose up postgres -d`

### WebSocket not connecting
The proxy in `proxy.conf.json` forwards `/ws/*` to the backend. Ensure:
1. Backend is running on port 8000
2. Angular dev server started with `npm run ng -- serve` (not `npm start` if port 3000 is taken)
3. No stale uvicorn processes: `pkill -f "uvicorn app.main"`

### Multiple uvicorn instances
```bash
pkill -f "uvicorn app.main"
lsof -ti :8000 | xargs kill -9
# Then restart cleanly
```

### GEMINI_API_KEY errors
Set a real key in `.env`. For local testing without AI responses, `GEMINI_API_KEY=dummy` still allows the server to start and all non-AI endpoints to work.

---

## 9. Running in Production (Docker)

```bash
docker compose up -d
```

This starts all services including the backend and frontend containers. The frontend is served on port `3000`, backend on `8000`.

For the backend container, set environment variables in `docker-compose.yml` or a `.env` file:
```yaml
environment:
  GEMINI_API_KEY: your_real_key_here
  SECRET_KEY: your_production_secret
```

---

## 10. Development Workflow

```bash
# Terminal 1 — infrastructure
docker compose up postgres redis -d

# Terminal 2 — backend (with hot reload)
cd backend && source venv/bin/activate
set -a && source ../.env && set +a
uvicorn app.main:app --port 8000 --reload

# Terminal 3 — frontend (with proxy)
npm run ng -- serve --port 4200

# Verify everything works
curl -X POST http://localhost:8000/api/auth/guest
# → {"access_token": "...", "token_type": "bearer"}
```

Open **http://localhost:4200** → Login → Lobby → Create Match
