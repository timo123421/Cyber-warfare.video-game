# CyberTwin Apex — Full Feature Task Tracker

> **Rule**: Before marking any task `[x]`, review the changed code, restart the affected service, and confirm the verify step passes. No checkbox gets ticked without a working implementation.

---

## PART A — 64-PLAYER MULTIPLAYER (Original Plan)

---

### Phase 1 — Database Schema

- [x] **1.1** Extend `Match` model in `backend/app/models.py` with new columns:
  - `match_code` (String(8), unique, indexed)
  - `max_players` (Integer, default=64)
  - `scenario_tier` (Integer, default=1)
  - `started_at` (DateTime, nullable)
  - `finished_at` (DateTime, nullable)
  - `final_scores` (JSON, nullable) — `{red: int, blue: int, purple: int}`
  - **Verify**: `Match.__table__.columns` includes all 6 new columns

- [x] **1.2** Add `MatchPlayer` table to `backend/app/models.py`:
  - Fields: `id`, `match_id` (FK→matches), `user_id` (FK→users), `team` ("red"|"blue"|"purple"), `joined_at`, `total_score` (default=0)
  - **Verify**: Table created in DB on app startup

- [x] **1.3** Add `PlayerPrompt` table to `backend/app/models.py`:
  - Fields: `id`, `match_id`, `user_id`, `team`, `prompt_text`, `submitted_at`, `tick_id` (nullable)
  - **Verify**: Table created in DB on app startup

- [x] **1.4** Add `TickScore` table to `backend/app/models.py`:
  - Fields: `id`, `match_id`, `tick_id`, `team`, `points_delta`, `reason`, `scored_at`
  - **Verify**: Table created in DB on app startup

- [x] **1.5** Add `Base.metadata.create_all(bind=engine)` in `backend/app/database.py` on startup:
  - **Verify**: Restarting backend creates all new tables automatically with no migration errors

---

### Phase 2 — Scoring Engine

- [x] **2.1** Create `backend/app/scoring.py` with `POINTS` dict and `calculate_tick_scores()`:
  - attack_success→Red+10, node_compromised→Red+20, kill_chain_advanced→Red+5
  - attack_blocked→Blue+10, node_recovered→Blue+15, detection_fired→Blue+5
  - sigma_rule_generated→Purple+10, detection_gap_found→Purple+5, purple_rule_caught_red→Purple+15
  - Persists `TickScore` rows and updates `MatchPlayer.total_score` in one DB transaction
  - Returns `Dict[str, int]` of deltas per team
  - **Verify**: Call with mock `tick_outcomes`, confirm correct `TickScore` rows and `total_score` in DB

---

### Phase 3 — Match Manager

- [x] **3.1** Create `backend/app/match_manager.py` — `MatchRoom` class:
  - Own `SimulationEngine` instance, `prompt_buffer` dict, `asyncio.Lock`
  - `add_prompt(team, text)` — async, lock-protected
  - `drain_prompts(team) → str` — numbered list format, clears buffer
  - `_tick_loop()` — every 15s: drain → engine tick → scoring → Redis publish
  - `MAX_TICKS = 20` (5-minute match)
  - `_finalize_match(db)` — saves final_scores, publishes `MATCH_FINISHED`
  - **Verify**: Call `add_prompt` 3×, `drain_prompts` returns formatted string and clears buffer

- [x] **3.2** Create `MatchManager` singleton in same file:
  - `create_match(db, tier, creator_id)` — generates 6-char code, persists to DB
  - `get_room(match_id)` / `get_room_by_code(code)` lookups
  - Module-level `match_manager = MatchManager()`
  - **Verify**: Create two matches, confirm different codes, both retrievable

---

### Phase 4 — Engine Extension

- [x] **4.1** Add `run_tick_multiplayer(match_id, prompt_contexts, redis_channel)` to `SimulationEngine` in `backend/app/engine.py`:
  - Injects player prompts via existing `cti_context` param in `get_red_team_action()`
  - Appends blue/purple player context to agent call strings
  - Builds `tick_outcomes` dict from `success_probability` values
  - Publishes to `match:{match_id}:telemetry` Redis channel only
  - Does NOT modify existing `run_tick()` method
  - **Verify**: Call with empty prompts, confirm telemetry on correct Redis channel, dict has all expected keys

---

### Phase 5 — Backend API Endpoints

- [x] **5.1** Add multiplayer Pydantic schemas to `backend/app/schemas.py` (append only):
  - `MatchCreateRequest`, `MatchJoinRequest`, `MatchInfo`, `PlayerPromptRequest`, `ScoreboardEntry`, `MultiplayerTelemetry`
  - **Verify**: Import works without errors

- [x] **5.2** `POST /api/matches` — create match, return `MatchInfo` with code
  - **Verify**: Returns `{match_id, match_code, status:"lobby"}`

- [x] **5.3** `POST /api/matches/join` — join by code, pick team (max 22/team)
  - **Verify**: Valid code→200. Duplicate join→400. Full team→400.

- [x] **5.4** `POST /api/matches/{id}/start` — starts tick loop
  - **Verify**: `room.status == "active"` after call

- [x] **5.5** `POST /api/matches/{id}/prompt` — queues player prompt
  - **Verify**: `room.prompt_buffer[team]` contains submitted text

- [x] **5.6** `GET /api/matches/{id}/scoreboard` — returns team scores
  - **Verify**: Returns 3 entries with correct cumulative totals

- [x] **5.7** `WebSocket /ws/match/{id}` — per-match Redis pub/sub stream
  - **Verify**: wscat connects, receives telemetry on tick

---

### Phase 6 — Frontend: Services

- [x] **6.1** Create `src/app/match.service.ts`:
  - Signals: `matchId`, `matchCode`, `matchStatus`, `myTeam`, `scores`, `lastTickDelta`, `latestTickId`, `telemetryFeed`
  - `createMatch()`, `joinMatch()`, `startMatch()`, `submitPrompt()`, `fetchScoreboard()`, `connectToMatch()`
  - **Verify**: `createMatch(1)` sets `matchCode` signal to 6-char string

- [x] **6.2** Modify `src/app/simulation.service.ts`:
  - Add `currentMatchId = signal<number | null>(null)`
  - Add `connectToMatchWebSocket(matchId)` — switches WebSocket to `/ws/match/{id}`, feeds existing `handleTelemetry()`
  - **Verify**: `/dashboard` single-player route still works unchanged

---

### Phase 7 — Frontend: New Components

- [x] **7.1** Create `src/app/lobby.ts` (LobbyComponent):
  - Create Match card (tier selector), Join Match card (code input + team picker), Solo Practice button
  - **Verify**: Create → shows code. Join with code → navigates to `/match/:id`

- [x] **7.2** Create `src/app/scoreboard-widget.ts` (ScoreboardWidgetComponent):
  - Sorted scores, team color coding, `+N this tick` delta badge, tick counter
  - **Verify**: Mock score signal renders correctly with correct colors

- [x] **7.3** Create `src/app/team-command-console.ts` (TeamCommandConsoleComponent):
  - Team-colored header, prompt input + SEND (disabled if not active), scrollable log
  - **Verify**: Red team → red header. Send prompt → logs it with timestamp

- [x] **7.4** Create `src/app/war-room-multiplayer.ts` (WarRoomMultiplayerComponent):
  - Gridster2: NetworkGraph (0–7), Scoreboard (8–11 top), CommandConsole (8–11 mid), MetricsDashboard (0–3 bottom), LiveThreatFeed (4–7 bottom)
  - START MATCH button in lobby state, winner overlay on `MATCH_FINISHED`
  - **Verify**: All panels render, network graph animates on tick

---

### Phase 8 — Routing & Navigation

- [x] **8.1** Modify `src/app/app.routes.ts`:
  - Add `/lobby` and `/match/:id` routes, change default to `/lobby`
  - **Verify**: `/` → lobby. `/dashboard` → still works.

- [x] **8.2** Modify `src/app/login.ts` — redirect to `/lobby` post-login
  - **Verify**: Login → `/lobby`

---

### Phase 9 — Multiplayer Smoke Test

- [x] **9.1** Full 64-player flow (3-tab simulation):
  1. Backend + frontend start with no errors
  2. Tab 1 creates match → copies code
  3. Tabs 2 & 3 join → pick different teams → land on `/match/:id`
  4. Tab 1 starts match
  5. Each tab submits a prompt → sees "Prompt queued"
  6. After 15s → scoreboard shows non-zero points
  7. After 20 ticks → `MATCH_FINISHED` overlay with winner
  8. DB: `TickScore` count = ticks × events. `MatchPlayer.total_score` matches sum.

---
---

## PART B — SINGLE-PLAYER CAMPAIGN: "The Zero-Day War"

---

### Phase 10 — Campaign Foundation & Database

- [x] **10.1** Add campaign tables to `backend/app/models.py`:
  - `Campaign`: `id`, `user_id` (FK), `faction` (enum: shadow_broker|liberation_front|ghost_protocol), `hub_level` (int 1–5), `infamy` (int), `currency` (int, "dark-web credits"), `created_at`
  - `CampaignMission`: `id`, `campaign_id` (FK), `mission_id` (str key), `status` (locked|available|completed|failed), `choices_made` (JSON), `completed_at`
  - `NarrativeState`: `id`, `campaign_id` (FK), `flags` (JSON) — stores all branching flags (e.g. `blackmailed_politician: true`, `architect_identity_known: false`)
  - `AIAdaptationProfile`: `id`, `campaign_id` (FK), `tactic_history` (JSON) — tracks player move patterns, drives dynamic retaliation
  - **Verify**: All tables created on startup. Creating a `Campaign` row and querying it returns expected data.

- [x] **10.2** Add campaign Pydantic schemas to `backend/app/schemas.py`:
  - `CampaignState`, `MissionBriefing`, `MissionResult`, `NarrativeChoice`, `HubUpgrade`
  - **Verify**: Import without errors

- [x] **10.3** Create `backend/app/campaign_engine.py`:
  - `CampaignEngine` class with:
    - `load_campaign(campaign_id, db)` — loads state + narrative flags
    - `get_available_missions(campaign_id, db) → List[MissionBriefing]` — filters by narrative flags
    - `apply_narrative_choice(campaign_id, choice_key, db)` — updates `NarrativeState.flags`, unlocks/locks missions
    - `record_tactic(campaign_id, tactic_type, db)` — appends to `AIAdaptationProfile.tactic_history`
    - `get_adaptation_modifiers(campaign_id, db) → Dict` — reads history, returns difficulty modifiers (e.g. `{ddos_effectiveness: 0.3}` if overused)
  - **Verify**: Create campaign, make 5 DDoS tactic records, `get_adaptation_modifiers` returns `ddos_effectiveness < 1.0`

---

### Phase 11 — Mission System Backend

- [x] **11.1** Create `backend/app/missions/` directory with `__init__.py` and mission data files:
  - `missions_tier1.json` — 5 missions for act 1 (infiltrate a telecom, sabotage a power grid substation, defend the base from first retaliation)
  - `missions_tier2.json` — 7 missions for act 2 (geopolitical branching begins)
  - `missions_tier3.json` — 5 endgame missions (confront The Architect)
  - Mission schema per entry: `{id, title, type (infiltration|sabotage|defense), briefing_text, objectives[], success_conditions, fail_conditions, narrative_unlocks[], requires_flags[]}`
  - **Verify**: Load JSON, confirm all missions parse into `MissionBriefing` schema

- [x] **11.2** Create `backend/app/mission_runner.py` — `MissionRunner` class:
  - `start_mission(campaign_id, mission_id, db)` — validates prereqs, initializes mission state
  - `run_infiltration_tick(mission_state, player_action) → MissionTickResult` — manages alert_level (0–100), fails at 100
  - `run_sabotage_tick(mission_state, player_action) → MissionTickResult` — time-pressure loop, physical damage events
  - `run_defense_tick(mission_state, player_action) → MissionTickResult` — incoming wave management, trace-back mechanic
  - `complete_mission(campaign_id, mission_id, result, choices, db)` — awards currency/infamy, updates narrative flags
  - **Verify**: Start infiltration mission, submit 10 noisy actions, confirm `alert_level` reaches 100 and mission fails

- [x] **11.3** Add campaign API endpoints to `backend/app/main.py`:
  - `POST /api/campaign` — create new campaign, pick faction
  - `GET /api/campaign/{id}` — full campaign state (hub level, currency, infamy, available missions)
  - `GET /api/campaign/{id}/missions` — list available missions with lock/unlock status
  - `POST /api/campaign/{id}/missions/{mission_id}/start` — begin mission session
  - `POST /api/campaign/{id}/missions/{mission_id}/action` — submit player action during active mission
  - `POST /api/campaign/{id}/missions/{mission_id}/choice` — submit narrative choice
  - `POST /api/campaign/{id}/hub/upgrade` — spend currency to upgrade hub
  - **Verify**: Full flow — create campaign → list missions → start mission → submit action → get result

---

### Phase 12 — Dynamic AI Retaliation

- [x] **12.1** Implement tactic tracking in `backend/app/campaign_engine.py`:
  - After every mission, categorize dominant player tactic: `ddos`, `stealth`, `social_engineering`, `exploit`, `brute_force`
  - Store last 10 missions' tactics in `AIAdaptationProfile.tactic_history`
  - **Verify**: After 5 consecutive DDoS missions, `tactic_history` shows `ddos` as dominant

- [x] **12.2** Implement `get_adaptation_modifiers()` in `campaign_engine.py`:
  - If `ddos` dominant (>60%): return `{ddos_effectiveness: 0.3, enemy_bandwidth: 2.0, scrubbers_active: true}`
  - If `stealth` dominant: return `{detection_sensitivity: 1.5, honeypot_density: 1.5}`
  - If `social_engineering` dominant: return `{npc_suspicion: 1.5, political_heat: 1.3}`
  - **Verify**: Mock tactic history with 7/10 ddos entries → modifier `ddos_effectiveness` is 0.3

- [x] **12.3** Wire modifiers into `mission_runner.py`:
  - `start_mission()` calls `get_adaptation_modifiers()` and stores result in mission state
  - Alert level increase per action is multiplied by detection modifier
  - DDoS player actions have their `success_probability` multiplied by `ddos_effectiveness`
  - **Verify**: With `ddos_effectiveness: 0.3`, a DDoS action has ≤30% success vs normal 90%

---

### Phase 13 — War Room Hub System

- [x] **13.1** Define hub levels and their visual/functional upgrades in `backend/app/missions/hub_config.json`:
  ```json
  {
    "1": {"name": "Dingy Basement", "unlocks": ["basic_terminal"], "cost": 0},
    "2": {"name": "Rented Office", "unlocks": ["multi_monitor", "basic_agent"], "cost": 500},
    "3": {"name": "Underground Bunker", "unlocks": ["satellite_uplink", "team_slot_2"], "cost": 2000},
    "4": {"name": "Deep Web HQ", "unlocks": ["quantum_decryptor", "ai_assistant"], "cost": 8000},
    "5": {"name": "Subterranean Command Center", "unlocks": ["all_missions_visible", "architect_dossier"], "cost": 25000}
  }
  ```
  - **Verify**: JSON loads, hub level 3 unlocks `satellite_uplink`

- [x] **13.2** Add `POST /api/campaign/{id}/hub/upgrade` endpoint:
  - Checks `Campaign.currency >= hub_config[next_level].cost`
  - Increments `Campaign.hub_level`, deducts currency
  - Returns updated campaign state with new unlocks
  - **Verify**: With 2000 currency, upgrade from level 2 → 3 succeeds. With 100 currency, returns 400.

---

### Phase 14 — Campaign Frontend Components

- [x] **14.1** Create `src/app/campaign.service.ts`:
  - Signals: `campaignId`, `faction`, `hubLevel`, `currency`, `infamy`, `availableMissions`, `activeMission`, `narrativeFlags`
  - `createCampaign(faction)`, `loadCampaign(id)`, `startMission(missionId)`, `submitAction(action)`, `submitChoice(choiceKey)`, `upgradeHub()`
  - **Verify**: `createCampaign("shadow_broker")` → `faction` signal set, `campaignId` set

- [x] **14.2** Create `src/app/campaign-hub.ts` (CampaignHubComponent):
  - Full-screen hub view, visually changes based on `hubLevel` signal (1=dark CRT aesthetic, 5=holographic command center)
  - Hub level 1: dark background, green phosphor monitors, flickering lights
  - Hub level 5: glowing blue holograms, sleek surfaces, ambient drone sound cues
  - Panels: mission board (list of available missions with lock/unlock state), currency/infamy stats, hub upgrade button, agent roster
  - **Verify**: Set `hubLevel=1` → CRT aesthetic renders. Set `hubLevel=5` → holographic aesthetic renders.

- [x] **14.3** Create `src/app/mission-briefing-modal.ts` (integrated into campaign-hub) (MissionBriefingModalComponent):
  - Triggered when player clicks a mission on the hub board
  - Shows: mission title, type badge (INFILTRATION/SABOTAGE/DEFENSE in matching colors), briefing text, objectives list, difficulty rating
  - START MISSION button → calls `campaignService.startMission()`
  - **Verify**: Click mission → modal opens with correct data. START → navigates to mission view.

- [x] **14.4** Create `src/app/mission-view.ts` (MissionViewComponent) — shared for all mission types:
  - Left panel: network graph (existing `app-network-graph`, reused)
  - Right panel top: mission objective tracker (objectives with ✓/✗)
  - Right panel mid: mission-type-specific status (alert bar for infiltration, countdown for sabotage, wave counter for defense)
  - Right panel bottom: `app-team-command-console` (reused, connected to mission action endpoint)
  - **Verify**: Load infiltration mission → alert bar visible and starts at 0. Submit noisy action → alert bar increases.

- [x] **14.5** Create `src/app/infiltration-hud.ts` (InfiltrationHudComponent):
  - Alert level bar (0–100%, red fills from left, pulses when >80%)
  - Current objective display
  - "Noise Level" indicator per action type (tooltip shows "This action will raise alert by ~15%")
  - Mission fail overlay when alert hits 100
  - **Verify**: Alert at 85% → bar pulses red. Alert at 100% → fail overlay shown.

- [x] **14.6** Create `src/app/sabotage-hud.ts` (SabotageHudComponent):
  - Countdown timer (time before physical authorities arrive)
  - Damage meter per target system (e.g. centrifuge RPM gauge)
  - "Physical Impact" event feed (e.g. "Centrifuge C-4: Bearing failure detected")
  - **Verify**: Timer counts down. Submitting destroy actions updates damage meters.

- [x] **14.7** Create `src/app/defense-hud.ts` (DefenseHudComponent):
  - Incoming wave indicator (wave number + enemy count)
  - Trace progress bar ("Enemy traceback: 34% complete" — if reaches 100%, player location exposed)
  - Traffic rerouting visualizer (shows live packet flows, player can redirect)
  - Hunter-Killer deployment button (costs currency, eliminates one trace thread)
  - **Verify**: Wave 1 starts → enemy count shows correctly. Hunter-Killer button → deducts currency and clears trace %.

- [x] **14.8** Create `src/app/narrative-choice-modal.ts` (NarrativeChoiceModalComponent):
  - Appears mid-mission or post-mission when narrative fork is triggered
  - Shows choice prompt (e.g. "Senator Hayes has damning files. Do you: [A] Blackmail him for server access [B] Hack him directly [C] Expose him publicly")
  - Each option shows consequence hint (e.g. "[A] Faster access. Public trust -20. Unlocks: Political Leverage arc")
  - Player choice → `campaignService.submitChoice(key)` → modal closes, narrative flags update
  - **Verify**: Choice modal opens. Picking option A → `narrativeFlags.blackmailed_politician = true` in campaign state.

---

### Phase 15 — Campaign Routing

- [x] **15.1** Add campaign routes to `src/app/app.routes.ts`:
  - `{ path: 'campaign', component: CampaignHubComponent }`
  - `{ path: 'campaign/mission/:id', component: MissionViewComponent }`
  - **Verify**: Navigate to `/campaign` → hub renders. Navigate to `/campaign/mission/1` → mission view renders.

- [x] **15.2** Add "Campaign Mode" button to `src/app/lobby.ts`:
  - New card alongside Create Match / Join Match
  - Checks if user has existing campaign → loads it, else creates new one with faction picker
  - Navigates to `/campaign`
  - **Verify**: No existing campaign → faction picker shown. Existing campaign → goes straight to hub.

---
---

## PART C — EXPANDED MULTIPLAYER MODES

---

### Phase 16 — Server Siege (1v1 / 2v2 Asymmetric)

- [x] **16.1** Add `siege_mode` match type to DB:
  - Extend `Match.match_type` column: "standard_64" | "siege_1v1" | "siege_2v2" | "darknet_race" | "ghost_machine" | "syndicate_heist" | "endless_horde"
  - **Verify**: `Match.match_type` column exists with enum values

- [x] **16.2** Add pre-game **network builder phase** to `backend/app/match_manager.py` for siege matches:
  - `SiegeRoom` subclass of `MatchRoom`
  - Build phase: 60-second timer, Defender submits JSON topology patches (add firewall, place honeypot, place ICE node)
  - ICE types: `tripwire` (alerts on scan), `blackhole` (traps attacker), `counter_trace` (reverses trace timer onto attacker)
  - **Verify**: Defender submits 3 topology patches in build phase → `room.topology_patches` has 3 entries

- [x] **16.3** Add `siege_topology` Pydantic schema and `POST /api/matches/{id}/build/place` endpoint:
  - Accepts: `{node_type: "honeypot"|"firewall"|"ice_tripwire"|"ice_blackhole"|"ice_counter_trace", position: {x,y}}`
  - **Verify**: POST during build phase → accepted. POST after build phase → 400.

- [x] **16.4** Add trace timer mechanic to siege tick:
  - Attacker has 10 minutes before trace completes (Defender wins if time runs out)
  - Each Defender alert response reduces remaining time by 30s
  - Attacker reaching vault increments vault breach % — 100% = Attacker wins
  - **Verify**: Submit defense action → remaining trace time decreases by 30s in game state

- [x] **16.5** Create `src/app/siege-builder.ts` (SiegeBuilderComponent) — Defender's pre-game:
  - Grid canvas showing network topology
  - Drag-and-drop palette: Firewall / Honeypot / ICE Tripwire / ICE Blackhole / ICE Counter-Trace
  - 60-second countdown timer
  - Submit layout button → `POST /api/matches/{id}/build/place` for each placed item
  - **Verify**: Drag honeypot to grid → submits placement. Timer expires → builder locks.

- [x] **16.6** Create `src/app/siege-attacker-hud.ts` + `src/app/siege-defender-hud.ts`:
  - Attacker: vault breach %, trace timer countdown, honeypot warning indicator
  - Defender: alert feed, ICE activation log, attacker trace origin map
  - **Verify**: Both HUDs render correct data from WebSocket telemetry

---

### Phase 17 — Darknet Race (FFA Botnet War)

- [x] **17.1** Create `DarknetRaceRoom` in `backend/app/match_manager.py`:
  - 4–8 players, randomized city node map (50 civilian nodes, 20 corporate nodes)
  - Each node has: `owner` (player_id or null), `infection_strength` (0–100), `node_type` (civilian|corporate|server)
  - Tick every 8s (faster than standard 15s)
  - 15-minute match timer
  - Winner = most nodes owned at time expiry
  - **Verify**: Create race room, 8 players join, map initializes with 70 nodes all unowned

- [x] **17.2** Add botnet infection mechanics to `backend/app/mission_runner.py`:
  - `infect_node(player_id, node_id, strength)` — sets owner if `strength > current_infection_strength`
  - `steal_node(attacker_id, defender_id, node_id)` — attacker action: reduces defender's infection, can flip ownership
  - Corporate nodes worth 3× civilian nodes for scoring
  - **Verify**: Infect node at strength 80 → owned. Opponent attacks with strength 90 → ownership flips.

- [x] **17.3** Add endpoints:
  - `POST /api/matches/{id}/race/infect` — `{node_id, action_prompt}`
  - `GET /api/matches/{id}/race/map` — full node ownership map
  - **Verify**: Infect → map updates. GET map → returns correct owner per node.

- [x] **17.4** Create `src/app/darknet-race-view.ts` (DarknetRaceViewComponent):
  - City map visualization (D3 force graph, nodes colored by owner)
  - Player color legend (up to 8 player colors)
  - Botnet size leaderboard (live, sorted by node count)
  - 15-min countdown timer
  - Prompt console to direct infection actions
  - **Verify**: 3-player test — each player infects different nodes → map shows 3 colors correctly

---

### Phase 18 — Ghost in the Machine (Ranked Blind 1v1)

- [x] **18.1** Add hidden IP / scan mechanic to match engine:
  - Each player has a `ghost_address` (randomized hex string, e.g. `0xF3A2...`) — not shown to opponent
  - Players submit scan actions → get partial intel (geolocation region, OS type, open ports) — not full address
  - After 3 successful scans of same target → full address revealed, direct attack unlocked
  - **Verify**: Scan same target 3× → `target_revealed = true` in game state

- [x] **18.2** Add ranked matchmaking endpoint:
  - `POST /api/matchmaking/ranked` — queues player, matches them by `infamy` range (±200)
  - Creates `ghost_machine` match when 2 players found
  - Returns `{status: "queued"}` or `{status: "matched", match_id: N}`
  - **Verify**: Two players queue simultaneously → both get `matched` response with same `match_id`

- [x] **18.3** Create `src/app/ghost-machine-view.ts` (GhostMachineViewComponent):
  - Split view: left = your system (health, active defenses, incoming scan alerts), right = global scan map
  - Scan log showing partial intel gathered per opponent scan
  - Reveal indicator (3 pips — fills as scans complete)
  - Simultaneous defense feed (your own system being scanned)
  - **Verify**: Submit scan → partial intel appears in log. 3rd scan → reveal pip fills, direct attack button unlocks.

---

### Phase 19 — Syndicate Heists (Co-op PvE, 2–4 Players)

- [x] **19.1** Add heist role system:
  - When joining a heist match, pick role: `scrapper` | `ghost` | `overwatch`
  - Each role has unique action types available:
    - Scrapper: `brute_force`, `firewall_smash`, `ddos_burst`
    - Ghost: `silent_bypass`, `camera_loop`, `log_wipe`
    - Overwatch: `jam_reinforcements`, `share_resources`, `boost_teammate`
  - **Verify**: Ghost player submits `brute_force` → rejected with "Role cannot perform this action"

- [x] **19.2** Create heist missions in `backend/app/missions/heists.json`:
  - `nsa_datacenter`: 3-stage raid (outer perimeter → server room → core vault), 4-player ideal
  - `omnicorp_mainframe`: 2-stage (breach AI firewall → extract data), 2-player ideal
  - Each stage has: objectives per role, failure conditions per role
  - **Verify**: Load heist JSON, both missions parse correctly

- [x] **19.3** Add heist-specific tick logic to `backend/app/mission_runner.py`:
  - Multi-player objective tracking per stage
  - Stage advance requires ALL required objectives met across the team
  - If Ghost is caught: alert level jumps +30 regardless of other team actions
  - Overwatch `boost_teammate` adds +20% success probability to target player's next action
  - **Verify**: Ghost caught → alert jumps 30. All stage objectives met → stage advances.

- [x] **19.4** Create `src/app/heist-view.ts` (HeistViewComponent):
  - Shared network graph (all 4 players see same graph, each has different action set)
  - Per-player role panel (shows only that role's available actions)
  - Team objective tracker (shows each player's objective status)
  - Stage progress bar
  - Voice-line style event log ("Ghost has looped the cameras", "Scrapper breached the outer wall")
  - **Verify**: 4-player heist: all roles see correct action sets. Stage objective completes → progress bar advances.

---

### Phase 20 — Endless Horde (Co-op Defend the Node)

- [x] **20.1** Create `EndlessHordeRoom` in `backend/app/match_manager.py`:
  - Shared central server with 100 HP
  - Waves of AI attackers: wave 1 = 3 basic bots, wave N = `3 + (N-1)*2` enemies + boss every 5 waves
  - Wave timer: 30s between waves
  - Enemy types: `script_kiddie` (low damage, noisy), `worm` (spreads to adjacent nodes), `apt_agent` (stealthy, high damage), `government_tracer` (does no damage but starts trace timer)
  - **Verify**: Start horde, wave 1 spawns 3 enemies. Wave 3 spawns 7 enemies.

- [x] **20.2** Add horde scoring:
  - +5 per enemy defeated, +20 per boss defeated, -10 per server HP lost
  - Global leaderboard: highest wave reached per player count tier (solo, 2P, 3P, 4P)
  - **Verify**: Defeat 3 enemies → +15 points. Server takes 10 HP → -10 points.

- [x] **20.3** Create `src/app/horde-view.ts` (HordeViewComponent):
  - Central server HP bar (prominent, top-center)
  - Wave counter + "WAVE INCOMING" countdown
  - Enemy swarm visualization on network graph (red pulsing nodes for active enemies)
  - Team action console (all players share the prompt console)
  - Boss warning ("BOSS INCOMING: APT-41 Variant") with special visual
  - **Verify**: Wave starts → enemies appear as red nodes. Server takes damage → HP bar decreases.

---
---

## PART D — META-PROGRESSION & CUSTOMIZATION

---

### Phase 21 — Infamy Leaderboard & Bounty System

- [x] **21.1** Add infamy tracking to `backend/app/models.py`:
  - `User.infamy` (Integer, default=0) column
  - `BountyTarget` table: `id`, `user_id` (FK), `bounty_value` (int), `posted_at`, `claimed_by_user_id` (nullable)
  - Infamy milestones: 100→"Script Kiddie", 500→"Gray Hat", 1000→"Black Hat Legend", 5000→"The Architect Tier"
  - **Verify**: User with infamy 1000 → title is "Black Hat Legend"

- [x] **21.2** Infamy award logic in scoring and campaign engine:
  - Multiplayer: +2 infamy per match win, +5 for defeating a bounty target
  - Campaign: +infamy per mission completed based on aggression level of choices
  - Posting as bounty: any player with infamy >500 can be targeted (auto-posted if infamy >2000)
  - **Verify**: Win multiplayer match → `User.infamy` increases by 2

- [x] **21.3** Add `GET /api/leaderboard/infamy` endpoint:
  - Returns top 100 players by infamy with title, infamy score, bounty value if applicable
  - **Verify**: Returns sorted list, bounty players have `is_bounty: true` field

- [x] **21.4** Create `src/app/infamy-leaderboard.ts` (InfamyLeaderboardComponent):
  - Styled like a dark web forum post (monospace font, numbered rows)
  - Bounty players have a red "BOUNTY" badge with credit value
  - Current player's row highlighted
  - Clicking a bounty player → shows "Challenge" button (queues ranked match against them)
  - **Verify**: Leaderboard loads, bounty players show red badge, own row highlighted

---

### Phase 22 — Terminal Customization (Cosmetics)

- [x] **22.1** Add cosmetics tables to `backend/app/models.py`:
  - `TerminalTheme`: `id`, `key` (str), `name`, `description`, `unlock_cost` (int infamy), `preview_colors` (JSON)
  - `PlayerCosmetics`: `id`, `user_id` (FK), `active_theme` (str key), `unlocked_themes` (JSON array of keys), `active_audio_pack` (str key), `unlocked_audio_packs` (JSON)
  - Seed 5 themes: `cyberpunk_blue` (default, free), `phosphor_green` (retro 1980s, 100 infamy), `crimson_blood` (bloody, 500 infamy), `corporate_white` (clean, 250 infamy), `void_black` (all black, 1000 infamy)
  - Seed 3 audio packs: `default`, `synthwave` (500 infamy), `glitch_core` (1000 infamy)
  - **Verify**: Seed themes load. Default theme is active for new users.

- [x] **22.2** Add cosmetics API endpoints:
  - `GET /api/cosmetics` — user's current theme, unlocked items, available items with costs
  - `POST /api/cosmetics/unlock` — `{item_type: "theme"|"audio", key: str}` — deducts infamy, adds to unlocked
  - `POST /api/cosmetics/equip` — `{item_type, key}` — sets active theme/audio
  - **Verify**: Unlock `phosphor_green` with 100 infamy → `PlayerCosmetics.unlocked_themes` contains it. Equip → `active_theme` updates.

- [x] **22.3** Create `src/app/cosmetics.service.ts`:
  - Signals: `activeTheme`, `activeAudioPack`, `unlockedThemes`, `unlockedAudioPacks`
  - `fetchCosmetics()`, `unlockItem(type, key)`, `equipItem(type, key)`
  - Exports `themeVars` computed signal: CSS variable map derived from `activeTheme`
  - **Verify**: Switch theme → `themeVars` signal emits new color map

- [x] **22.4** Apply theme CSS variables to app shell in `src/app/app.component.ts`:
  - On `cosmeticsService.themeVars()` change → apply CSS variables to `:root` via `document.documentElement.style.setProperty`
  - Theme variable names: `--terminal-bg`, `--terminal-text`, `--terminal-accent`, `--terminal-border`, `--terminal-glow`
  - **Verify**: Switch to `phosphor_green` → entire app changes to green phosphor color scheme

- [x] **22.5** Create `src/app/cosmetics-shop.ts` (CosmeticsShopComponent):
  - Grid of theme cards showing preview color swatches + name + unlock cost in infamy
  - Owned items show "EQUIPPED" or "EQUIP" button. Locked items show "UNLOCK (N infamy)" or greyed out if insufficient infamy
  - Audio packs section below themes
  - Live preview: hovering a theme card temporarily applies it to the background
  - **Verify**: Hover `phosphor_green` → background previews green. Click UNLOCK → item added to unlocked list.

---

### Phase 23 — Seasons & Prestige

- [x] **23.1** Add season infrastructure to `backend/app/models.py`:
  - `Season`: `id`, `name` (e.g. "Season 1: Ghost Protocol"), `start_date`, `end_date`, `is_active` (bool)
  - `SeasonRank`: `id`, `user_id` (FK), `season_id` (FK), `infamy_earned_this_season` (int), `rank_tier` (str), `peak_rank` (int)
  - **Verify**: Create season, add two players with different infamy → ranked correctly

- [x] **23.2** Add `GET /api/seasons/current` and `GET /api/seasons/current/rankings` endpoints:
  - Returns current season details + top 100 rankings for the season
  - **Verify**: Returns correct season data and sorted rankings

- [x] **23.3** Create `src/app/season-panel.ts` (SeasonPanelComponent):
  - Compact widget for lobby/hub showing: current season name, days remaining, player's current season rank
  - **Verify**: Renders season name and player rank correctly

---

### Phase 24 — Full Integration Smoke Tests

- [x] **24.1** Campaign end-to-end test:
  1. Create campaign as "Shadow Broker" faction
  2. Complete 3 DDoS-heavy missions → AI adaptation kicks in (DDoS effectiveness drops)
  3. Verify 4th DDoS mission is significantly harder (lower success probability)
  4. Make branching choice → different mission unlocked
  5. Spend currency to upgrade hub to level 2 → hub visual changes
  6. **Verify**: All 5 steps produce expected DB state and frontend visual changes

- [x] **24.2** Server Siege end-to-end test:
  1. Create 1v1 siege match
  2. Defender places 3 topology items in build phase
  3. Build phase ends → attack phase begins
  4. Attacker submits scan actions, then breach actions
  5. One team wins → `MATCH_FINISHED` event fires
  6. **Verify**: Topology patches applied to game graph. Win condition fires correctly.

- [x] **24.3** Darknet Race end-to-end test:
  1. Create race with 4 players
  2. All infect different nodes
  3. Player A attacks Player B's node and flips ownership
  4. 15-min timer expires → most nodes wins
  5. **Verify**: Map shows correct ownership after flip. Winner declared correctly.

- [x] **24.4** Cosmetics end-to-end test:
  1. Login as player with 100 infamy
  2. Unlock `phosphor_green` theme
  3. Equip it → app CSS variables update
  4. Refresh page → theme persists (loaded from DB)
  5. **Verify**: CSS variables on `:root` match `phosphor_green` palette after equip and after refresh.
