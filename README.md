# CyberTwin Apex — 3D Multiplayer Cyber Warfare Platform

A 64-player multiplayer cybersecurity simulation platform with **procedurally Gemini-generated levels, multi-building 3D/2D network topologies, and custom team missions** so no two matches are ever the same.

---

## 1. Quick Start (Local Multiplayer)

### Prerequisites
* **Node.js v20 LTS** (`npm`)
* **Python 3.10–3.13** *(avoid 3.14 due to `passlib`/`bcrypt`)*
* **Redis** (Docker `docker compose up redis -d` or portable Windows Redis on port `6379`)
* **Google Gemini API Key** (`GEMINI_API_KEY` in `.env`, or `dummy` for built-in procedural + mock AI mode)

### Setup & Run
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` (and `REDIS_URL=redis://127.0.0.1:6379/0`, `DATABASE_URL=sqlite:///./cybertwin.db` or PostgreSQL).
2. **Backend (Terminal 1):**
   ```bash
   cd backend
   python -m venv venv
   # Windows: .\venv\Scripts\Activate.ps1  |  macOS/Linux: source venv/bin/activate
   pip install fastapi "uvicorn[standard]" sqlalchemy psycopg2-binary neo4j redis pydantic pydantic-settings "google-genai>=3.8.0" "python-jose[cryptography]" "passlib[bcrypt]" "bcrypt==4.0.1" python-multipart celery httpx
   uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
   ```
3. **Frontend (Terminal 2, from project root):**
   ```bash
   npm install
   npm run ng -- serve --host 0.0.0.0 --port 4200
   ```
4. Open **`http://localhost:4200/login`** (friends on your Wi-Fi/LAN open **`http://<your-LAN-IP>:4200/login`**).

---

## 2. Procedural Gemini AI Levels & Missions

Every time a host creates a match, **no two games are the same**:
* **Unique Facility & Mission Briefing:** Gemini dynamically invents an original operation codename, facility setting (FinTech clearinghouses, offshore LNG rigs, semiconductor fabs, LEO satellite ground stations, subsea cable hubs, etc.), 2–4 named 3D building zones, a **Crown-Jewel target node**, and custom Red/Blue/Purple mission objectives.
* **Dynamic 3D & 2D Topologies:** Every level generates 10–15 connected nodes with distinct OSes, open ports, VLANs, and illustrative CVEs laid out into multi-story 3D glass buildings (switchable anytime between **3D Building View** and **2D Topology**).
* **Interactive Node Inspector:** Click any node in 2D or 3D to inspect its exact **ID**, **Zone/Building**, **IP**, **OS**, **Open Ports**, and **CVEs**.
* **Re-roll in Lobby:** Click **`New AI Level`** in the War Room header before starting to generate a fresh Gemini map and mission for all connected players simultaneously.

---

## 3. How to Play Multiplayer With Prompting

### Joining & Starting a Match
1. Click **Enter Simulation Environment** on `/login` to enter `/lobby`.
2. **Host:** Choose **Tier 1 / 2 / 3**, click **Create Match**, share the **6-character Match Code**, pick your team (**Red**, **Blue**, or **Purple**), and click **Enter War Room**.
3. **Other Players:** Enter the **6-character Match Code** under **Join Match**, pick a team (keep team sizes balanced), and click **Join Match**.
4. Click **Start Match** — every player's screen flips to **`ACTIVE`** immediately and the 20-tick (5-minute) round begins.

### How the 15-Second Prompt Loop Works
* Every **15 seconds**, all prompts submitted by teammates in your **Team Command Console** are pooled and sent to your team's Gemini AI agent along with the current level's node roster and mission state.
* Each tick resolves **Red Team** first, followed by **Purple Team** and **Blue Team** in parallel. AI actions target specific nodes on the map, firing animated 3D/2D packets and flipping nodes between **infected** (pulsing red) and **monitored** (green).
* Use the **`? How to Prompt`** toggle and the **3 clickable Quick-Prompt chips** inside the Team Command Console (automatically tailored to the current level's generated nodes!).

### Scoring Rules

| Team | Scoring Trigger | Points / Tick |
| :--- | :--- | :---: |
| **Red (Offense)** | Attack succeeds (`> 0.50`) / Kill chain advances / Node compromised (`> 0.75`) | **+10 / +5 / +20** |
| **Blue (Defense)** | Detection fired (`> 0.40`) / Attack blocked (`> 0.50` & Red failed) / Node recovered (`> 0.70`) | **+5 / +10 / +15** |
| **Purple (Detection)** | Sigma & YARA rules generated / Detection gap found (`> 0.60`) / Rule caught Red attack | **+10 / +5 / +15** |

### Prompting Tips & Examples
Name **exact Node IDs** from the map (click any node to see its ID & CVEs), **MITRE ATT&CK / D3FEND IDs**, and **CVEs**:
* **Red Team:** *"Probe `Edge_Firewall` on port 443 (`CVE-2024-3400`), pivot via `Core_Switch_01` (MITRE T1021), and target `HSM_Settlement_Vault`."*
* **Blue Team:** *"Apply MITRE D3FEND D3-NI network isolation around `Core_Switch_01`, block anomalous C2 egress at `Edge_Firewall`, and rotate credentials on `HSM_Settlement_Vault`."*
* **Purple Team:** *"Synthesize a Sysmon Sigma rule and YARA signature covering lateral SMB/TLS pivoting toward `HSM_Settlement_Vault` (MITRE D3FEND D3-NTF)."*

---

## 4. In-Match Leveling & Stacking Bonuses

Every successful action earns **XP** toward your team's live match level (every **80 XP = +1 Level** & **+1 Upgrade Point**, plus every team starts with **1 starter point** and earns **+1 automatic Momentum Stack** when landing a critical move while actively prompting):
* **⚔️ Offensive Stacks:** Each stack grants **+5% offensive/hunt effectiveness** and scales offensive point gains (**+12% per stack**). At **3+ Offensive Stacks**, successful breaches trigger an **Overclocked Exploit Chain** compromising an extra node on the 3D/2D map!
* **🛡️ Defensive Stacks:** Each stack grants **+5% defense/recovery effectiveness**, reduces enemy breach probability against your network (**-4% per Blue Defensive stack**), and scales defensive points (**+12% per stack**). At **2+ Defensive Stacks**, successful defenses trigger a **Hardened Zero-Trust Shield** securing up to 2 nodes in one tick!
* Click **`+⚔️ Stack Offense`** or **`+🛡️ Stack Defense`** in your Team Command Console whenever you level up, or switch your **`Auto: ⚔️/🛡️`** focus anytime.

---

## 5. Midnight Protocol Features (Cyberdeck, Slices, ICE, Black Market & Fixer Inbox)

CyberTwin integrates a full **Midnight Protocol**-inspired tactical hacking layer usable both inside the **64-Player War Room** and in its dedicated **1–4 Player Co-op / Solo Midnight Netrun** mode:

### Cyberdeck & Processing Slices (`/deck`)
* **4 Hardware Cyberdecks (8–14 Slices):** Start with *Data's Homebrew Rig* (8 Slices) and upgrade on **`TheWire.org` Black Market** to *Predictive Processor* (10 Slices), *Kraken Overclock Blade* (12 Slices), and *DigiSec Phantom Neural* (14 Slices).
* **Dynamic Slice Allocation:** Click `+`/`-` on your 5 active holographic Program Cards—or type `/slice cloak 3` / `/slice dagger 4`—to route live processing power across Stealth, Offense, Recon, Extraction, and Defense.
* **12 Upgradable Programs (v1 → v3):** `Dagger` (`/dagger`), `Cloak` (`/cloak`), `Mask` (`/mask`), `Sniffer` (`/sniffer`), `Leech` (`/leech`), `Hive` (`/hive`), `Tunnel` (`/tunnel`), `Rainbow` (`/rainbow`), `Spoon` (`/spoon`), `Gatekeeper` (`/gatekeeper`), `Purge` (`/purge`), and `Rollback` (`/rollback`).

### Real-Time Slash-Command CLI & Hidden ICE
* **Zero-Wait Tactical Commands (with `Tab` autocomplete & `↑`/`↓` history):** Type `/help`, `/move <node>`, `/sniffer [node]`, `/dagger [node]`, `/leech [node]`, `/rainbow [node]`, `/hive [node]`, `/tunnel <node>`, `/spoon [node]`, `/gatekeeper [node]`, `/mask`, `/purge`, `/rollback`, or `/jackout` directly in the console—or click any glowing Hex node in 2D/3D to quick-cast!
* **6 Authentic ICE & SysOp Daemons:** `Icewall Barrier`, `Hangman Jammer` (suppresses Cloak), `Scorpion Malware` (poisons 2 Slices until `/purge`d), `Crow Surveillance` (+18% Trace cone unless Masked), `Euler Logic Gate` (bypass with `/spoon` or `/tunnel`), and the patrolling **`Kraken Hunter Daemon`**.
* **Trace Meter (0–100%) & `/jackout` Banking:** Siphon Dark-Web Credits (`⚡`) from Financial & Vault nodes and execute `/jackout` before Trace hits 100% to bank 100% of your loot into your persistent account.

### Encrypted Fixer Inbox & White / Grey / Black Hat Alignment (`/inbox`)
* Read 10 story & side-contract transmissions from fixers (*TheWire*, *Det. Vance*, *Dr. Rostova*, *Liberation Front*, *KRAKEN*), launch any contract as a Solo or Co-op Netrun, and choose **White Hat**, **Grey Hat**, or **Black Hat** resolutions to unlock alignment discounts and reputation ranks.

---

## 6. All 7 Playable Modes & 1-Click Friend Joining

Open `/lobby` to browse **Live Open Rooms** (1-click Join on LAN/Wi-Fi) or paste ANY 6-character Room Code into the **Universal Join Bar**:
1. **Cyber War Room (1–64P Red vs. Blue vs. Purple):** Gemini levels + Leveling + Cyberdeck + optional AI Bot commanders.
2. **Midnight Netrun (1–4P Co-op / Solo):** Pure tactical hex-grid netrunning against concealed ICE & Kraken Hunter.
3. **Server Siege (1v1 / 2v2 Asymmetric):** Defender builds Firewalls/Honeypots/ICE before Attacker races to breach the Vault.
4. **Darknet Race (2–8P FFA Botnet War):** Fast 70-node city takeover against friends & AI rival botnets.
5. **Syndicate Heists (1–4P Co-op Roles):** Scrapper, Ghost, and Overwatch multi-stage datacenter raids.
6. **Endless Horde (1–4P Co-op Survival):** Defend the 100 HP Central Server against endless APT waves & Bosses.
7. **Ghost in the Machine (1v1 Blind Scan Duel):** Scan 3× to unmask your rival's hidden hex address (vs. Friend or Kraken AI).
* Plus the 17-mission solo **Campaign Mode (*The Zero-Day War*)**, **Infamy Bounties (`/leaderboard`)**, **Terminal Themes & Procedural Web Audio Synth Packs (`/cosmetics`)**!

---

## 7. Realistic 2D Visio / 3D Textured Topologies & Asymmetric Fog-of-War

Every generated network level (Gemini AI, procedural fallback, and solo sandbox) builds a **realistic left-to-right enterprise / OT network architecture** shared 1:1 between 2D and 3D:

* **Explicit Security Zones & WAN / LAN Boundaries**:
  * **WAN / Public Internet (`203.0.113.0/24`)**: Threat Actor C2 (`a0`) → ISP Border Router (`w1`, BGP AS64512) crossing the **WAN / NAT Boundary**.
  * **Perimeter DMZ (`172.16.10.0/24 · VLAN 10`)**: Dual-homed Next-Gen Edge Firewall (`eth0 WAN 203.0.113.2 ⇄ eth1 DMZ 172.16.10.1`) and public-facing web/API/VPN services.
  * **Internal Corporate LAN (`10.20.20.0/24 · VLAN 20`)**: Core L3 Distribution Switch (`802.1Q Trunk`), Employee/Admin Workstations, App Servers, and Active Directory Domain Controllers.
  * **Restricted Core / OT Vault (`10.99.99.0/24 · VLAN 99`)**: High-security segmentation gateway, Industrial SCADA/PLCs, and the Crown Jewel Database Vault (`v0`).
* **Visio-Style 2D Technical Diagrams & Textured 3D Hardware Twin**:
  * **2D Mode (`Visio 2D Topology`)**: Drawn Visio vector computers, multi-blade rack servers, brick-wall NGFW firewalls, Cisco-style crossed-arrow routers, 24-port L3 switches, 3-tier database drums, WAN clouds, subnet swimlanes, CIDR/VLAN/Gateway headers, and cable protocol badges (`BGP 10GbE`, `HTTPS :443 / NAT`, `802.1Q Trunk`, `SMB :445`, `SQL mTLS :5432`).
  * **3D Mode (`3D Hardware Twin`)**: Procedurally textured 3D 42U server racks with drive caddies & status LEDs, glowing workstation/SCADA/Kali LCD screens, brick-wall NGFW appliances, enterprise routers/switches, SAN database arrays, industrial PLCs, raised datacenter floor tiles, and color-coded 3D zone platforms.
* **Asymmetric Tactical Fog-of-War**:
  * **Attackers (Red Team & Midnight Netrun)**: Start seeing ONLY the WAN side (`External_Attacker`, `ISP_Edge_Router`) and the public-facing `Edge_Firewall` IP (`? UNSCANNED CONTACT`). Run `/sniffer` (Recon) and breach/pivot (`/dagger`, `/move`, `/tunnel`, `/hive`) through firewalls and switches to progressively uncover the DMZ, Internal LAN, and Restricted Vault.
  * **Defenders (Blue Team & Purple Team)**: Start completely dark (**0 systems shown**, all segments in Dark Telemetry Fog, and silent Red intrusions/WAN C2 invisible) until Defenders actively go on the **Threat Hunt** (`/hunt [dmz|lan|restricted|wan]` or clicking **Hunt Subnet** on the map) to illuminate subnets, detect hidden compromises/C2 beacons, and run `/eradicate` to evict Red Team footholds & collapse forward pivots!
