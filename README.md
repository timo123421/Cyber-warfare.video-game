# 🌐 Project Vision: 3D Cyber Threat Simulation & Digital Twin Platform

## Executive Summary
This project aims to build a fully automated, visually stunning 3D cyber-attack simulation platform. It bridges the gap between complex network engineering and high-end data visualization (comparable to CrowdStrike's interface). The platform will allow users to generate, visualize, and analyze realistic cyber-attacks on massive corporate and industrial infrastructures using AI-driven threat agents.

## 🏢 1. Dynamic Simulation Environments
The platform will support the automated creation of massive, realistic infrastructure environments, including:
* **Large-Scale Corporate Networks:** Automated generation of complex Active Directory (AD) forests, extensive user databases, and multi-layered subnet architectures.
* **Critical Infrastructure (IoT/OT):** Specialized templates for simulating highly sensitive environments:
    * 🛢️ Oil Refineries (SCADA/ICS systems)
    * ✈️ Airports (Flight control and passenger data networks)
    * 🚆 Train Networks (Signaling and logistics networks)
    * 🏦 Banks (High-security financial mainframes and branch networks)

## 🤖 2. Automated Scenario & Attack Creation
* **AI Attack Agents:** Red team AI agents that autonomously execute attacks, utilizing real-world CVEs, lateral movement, and privilege escalation techniques.
* **Unified Kill Chain Mapping:** A visual representation of the attack lifecycle, mapping precisely which users, hosts, and subnets are compromised at any given moment.

## 📊 3. High-Fidelity Visualization (2D & 3D)
* **3D Building & Server Views:** X-ray style 3D visualizations of entire facilities (e.g., an office building or data center), allowing users to zoom into specific server racks or endpoints.
* **Animated Data Flows:** Real-time, paced animations showing network traffic, malicious payloads, and beaconing flowing across physical and logical data lines. 
* **Interactive 2D Topologies:** A toggleable 2D network map for technical deep dives into routing, firewall rules, and node statuses.

## 📈 4. Telemetry & Statistics Dashboard
A comprehensive analytics page detailing the simulation's outcomes:
* **Host Status:** Real-time ratios of secured vs. compromised hosts.
* **Vulnerability Tracking:** Detailed logs of which CVEs were exploited to breach specific nodes.
* **Attack Chain Forensics:** Step-by-step breakdowns of the attacker's path from initial access to objective completion.

---

## Implementation Details

### What has been implemented:
- **Three.js Integration:** Added `three` and `@types/three` dependencies to support 3D visualizations.
- **3D Network Graph:** Implemented a 3D view mode in the `NetworkGraphComponent` using `Three.js` and `OrbitControls`.
- **Dynamic Scenarios:** Added support for different scenarios (`corporate`, `refinery`, `bank`, `airport`, `train_network`) in the `SimulationService`.
- **Unified Kill Chain:** Added a `killChain` signal to track the progress of the attack lifecycle.
- **Statistics Dashboard:** Created a `StatisticsComponent` to display real-time metrics, top exploited CVEs, and the Unified Kill Chain progress.
- **Animated Data Flows:** Implemented animated data flows in both 2D and 3D views to visualize network traffic and attacks.
- **Scenario Selector:** Added a dropdown in the dashboard header to switch between different simulation scenarios.

### Future Enhancements:
- Expand the AI agent capabilities for more complex and realistic attack simulations.
- Add more detailed 3D models for different node types (e.g., servers, PLCs, ATMs).
- Implement interactive elements in the 3D view (e.g., clicking on a node to view its details).
- Enhance the statistics dashboard with more granular data and historical trends.
