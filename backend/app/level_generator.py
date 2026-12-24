import random
import re
import secrets
from typing import Any, Dict, List

from .agents import GAME_CONTEXT, agents_orchestrator

VALID_NODE_TYPES = [
    "firewall",
    "router",
    "server",
    "domain-controller",
    "database",
    "workstation",
    "plc",
    "scada",
    "iot-sensor",
    "atm",
    "kiosk",
]

VALID_LINK_TYPES = ["smb", "http", "mtls", "dns", "c2", "data"]

SECTOR_INSPIRATIONS: Dict[int, List[Dict[str, Any]]] = {
    1: [
        {
            "facility": "Zurich Quantum FinTech Clearinghouse",
            "zones": ["Edge Ingress DMZ", "Trading Operations Floor", "Settlement Vault Enclave"],
            "crown": ("HSM_Settlement_Vault", "HSM Key Vault", "database", "Hardened Linux 6.1", [5432, 8443], ["CVE-2024-3094"]),
            "flavor": "high-frequency clearing gateway and encrypted settlement keys",
        },
        {
            "facility": "Helios Biopharma mRNA Cold-Chain Lab",
            "zones": ["Partner Portal DMZ", "Genomic Compute Wing", "Cryo-Formulation Vault"],
            "crown": ("Formula_IP_Database", "mRNA Formula DB", "database", "PostgreSQL Appliance", [5432, 443], ["CVE-2024-21626"]),
            "flavor": "proprietary clinical trial datasets and cryo-sensor telemetry",
        },
        {
            "facility": "Vanguard Autonomous EV Fleet Cloud",
            "zones": ["OTA Telemetry DMZ", "Fleet Dispatch Center", "Firmware Signing Core"],
            "crown": ("OTA_Signing_Server", "Firmware Signing Server", "server", "Ubuntu 24.04 LTS", [443, 8443], ["CVE-2024-6387"]),
            "flavor": "over-the-air vehicle update pipeline and fleet identity servers",
        },
        {
            "facility": "Aegis Global Law Firm M&A Vault",
            "zones": ["Client Extranet DMZ", "Partner Workstation Wing", "Confidential Deal Archive"],
            "crown": ("Deal_Room_Database", "M&A Deal Archive", "database", "Windows Server 2022", [1433, 445], ["CVE-2024-38077"]),
            "flavor": "sealed merger filings and executive Active Directory forest",
        },
        {
            "facility": "Pacific Maritime Container Port Hub",
            "zones": ["Customs API DMZ", "Terminal Dispatch Hall", "Automated Crane Control"],
            "crown": ("Manifest_Core_DB", "Cargo Manifest DB", "database", "RHEL 9", [5432, 8080], ["CVE-2024-27198"]),
            "flavor": "smart crane scheduling and international customs manifests",
        },
        {
            "facility": "NovaMed Robotic Surgery Hospital",
            "zones": ["Patient Kiosk DMZ", "Clinical EHR Network", "Surgical Suite Control"],
            "crown": ("EHR_Patient_Vault", "Clinical EHR Vault", "database", "RHEL 9", [5432, 443], ["CVE-2024-3400"]),
            "flavor": "electronic health records and networked robotic surgical suites",
        },
        {
            "facility": "Apex Metro Retail & ATM Banking Network",
            "zones": ["Branch Kiosk DMZ", "Regional Core Switching", "Card Ledger Datacenter"],
            "crown": ("Card_Ledger_DB", "Cardholder Ledger", "database", "Oracle Linux 9", [1521, 443], ["CVE-2024-21762"]),
            "flavor": "branch ATM fleet switching and real-time card authorization",
        },
        {
            "facility": "Stratos Cloud Gaming & Anti-Cheat Core",
            "zones": ["Player Edge Ingress", "Matchmaking Cluster", "Identity & Billing Core"],
            "crown": ("Player_Identity_DC", "Identity Directory", "domain-controller", "Windows Server 2022", [88, 389, 445], ["CVE-2023-36884"]),
            "flavor": "global tournament matchmaking and anti-cheat telemetry servers",
        },
    ],
    2: [
        {
            "facility": "North Sea Offshore LNG Extraction Rig",
            "zones": ["SatLink Comms DMZ", "Process Historian Zone", "Subsea Manifold OT Deck"],
            "crown": ("Cryo_Valve_PLC", "Cryogenic Valve PLC", "plc", "Siemens S7-1500 RTOS", [102, 502], ["CVE-2024-38856"]),
            "flavor": "offshore liquefied gas pressure controllers and SCADA historians",
        },
        {
            "facility": "Shinkansen High-Speed Rail Signaling Grid",
            "zones": ["Station Kiosk DMZ", "Regional Traffic SCADA", "Track Interlocking Core"],
            "crown": ("Interlock_SCADA_01", "Track Interlock SCADA", "scada", "VxWorks 7", [502, 20000], ["CVE-2024-20353"]),
            "flavor": "automated rail switching interlocks and wayside telemetry",
        },
        {
            "facility": "Fab-9 2nm Semiconductor Cleanroom",
            "zones": ["Vendor VPN DMZ", "Lithography MES Floor", "EUV Tooling Enclave"],
            "crown": ("EUV_Litho_PLC", "EUV Lithography PLC", "plc", "Embedded Linux RT", [502, 4840], ["CVE-2024-21887"]),
            "flavor": "extreme-ultraviolet lithography recipes and cleanroom robotics",
        },
        {
            "facility": "Alpine Pumped-Hydro Dam & Turbine Grid",
            "zones": ["Utility Telemetry DMZ", "Turbine Control Room", "Spillway & HVDC Substation"],
            "crown": ("Spillway_Turbine_PLC", "Spillway Gate PLC", "plc", "Schneider Modicon OS", [502, 2404], ["CVE-2024-1709"]),
            "flavor": "hydroelectric turbine governors and high-voltage grid relays",
        },
        {
            "facility": "Metro International Airport Operations Hub",
            "zones": ["Terminal Kiosk DMZ", "Baggage & Gate Routing", "Airfield Radar Control"],
            "crown": ("Airfield_SCADA_Core", "Airfield Radar SCADA", "scada", "QNX Neutrino RTOS", [443, 20000], ["CVE-2024-3400"]),
            "flavor": "runway lighting controllers, baggage PLCs, and flight dispatch",
        },
        {
            "facility": "Solaris Municipal Desalination Plant",
            "zones": ["Remote Metering DMZ", "Chemical Dosing SCADA", "Reverse-Osmosis OT Bay"],
            "crown": ("Membrane_Dosing_PLC", "Chemical Dosing PLC", "plc", "Rockwell ControlLogix", [44818, 502], ["CVE-2023-4966"]),
            "flavor": "water salinity dosing pumps and pressure membrane sensors",
        },
        {
            "facility": "NordGrid HVDC Smart-Grid Substation",
            "zones": ["AMI Smart-Meter DMZ", "Substation Historian", "Relay Protection Vault"],
            "crown": ("Grid_Breaker_SCADA", "HVDC Breaker SCADA", "scada", "Linux RT-Preempt", [2404, 20000], ["CVE-2024-23897"]),
            "flavor": "automated load-balancing relays and regional power transformers",
        },
        {
            "facility": "BioSynth Automated Bioreactor Facility",
            "zones": ["Supply ERP DMZ", "Batch Control Floor", "Sterile Bioreactor Hall"],
            "crown": ("Thermal_Reactor_PLC", "Bioreactor Thermal PLC", "plc", "Embedded RTOS", [502, 4840], ["CVE-2024-4577"]),
            "flavor": "sterile fermentation temperature loops and automated batch QA",
        },
    ],
    3: [
        {
            "facility": "Svalbard Arctic Subsea Cable Landing Station",
            "zones": ["Coastal Fiber DMZ", "DWDM Optical Switching", "Sovereign Crypto Core"],
            "crown": ("Optical_BGP_Core", "Subsea BGP Core Router", "router", "IOS-XR Hardened", [179, 443, 830], ["CVE-2024-20399"]),
            "flavor": "transatlantic undersea optical repeaters and BGP backbone routing",
        },
        {
            "facility": "Orbital-7 LEO Satellite Telemetry Ground Array",
            "zones": ["RF Uplink Gateway", "Mission Orbit Compute", "Payload Command Vault"],
            "crown": ("Sat_Uplink_SCADA", "Orbital Uplink Control", "scada", "RTEMS SpaceOS", [443, 8443, 20000], ["CVE-2024-3400"]),
            "flavor": "low-earth-orbit constellation telemetry and encrypted RF dish steering",
        },
        {
            "facility": "Helios-X Fusion Tokamak Cryogenic Complex",
            "zones": ["Research Consortia DMZ", "Plasma Diagnostics Lab", "Magnet Cryo-Control Core"],
            "crown": ("Tokamak_Cryo_PLC", "Superconductor Cryo PLC", "plc", "EPICS RT-Linux", [5064, 502], ["CVE-2024-6387"]),
            "flavor": "magnetic confinement diagnostics and liquid-helium cooling controls",
        },
        {
            "facility": "EuroClear Post-Quantum Central Bank Core",
            "zones": ["Interbank Swift DMZ", "PQC Settlement Mesh", "Sovereign Reserve Vault"],
            "crown": ("Sovereign_Ledger_DB", "Central Reserve Vault", "database", "Hardened BSD 14", [5432, 8443], ["CVE-2024-3094"]),
            "flavor": "post-quantum interbank clearing rails and sovereign liquidity ledgers",
        },
        {
            "facility": "Atacama Deep-Space Interferometer Array",
            "zones": ["Global Science DMZ", "Correlator Supercluster", "Dish Phasing Control"],
            "crown": ("Array_Correlator_DB", "Telemetry Correlator", "database", "Rocky Linux 9 HPC", [443, 5432], ["CVE-2024-21626"]),
            "flavor": "synchronized atomic-clock dish arrays and petabyte signal storage",
        },
        {
            "facility": "Trident Autonomous Naval Shipyard Twin",
            "zones": ["Contractor Portal DMZ", "CAD Design Enclave", "Drydock Propulsion OT"],
            "crown": ("Propulsion_CAD_Vault", "Classified CAD Vault", "database", "SELinux Enforcing", [443, 5432], ["CVE-2024-21762"]),
            "flavor": "classified vessel schematics and automated drydock welding systems",
        },
        {
            "facility": "Aether National GNSS & Emergency Timing Hub",
            "zones": ["Broadcast Feed DMZ", "Atomic Timing Sync", "National Alert Core"],
            "crown": ("GNSS_Timing_Server", "Master Atomic Clock", "server", "Hardened Debian 12", [123, 443, 830], ["CVE-2024-38077"]),
            "flavor": "national precision timing distribution and emergency alert uplinks",
        },
        {
            "facility": "Meridian Transcontinental IXP Backbone",
            "zones": ["Peering Edge DMZ", "Route Reflector Cluster", "RPKI Trust Anchor Core"],
            "crown": ("RPKI_Trust_DC", "RPKI Trust Anchor", "domain-controller", "FreeBSD 14 Hardened", [179, 443, 389], ["CVE-2024-20353"]),
            "flavor": "continental BGP route reflectors and RPKI cryptographic validation",
        },
    ],
}

CODENAME_ADJECTIVES = [
    "IRON", "GLASS", "OBSIDIAN", "FROST", "CRIMSON", "COBALT", "SILENT", "SOLAR",
    "PHANTOM", "VECTOR", "APEX", "ARCTIC", "SHADOW", "NEBULA", "CIPHER", "VORTEX",
]

CODENAME_NOUNS = [
    "MIRAGE", "FJORD", "ORBIT", "HORIZON", "SPIRE", "ANCHOR", "LATTICE", "BEACON",
    "CITADEL", "PRISM", "FORGE", "PULSE", "KEYSTONE", "SPECTER", "NEXUS", "SHIELD",
]

TACTICAL_TWISTS = [
    "A legacy maintenance jump host bridges the DMZ directly to an internal switch.",
    "An unpatched web portal exposes high-privilege API tokens into the middle zone.",
    "Heavy encrypted telemetry traffic masks anomalous outbound C2 beaconing.",
    "A shadow-IT staging server shares credentials with the core directory.",
    "Segmented VLANs force multi-hop lateral pivoting before reaching the primary target.",
    "Automated IoT/OT sensors feed continuous diagnostics into the core historian.",
]

LEVEL_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {
        "operation_name": {"type": "string"},
        "facility_name": {"type": "string"},
        "mission_briefing": {"type": "string"},
        "primary_target_id": {"type": "string"},
        "red_objective": {"type": "string"},
        "blue_objective": {"type": "string"},
        "purple_objective": {"type": "string"},
        "zones": {
            "type": "array",
            "items": {"type": "string"},
        },
        "nodes": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "id": {"type": "string"},
                    "label": {"type": "string"},
                    "type": {"type": "string", "enum": VALID_NODE_TYPES},
                    "zone_index": {"type": "integer"},
                    "os": {"type": "string"},
                    "ports": {"type": "array", "items": {"type": "integer"}},
                    "cves": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["id", "label", "type", "zone_index", "os", "ports", "cves"],
            },
        },
        "links": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "source": {"type": "string"},
                    "target": {"type": "string"},
                    "type": {"type": "string", "enum": VALID_LINK_TYPES},
                },
                "required": ["source", "target", "type"],
            },
        },
        "suggested_prompts": {
            "type": "object",
            "properties": {
                "red": {"type": "array", "items": {"type": "string"}},
                "blue": {"type": "array", "items": {"type": "string"}},
                "purple": {"type": "array", "items": {"type": "string"}},
            },
            "required": ["red", "blue", "purple"],
        },
    },
    "required": [
        "operation_name",
        "facility_name",
        "mission_briefing",
        "primary_target_id",
        "red_objective",
        "blue_objective",
        "purple_objective",
        "zones",
        "nodes",
        "links",
        "suggested_prompts",
    ],
}


def _sanitize_id(raw_id: str, fallback: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_]", "_", (raw_id or "").strip())
    cleaned = re.sub(r"_+", "_", cleaned).strip("_")
    return cleaned[:28] if cleaned else fallback


def _link_metadata(src_node: Dict[str, Any], dst_node: Dict[str, Any], ltype: str) -> Dict[str, Any]:
    s_side = src_node.get("network_side", "LAN")
    d_side = dst_node.get("network_side", "LAN")
    s_type = src_node.get("type", "server")
    d_type = dst_node.get("type", "server")
    boundary = s_side != d_side

    if s_type == "attacker" or d_type == "attacker":
        return {"protocol_label": "WAN Fiber / BGP", "bandwidth": "10GbE", "boundary_crossing": boundary}
    if (s_side == "WAN" and d_side == "DMZ") or (d_side == "WAN" and s_side == "DMZ"):
        return {"protocol_label": "HTTPS :443 / NAT", "bandwidth": "10GbE", "boundary_crossing": True}
    if (s_side == "DMZ" and d_side == "LAN") or (d_side == "DMZ" and s_side == "LAN"):
        return {"protocol_label": "802.1Q Trunk / mTLS", "bandwidth": "10GbE", "boundary_crossing": True}
    if s_side == "RESTRICTED" or d_side == "RESTRICTED":
        if "plc" in (s_type, d_type) or "scada" in (s_type, d_type):
            return {"protocol_label": "Modbus/TCP :502", "bandwidth": "100MbE OT", "boundary_crossing": boundary}
        if "database" in (s_type, d_type):
            return {"protocol_label": "SQL mTLS :5432", "bandwidth": "10GbE", "boundary_crossing": boundary}
        return {"protocol_label": "Zero-Trust :8443", "bandwidth": "10GbE", "boundary_crossing": boundary}
    if ltype == "smb" or "domain-controller" in (s_type, d_type) or "workstation" in (s_type, d_type):
        return {"protocol_label": "SMB / Kerberos :445", "bandwidth": "1GbE", "boundary_crossing": boundary}
    if ltype == "dns":
        return {"protocol_label": "DNS / DoH :53", "bandwidth": "1GbE", "boundary_crossing": boundary}
    if ltype == "http":
        return {"protocol_label": "HTTPS :443", "bandwidth": "1GbE", "boundary_crossing": boundary}
    return {"protocol_label": "mTLS / VLAN Trunk", "bandwidth": "1GbE", "boundary_crossing": boundary}


def _finalize_level_geometry(raw: Dict[str, Any], tier: int, source: str) -> Dict[str, Any]:
    """
    Validate nodes/links, build realistic enterprise WAN -> DMZ -> LAN -> RESTRICTED
    segments with canonical 1:1 2D/3D spatial coordinates, dual-homed gateways,
    and initialize Midnight Protocol metadata + Asymmetric Fog-of-War.
    """
    zones_raw = raw.get("zones") or ["Perimeter DMZ", "Corporate LAN", "Restricted Vault Enclave"]
    zones = [str(z).strip()[:32] for z in zones_raw if str(z).strip()][:4]
    if len(zones) < 3:
        zones = (zones + ["Perimeter DMZ", "Corporate LAN", "Restricted Core"])[:3]

    raw_nodes = raw.get("nodes") or []
    id_map: Dict[str, str] = {}
    used_ids = {"External_Attacker", "ISP_Edge_Router"}
    zone_buckets: Dict[int, List[Dict[str, Any]]] = {i: [] for i in range(len(zones))}

    for idx, rn in enumerate(raw_nodes[:13]):
        orig_id = str(rn.get("id") or f"Node_{idx + 1}")
        if orig_id.lower() in ("external_attacker", "attacker", "threat_actor", "isp_edge_router"):
            continue
        nid = _sanitize_id(orig_id, f"Node_{idx + 1}")
        base_nid = nid
        suffix = 2
        while nid in used_ids:
            nid = f"{base_nid}_{suffix}"
            suffix += 1
        used_ids.add(nid)
        id_map[orig_id] = nid

        ntype = str(rn.get("type") or "server").lower()
        if ntype not in VALID_NODE_TYPES:
            ntype = "server"

        z_idx = rn.get("zone_index", idx % len(zones))
        try:
            z_idx = int(z_idx)
        except Exception:
            z_idx = idx % len(zones)
        z_idx = max(0, min(len(zones) - 1, z_idx))

        ports_raw = rn.get("ports") or [443]
        ports = []
        for p in ports_raw[:4]:
            try:
                pi = int(p)
                if 1 <= pi <= 65535:
                    ports.append(pi)
            except Exception:
                pass
        if not ports:
            ports = [443]

        cves_raw = rn.get("cves") or []
        cves = [str(c).strip() for c in cves_raw[:2] if str(c).strip()]

        zone_buckets[z_idx].append({
            "id": nid,
            "label": str(rn.get("label") or nid.replace("_", " "))[:26],
            "type": ntype,
            "zone_index": z_idx,
            "building": zones[z_idx],
            "os": str(rn.get("os") or "Linux 6.1")[:28],
            "ports": ports,
            "cves": cves,
        })

    # Ensure every internal zone has at least 1 node and >= 6 total internal nodes
    total_internal = sum(len(b) for b in zone_buckets.values())
    if total_internal < 6:
        return generate_procedural_fallback_level(tier)

    # Guarantee Zone 0 (DMZ) leads with a dual-homed Edge Firewall and Zone 1 (LAN) leads with Core Switch/Router
    z0_fw_idx = next((i for i, n in enumerate(zone_buckets[0]) if n["type"] == "firewall"), None)
    if z0_fw_idx is not None:
        fw_item = zone_buckets[0].pop(z0_fw_idx)
        zone_buckets[0].insert(0, fw_item)
    else:
        zone_buckets[0].insert(0, {
            "id": "Edge_Firewall",
            "label": "Edge Firewall (NAT)",
            "type": "firewall",
            "zone_index": 0,
            "building": zones[0],
            "os": "PAN-OS 11 NGFW",
            "ports": [80, 443, 8443],
            "cves": ["CVE-2024-3400"],
        })
        used_ids.add("Edge_Firewall")

    z1_sw_idx = next(
        (i for i, n in enumerate(zone_buckets[1]) if n["type"] in ("router", "firewall") or "switch" in n["label"].lower()),
        None,
    )
    if z1_sw_idx is not None:
        sw_item = zone_buckets[1].pop(z1_sw_idx)
        zone_buckets[1].insert(0, sw_item)
    else:
        zone_buckets[1].insert(0, {
            "id": "Core_Switch_01",
            "label": "Core L3 Switch",
            "type": "router",
            "zone_index": 1,
            "building": zones[1],
            "os": "Cisco NX-OS 10",
            "ports": [22, 161, 445],
            "cves": [],
        })
        used_ids.add("Core_Switch_01")

    # Build canonical Left-to-Right Segments & unified 2D/3D floor coordinates
    wan_public_prefix = "203.0.113"
    attacker_pub_ip = f"185.{random.randint(10, 220)}.{random.randint(1, 250)}.{random.randint(2, 250)}"

    # Canonical X spans (units in 3D meters; mapped linearly to 2D Visio SVG coordinates!)
    # WAN: x=-62..-36, DMZ: x=-26..-2, LAN: x=+8..+32, (OPS: +42..+66), RESTRICTED: last span
    n_internal = len(zones)
    seg_width = 24.0
    seg_gap = 10.0

    segments: List[Dict[str, Any]] = [{
        "id": "seg_wan",
        "name": "WAN / Public Internet",
        "side": "WAN",
        "trust": "Untrusted Public WAN",
        "cidr": f"{wan_public_prefix}.0/24",
        "vlan": None,
        "gateway": f"{wan_public_prefix}.1",
        "x_min": -62.0,
        "x_max": -38.0,
        "z_min": -18.0,
        "z_max": 18.0,
        "boundary_label": "WAN / NAT BOUNDARY",
    }]

    attacker_node: Dict[str, Any] = {
        "id": "External_Attacker",
        "label": "Threat Actor C2",
        "type": "attacker",
        "status": "clean",
        "building": "WAN / Public Internet",
        "network_side": "WAN",
        "segment_id": "seg_wan",
        "ip": attacker_pub_ip,
        "wan_ip": attacker_pub_ip,
        "subnet": "0.0.0.0/0 (Public Internet)",
        "gateway": f"{wan_public_prefix}.1",
        "vlan": None,
        "mac": "02:42:ac:11:00:01",
        "interfaces": [f"tun0 (WAN): {attacker_pub_ip}"],
        "os": "Kali Offensive C2",
        "ports": [443, 8443],
        "cves": [],
        "position": {"x": -56.0, "y": 0.0, "z": 0.0},
        "diagram_pos": {"x": -56.0, "y": 0.0},
    }

    isp_router_node: Dict[str, Any] = {
        "id": "ISP_Edge_Router",
        "label": "ISP Border Router",
        "type": "router",
        "status": "monitored",
        "building": "WAN / Public Internet",
        "network_side": "WAN",
        "segment_id": "seg_wan",
        "ip": f"{wan_public_prefix}.1",
        "wan_ip": f"{wan_public_prefix}.1",
        "subnet": f"{wan_public_prefix}.0/24",
        "gateway": f"{wan_public_prefix}.1",
        "vlan": None,
        "mac": "00:1b:54:c2:01:01",
        "interfaces": [f"xe-0/0/0 (BGP AS64512): {wan_public_prefix}.1/24", f"xe-0/0/1 (Customer Hand-off): {wan_public_prefix}.2/30"],
        "os": "Cisco IOS-XR 7.9",
        "ports": [179, 443],
        "cves": [],
        "position": {"x": -43.0, "y": 0.0, "z": 0.0},
        "diagram_pos": {"x": -43.0, "y": 0.0},
    }

    final_nodes: List[Dict[str, Any]] = [attacker_node, isp_router_node]
    zone_gateways: Dict[int, str] = {}
    zone_node_ids: Dict[int, List[str]] = {}

    for z_idx in range(n_internal):
        bucket = zone_buckets[z_idx]
        if not bucket:
            continue

        x_min = -28.0 + z_idx * (seg_width + seg_gap)
        x_max = x_min + seg_width

        if z_idx == 0:
            seg_id = "seg_dmz"
            side = "DMZ"
            trust = "Semi-Trusted DMZ"
            cidr_prefix = "172.16.10"
            vlan = 10
            b_label = "DMZ / INTERNAL TRUNK"
        elif z_idx == n_internal - 1:
            seg_id = "seg_restricted"
            side = "RESTRICTED"
            trust = "High-Security Zero-Trust Core"
            cidr_prefix = "10.99.99"
            vlan = 99
            b_label = None
        elif z_idx == 1:
            seg_id = "seg_lan"
            side = "LAN"
            trust = "Trusted Corporate LAN"
            cidr_prefix = "10.20.20"
            vlan = 20
            b_label = "ZERO-TRUST SEGMENT WALL"
        else:
            seg_id = "seg_ops"
            side = "LAN"
            trust = "Operations Subnet LAN"
            cidr_prefix = "10.20.30"
            vlan = 30
            b_label = "ZERO-TRUST SEGMENT WALL"

        cidr = f"{cidr_prefix}.0/24"
        gw_ip = f"{cidr_prefix}.1"

        segments.append({
            "id": seg_id,
            "name": zones[z_idx],
            "side": side,
            "trust": trust,
            "cidr": cidr,
            "vlan": vlan,
            "gateway": gw_ip,
            "x_min": x_min,
            "x_max": x_max,
            "z_min": -18.0,
            "z_max": 18.0,
            "boundary_label": b_label,
        })

        zone_node_ids[z_idx] = []
        gw_node = bucket[0]
        leaf_nodes = bucket[1:]

        # Place gateway node cleanly on the left ingress edge of its segment
        gw_x = x_min + 5.5 if leaf_nodes else (x_min + x_max) / 2.0
        gw_z = 0.0
        if z_idx == 0:
            gw_ifaces = [f"eth0 (WAN): {wan_public_prefix}.2/24", f"eth1 (DMZ VLAN 10): {gw_ip}/24"]
            gw_wan_ip = f"{wan_public_prefix}.2"
        elif z_idx == 1:
            gw_ifaces = [f"gi0/1 (DMZ Trunk): 172.16.10.254/24", f"vlan{vlan} (LAN): {gw_ip}/24"]
            gw_wan_ip = None
        else:
            gw_ifaces = [f"eth0 (Uplink): 10.20.{20 if z_idx == 2 else 30}.254", f"vlan{vlan} ({side}): {gw_ip}/24"]
            gw_wan_ip = None

        gw_final: Dict[str, Any] = {
            "id": gw_node["id"],
            "label": gw_node["label"],
            "type": gw_node["type"],
            "status": "monitored" if z_idx == 0 else "clean",
            "building": zones[z_idx],
            "network_side": side,
            "segment_id": seg_id,
            "ip": gw_ip,
            "wan_ip": gw_wan_ip,
            "vlan": vlan,
            "subnet": cidr,
            "gateway": gw_ip,
            "mac": f"00:50:56:{vlan:02x}:00:01",
            "interfaces": gw_ifaces,
            "os": gw_node["os"],
            "ports": gw_node["ports"],
            "cves": gw_node["cves"],
            "position": {"x": round(gw_x, 1), "y": 0.0, "z": round(gw_z, 1)},
            "diagram_pos": {"x": round(gw_x, 1), "y": round(gw_z, 1)},
        }
        final_nodes.append(gw_final)
        zone_gateways[z_idx] = gw_node["id"]
        zone_node_ids[z_idx].append(gw_node["id"])

        # Fan remaining hosts neatly along Z on the right half of the segment
        l_count = len(leaf_nodes)
        leaf_x = x_max - 6.0
        for i, node in enumerate(leaf_nodes):
            if l_count == 1:
                lz = 0.0
            else:
                span = min(28.0, (l_count - 1) * 10.5)
                lz = -span / 2.0 + i * (span / max(1, l_count - 1))
            host_ip = f"{cidr_prefix}.{10 + i}"
            final_node = {
                "id": node["id"],
                "label": node["label"],
                "type": node["type"],
                "status": "clean",
                "building": zones[z_idx],
                "network_side": side,
                "segment_id": seg_id,
                "ip": host_ip,
                "wan_ip": None,
                "vlan": vlan,
                "subnet": cidr,
                "gateway": gw_ip,
                "mac": f"00:50:56:{vlan:02x}:00:{10 + i:02x}",
                "interfaces": [f"eth0 (VLAN {vlan}): {host_ip}/24"],
                "os": node["os"],
                "ports": node["ports"],
                "cves": node["cves"],
                "position": {"x": round(leaf_x, 1), "y": 0.0, "z": round(lz, 1)},
                "diagram_pos": {"x": round(leaf_x, 1), "y": round(lz, 1)},
            }
            final_nodes.append(final_node)
            zone_node_ids[z_idx].append(node["id"])

    node_by_id = {n["id"]: n for n in final_nodes}
    seg_order = {s["id"]: i for i, s in enumerate(segments)}
    final_links: List[Dict[str, Any]] = []
    seen_edges = set()

    def add_link(src: str, dst: str, ltype: str = "mtls", allow_skip: bool = False):
        if src == dst or src not in node_by_id or dst not in node_by_id:
            return
        # Enforce realistic tier boundaries: prevent cables skipping directly past intermediate segments
        s_ord = seg_order.get(node_by_id[src].get("segment_id", ""), 0)
        d_ord = seg_order.get(node_by_id[dst].get("segment_id", ""), 0)
        if not allow_skip and abs(s_ord - d_ord) > 1:
            return
        key = tuple(sorted((src, dst)))
        if key in seen_edges:
            return
        seen_edges.add(key)
        clean_type = ltype if ltype in VALID_LINK_TYPES else "mtls"
        meta = _link_metadata(node_by_id[src], node_by_id[dst], clean_type)
        final_links.append({
            "source": src,
            "target": dst,
            "type": clean_type,
            **meta,
        })

    # Realistic WAN Ingress Chain: External_Attacker -> ISP_Edge_Router -> Zone 0 Edge Firewall
    first_zone_keys = sorted(zone_gateways.keys())
    entry_fw_id = zone_gateways[first_zone_keys[0]]
    add_link("External_Attacker", "ISP_Edge_Router", "c2")
    add_link("ISP_Edge_Router", entry_fw_id, "http")

    # Add raw valid links (respecting adjacent-segment realistic routing)
    for rl in (raw.get("links") or []):
        s_raw = str(rl.get("source") or "")
        t_raw = str(rl.get("target") or "")
        src = id_map.get(s_raw, s_raw)
        dst = id_map.get(t_raw, t_raw)
        if "External_Attacker" in (src, dst) or "ISP_Edge_Router" in (src, dst):
            continue
        add_link(src, dst, str(rl.get("type") or "mtls").lower())

    # Guarantee realistic star/tree wiring within each subnet and clean inter-zone trunk uplinks
    for idx_pos, z_a in enumerate(first_zone_keys):
        gw_a = zone_gateways[z_a]
        for host_id in zone_node_ids[z_a][1:]:
            htype = node_by_id[host_id]["type"]
            ltype = "smb" if htype in ("workstation", "domain-controller") else ("http" if z_a == 0 else "data")
            add_link(gw_a, host_id, ltype)
        if idx_pos < len(first_zone_keys) - 1:
            z_b = first_zone_keys[idx_pos + 1]
            gw_b = zone_gateways[z_b]
            # Connect previous zone's gateway (or DMZ/LAN bridge server) into next zone's gateway
            bridge_src = zone_node_ids[z_a][1] if len(zone_node_ids[z_a]) > 1 and z_a == 0 else gw_a
            add_link(bridge_src, gw_b, "mtls")
            if bridge_src != gw_a:
                add_link(gw_a, gw_b, "mtls")

    # Resolve primary target (always in deepest restricted zone!)
    raw_target = str(raw.get("primary_target_id") or "")
    target_id = id_map.get(raw_target, raw_target)
    if target_id not in node_by_id or target_id in ("External_Attacker", "ISP_Edge_Router", entry_fw_id):
        deepest_zone = first_zone_keys[-1]
        target_id = zone_node_ids[deepest_zone][-1]
    target_node = node_by_id[target_id]

    # Validate suggested prompts (3 per team — tuned for Recon/Pivot & Threat Hunt/Eradicate)
    raw_prompts = raw.get("suggested_prompts") or {}
    entry_node = node_by_id[entry_fw_id]
    mid_node = node_by_id[zone_gateways[first_zone_keys[min(1, len(first_zone_keys) - 1)]]]

    def ensure_prompts(team_key: str, defaults: List[str]) -> List[str]:
        items = [str(p).strip() for p in (raw_prompts.get(team_key) or []) if str(p).strip()]
        return items[:3] if len(items) >= 2 else defaults

    suggested_prompts = {
        "red": ensure_prompts("red", [
            f"Run external recon (/sniffer) on WAN perimeter {entry_node['id']} to discover DMZ services (MITRE T1595)",
            f"Breach DMZ perimeter and pivot laterally into LAN via {mid_node['id']} (MITRE T1021)",
            f"Map Restricted Vault VLAN 99 and compromise {target_node['id']} ({target_node['label']}) (MITRE T1003)",
        ]),
        "blue": ensure_prompts("blue", [
            f"Launch active Threat Hunt (/hunt dmz) across Perimeter DMZ VLAN 10 to detect unauthorized implants (D3-PSA)",
            f"Sweep Internal Corporate LAN (/hunt lan) for lateral movement and C2 beacons (D3-NT)",
            f"Eradicate discovered attacker footholds (/eradicate) and harden {target_node['id']} firewall ACLs (D3-NI)",
        ]),
        "purple": ensure_prompts("purple", [
            f"Hunt Perimeter DMZ (/hunt dmz) and deploy Sigma rules catching WAN-to-DMZ exploits (D3-NTF)",
            f"Sweep Internal LAN (/hunt lan) to expose covert pivots and ship YARA implant signatures (D3-PSA)",
            f"Audit Restricted Core VLAN 99 (/hunt restricted) and eradicate persistence targeting {target_node['id']}",
        ]),
    }

    level = {
        "seed": secrets.token_hex(3).upper(),
        "source": source,
        "scenario_tier": tier,
        "operation_name": str(raw.get("operation_name") or f"OPERATION {random.choice(CODENAME_ADJECTIVES)} {random.choice(CODENAME_NOUNS)}").upper()[:48],
        "facility_name": str(raw.get("facility_name") or "Simulated Cyber Facility")[:64],
        "mission_briefing": str(raw.get("mission_briefing") or "Multi-team cyber defense simulation.")[:280],
        "primary_target_id": target_node["id"],
        "primary_target_label": target_node["label"],
        "red_objective": str(raw.get("red_objective") or f"Recon WAN perimeter {entry_node['label']}, pivot through DMZ & LAN, and compromise {target_node['label']}.").strip()[:180],
        "blue_objective": str(raw.get("blue_objective") or f"Go on the Threat Hunt (/hunt) to expose covert intrusions across DMZ/LAN/Vault and eradicate attackers.").strip()[:180],
        "purple_objective": str(raw.get("purple_objective") or f"Hunt hidden implants (/hunt), ship Sigma & YARA detections, and eradicate persistence before {target_node['label']} falls.").strip()[:180],
        "suggested_prompts": suggested_prompts,
        "segments": segments,
        "nodes": final_nodes,
        "links": final_links,
    }
    from .midnight_protocol import decorate_level_with_midnight_metadata
    from .fog_of_war import init_fog_state
    decorate_level_with_midnight_metadata(level, tier)
    return init_fog_state(level)


def generate_procedural_fallback_level(tier: int) -> Dict[str, Any]:
    """Instant (<1ms) randomized combinatorial generator so no two matches are identical even offline."""
    tier_clamped = max(1, min(3, int(tier or 1)))
    theme = random.choice(SECTOR_INSPIRATIONS[tier_clamped])
    op_name = f"OPERATION {random.choice(CODENAME_ADJECTIVES)} {random.choice(CODENAME_NOUNS)}"
    twist = random.choice(TACTICAL_TWISTS)
    zones = list(theme["zones"])
    if random.random() < 0.35:
        zones.append(random.choice(["Backup Telemetry Wing", "R&D Sandbox Enclave", "Out-of-Band Mgmt"]))

    # Randomize 9 to 12 internal nodes tailored to the facility tier
    dmz_pool = [
        ("Edge_Firewall", "Edge Firewall", "firewall", "PAN-OS 11", [80, 443], ["CVE-2024-3400"]),
        ("Ingress_Router", "Ingress Router", "router", "IOS-XE 17", [179, 443], ["CVE-2023-20198"]),
        ("API_Gateway", "Public API Gateway", "server", "Nginx / Ubuntu 22.04", [80, 443, 8443], ["CVE-2024-21762"]),
        ("Remote_VPN_Hub", "Remote VPN Hub", "server", "Pulse Appliance", [443, 1194], ["CVE-2024-21887"]),
        ("Lobby_Kiosk_01", "Visitor Kiosk", "kiosk", "Windows IoT", [443, 3389], []),
        ("Partner_DNS", "External DNS Relay", "server", "BIND 9 / Debian", [53, 443], []),
    ]
    mid_pool = [
        ("Core_Switch_01", "Core Switch", "router", "NX-OS 10", [445, 22], []),
        ("AD_Identity_DC", "Identity Domain Ctrl", "domain-controller", "Windows Server 2022", [88, 389, 445], ["CVE-2024-38077"]),
        ("Ops_Workstation_A", "Admin Workstation A", "workstation", "Windows 11 Ent", [445, 5985], []),
        ("Ops_Workstation_B", "Analyst Workstation B", "workstation", "Windows 11 Ent", [445, 3389], []),
        ("Jump_Bastion", "Maintenance Bastion", "server", "Ubuntu 24.04", [22, 443], ["CVE-2024-6387"]),
        ("Telemetry_Sensor", "IoT Telemetry Bus", "iot-sensor", "Embedded Linux", [1883, 443], []),
        ("Historian_Server", "Ops Historian", "server", "RHEL 9", [443, 5432], ["CVE-2024-27198"]),
    ]
    ot_pool = [
        ("Field_SCADA_01", "Primary SCADA HMI", "scada", "Windows Server LTSC", [502, 20000], ["CVE-2024-1709"]),
        ("Safety_PLC_02", "Safety Interlock PLC", "plc", "Embedded RTOS", [502, 102], ["CVE-2024-38856"]),
        ("Sensor_Mesh_01", "Telemetry Sensor Array", "iot-sensor", "Zephyr RTOS", [1883, 5683], []),
        ("Backup_Vault_DB", "Replica Archive DB", "database", "PostgreSQL 16", [5432], []),
        ("ATM_Switch_01", "Branch ATM Switch", "atm", "Hardened Linux", [443, 8583], []),
    ]

    dmz_pick = [dmz_pool[0]] + random.sample(dmz_pool[1:], k=random.randint(2, 3))
    mid_pick = [mid_pool[0], mid_pool[1]] + random.sample(mid_pool[2:], k=random.randint(2, 3))
    deep_pick = random.sample(ot_pool, k=random.randint(2, 3))

    crown_id, crown_label, crown_type, crown_os, crown_ports, crown_cves = theme["crown"]

    nodes = []
    for nid, lbl, ntype, os_name, ports, cves in dmz_pick:
        nodes.append({"id": nid, "label": lbl, "type": ntype, "zone_index": 0, "os": os_name, "ports": ports, "cves": cves})
    for nid, lbl, ntype, os_name, ports, cves in mid_pick:
        nodes.append({"id": nid, "label": lbl, "type": ntype, "zone_index": 1, "os": os_name, "ports": ports, "cves": cves})
    for idx_d, (nid, lbl, ntype, os_name, ports, cves) in enumerate(deep_pick):
        z_target = 2 if len(zones) == 3 else (2 if idx_d == 0 else 3)
        nodes.append({"id": nid, "label": lbl, "type": ntype, "zone_index": z_target, "os": os_name, "ports": ports, "cves": cves})
    nodes.append({
        "id": crown_id,
        "label": crown_label,
        "type": crown_type,
        "zone_index": len(zones) - 1,
        "os": crown_os,
        "ports": crown_ports,
        "cves": crown_cves,
    })

    # Build varied cross-zone links
    links = []
    for n in dmz_pick[1:]:
        links.append({"source": dmz_pick[0][0], "target": n[0], "type": random.choice(["http", "mtls", "dns"])})
    links.append({"source": dmz_pick[1][0], "target": mid_pick[0][0], "type": "mtls"})
    if len(dmz_pick) > 2:
        links.append({"source": dmz_pick[2][0], "target": mid_pick[0][0], "type": random.choice(["http", "dns"])})
    for n in mid_pick[1:]:
        links.append({"source": mid_pick[0][0], "target": n[0], "type": "smb" if n[2] in ("workstation", "domain-controller") else "data"})
    links.append({"source": mid_pick[1][0], "target": deep_pick[0][0], "type": "mtls"})
    for n in deep_pick[1:]:
        links.append({"source": deep_pick[0][0], "target": n[0], "type": "data"})
    links.append({"source": deep_pick[0][0], "target": crown_id, "type": "mtls"})
    links.append({"source": mid_pick[-1][0], "target": crown_id, "type": random.choice(["smb", "data", "mtls"])})

    raw = {
        "operation_name": op_name,
        "facility_name": theme["facility"],
        "mission_briefing": f"Simulated engagement targeting {theme['facility']} ({theme['flavor']}). {twist}",
        "primary_target_id": crown_id,
        "red_objective": f"Traverse {zones[0]} and pivot through {mid_pick[1][1]} to compromise {crown_label}.",
        "blue_objective": f"Defend {dmz_pick[0][1]}, isolate lateral pivoting, and keep {crown_label} clean.",
        "purple_objective": f"Synthesize live Sigma & YARA rules detecting intrusion paths toward {crown_label}.",
        "zones": zones,
        "nodes": nodes,
        "links": links,
    }
    return _finalize_level_geometry(raw, tier_clamped, source="procedural")


async def generate_gemini_level(tier: int) -> Dict[str, Any]:
    """Ask Gemini to procedurally invent a unique level, network topology, mission, and team prompts."""
    tier_clamped = max(1, min(3, int(tier or 1)))
    if not agents_orchestrator._get_client():
        return generate_procedural_fallback_level(tier_clamped)

    seed_hex = secrets.token_hex(4).upper()
    inspiration = random.choice(SECTOR_INSPIRATIONS[tier_clamped])
    twist = random.choice(TACTICAL_TWISTS)
    zone_count = random.choice([2, 3, 3, 4])
    node_count = random.randint(9, 13)
    tier_label = {
        1: "Tier 1 Corporate / Commercial Espionage",
        2: "Tier 2 Critical Infrastructure & OT/ICS",
        3: "Tier 3 Geopolitical / Space / Quantum Backbone",
    }[tier_clamped]

    prompt = (
        f"{GAME_CONTEXT}"
        f"You are the procedural level designer for a multiplayer cybersecurity tabletop video game. "
        f"Random Seed: {seed_hex}. Scenario Difficulty: {tier_label}. "
        f"Creative Inspiration (invent a brand-new original facility & operation codename inspired by this sector, "
        f"not a generic corporate network): {inspiration['facility']} ({inspiration['flavor']}). "
        f"Tactical Twist to weave into the network layout & mission briefing: {twist} "
        f"Generate EXACTLY {zone_count} distinct building/zone names in 'zones' (ordered from Zone 0 perimeter DMZ "
        f"to Zone {zone_count - 1} high-value core vault) and {node_count} distinct facility nodes in 'nodes' "
        f"(do NOT include an attacker node; it is added automatically). "
        f"Use concise alphanumeric_underscore IDs (e.g. 'Edge_FW_01', 'Cryo_PLC_02') and realistic OS, ports, and "
        f"0-2 illustrative CVEs on key targets. Include connected 'links' bridging Zone 0 -> ... -> Zone {zone_count - 1}. "
        f"Pick one crown-jewel node in the final zone as 'primary_target_id'. "
        f"Provide 3 concise, high-impact starter prompts each in suggested_prompts.red, suggested_prompts.blue, and "
        f"suggested_prompts.purple that explicitly reference the node IDs you created for this level."
    )

    try:
        raw = await agents_orchestrator.generate_structured_json(prompt, LEVEL_SCHEMA)
        level = _finalize_level_geometry(raw, tier_clamped, source="gemini")
        print(
            f"[LevelGen] Gemini generated '{level['operation_name']}' @ {level['facility_name']} "
            f"({len(level['nodes'])} nodes, {len(level['links'])} links, target={level['primary_target_id']})",
            flush=True,
        )
        return level
    except Exception as err:
        print(f"[LevelGen] Gemini level generation failed ({err}) — using randomized procedural level", flush=True)
        return generate_procedural_fallback_level(tier_clamped)
