"""
Server-authoritative Asymmetric Fog-of-War engine for CyberTwin // Midnight Protocol.

- Attacker perspective (Red Team, Midnight Netrun, Siege Attacker):
  Starts seeing ONLY the WAN side (External_Attacker + ISP_Edge_Router, both scanned)
  plus the public-facing Edge Firewall contact (discovered, internals masked).
  Every internal DMZ server, Corporate LAN workstation/DC, and Restricted Core Vault
  stays hidden until discovered via Recon (/sniffer) and Hacking/Pivoting (/dagger,
  /move, /tunnel, /hive, /rainbow, /leech, or Red AI ticks).

- Defender perspective (Blue Team, Purple Team, Siege Defender, Endless Horde):
  Starts with NOTHING shown (0 nodes visible, all segments shrouded in Dark Telemetry,
  and silent Red compromises/operators/WAN C2 completely hidden) until Defenders
  actively go on the Threat Hunt (/hunt, /sniffer, zone sweep clicks, or Blue/Purple
  prompts) to illuminate segments, uncover hidden compromises/implants, and Eradicate
  (/eradicate, /gatekeeper, /purge) attackers from compromised systems.
"""

from __future__ import annotations

import copy
from typing import Any, Dict, List, Optional, Set


def _build_adj(level: Dict[str, Any]) -> Dict[str, List[str]]:
    adj: Dict[str, List[str]] = {n["id"]: [] for n in (level.get("nodes") or [])}
    for lk in level.get("links") or []:
        s = lk["source"] if isinstance(lk["source"], str) else lk["source"].get("id")
        t = lk["target"] if isinstance(lk["target"], str) else lk["target"].get("id")
        if s in adj and t in adj:
            if t not in adj[s]:
                adj[s].append(t)
            if s not in adj[t]:
                adj[t].append(s)
    return adj


def _shortest_path(adj: Dict[str, List[str]], start: str, goal: str) -> List[str]:
    if start == goal:
        return [start]
    visited = {start}
    queue: List[List[str]] = [[start]]
    while queue:
        path = queue.pop(0)
        curr = path[-1]
        for nb in adj.get(curr, []):
            if nb == goal:
                return path + [nb]
            if nb not in visited:
                visited.add(nb)
                queue.append(path + [nb])
    return []


def _unique_list(items: List[str]) -> List[str]:
    seen: Set[str] = set()
    out: List[str] = []
    for x in items:
        if x and x not in seen:
            seen.add(x)
            out.append(x)
    return out


def init_fog_state(level: Dict[str, Any]) -> Dict[str, Any]:
    """Initialize asymmetric Fog-of-War tracking on a freshly generated level."""
    nodes = level.get("nodes") or []
    adj = _build_adj(level)

    wan_ids = [
        n["id"]
        for n in nodes
        if n.get("network_side") == "WAN"
        or n.get("segment_id") == "seg_wan"
        or n.get("type") == "attacker"
        or n.get("id") == "ISP_Edge_Router"
    ]
    if not wan_ids and nodes:
        wan_ids = [nodes[0]["id"]]

    # Public-facing perimeter firewall/gateway touching the WAN border
    perimeter_contacts: List[str] = []
    for wid in wan_ids:
        for nb in adj.get(wid, []):
            if nb not in wan_ids and nb not in perimeter_contacts:
                perimeter_contacts.append(nb)
    if not perimeter_contacts:
        fw = next((n["id"] for n in nodes if n.get("type") == "firewall"), None)
        if fw:
            perimeter_contacts.append(fw)

    level["fog_state"] = {
        "wan_anchor_ids": list(wan_ids),
        "attacker_discovered": _unique_list(wan_ids + perimeter_contacts),
        "attacker_scanned": _unique_list(wan_ids),
        "attacker_pivots": _unique_list(wan_ids),
        # Defenders start completely blind until they go on the Threat Hunt
        "defender_swept_segments": [],
        "defender_discovered": [],
        "defender_scanned": [],
        "defender_detected_threats": [],
    }
    return level


def ensure_fog_state(level: Dict[str, Any]) -> Dict[str, Any]:
    if not level.get("fog_state"):
        init_fog_state(level)
    return level["fog_state"]


def reveal_attacker_recon(level: Dict[str, Any], target_id: str, radius: int = 1) -> List[str]:
    """
    Attacker runs /sniffer on `target_id`.
    Marks `target_id` as scanned and discovers connected neighbors within `radius` hops.
    Returns list of newly discovered node IDs.
    """
    fog = ensure_fog_state(level)
    adj = _build_adj(level)
    if target_id not in adj:
        return []

    disc: Set[str] = set(fog["attacker_discovered"])
    scanned: Set[str] = set(fog["attacker_scanned"])
    before = set(disc)

    disc.add(target_id)
    scanned.add(target_id)

    queue: List[tuple[str, int]] = [(target_id, 0)]
    visited: Set[str] = {target_id}
    while queue:
        curr, dist = queue.pop(0)
        if dist >= radius:
            continue
        for nb in adj.get(curr, []):
            disc.add(nb)
            if radius >= 2 and dist == 0:
                scanned.add(nb)
            if nb not in visited:
                visited.add(nb)
                queue.append((nb, dist + 1))

    fog["attacker_discovered"] = _unique_list(list(fog["attacker_discovered"]) + sorted(disc - before))
    fog["attacker_scanned"] = _unique_list(list(fog["attacker_scanned"]) + sorted(scanned))
    return sorted(disc - before)


def establish_attacker_pivot(level: Dict[str, Any], node_id: str) -> List[str]:
    """
    Attacker compromises or moves onto `node_id`, anchoring a pivot foothold
    and exposing all 1-hop neighbor hosts & cables behind it.
    Returns newly discovered node IDs.
    """
    fog = ensure_fog_state(level)
    adj = _build_adj(level)
    if node_id not in adj:
        return []

    before: Set[str] = set(fog["attacker_discovered"])
    new_disc: List[str] = []

    if node_id not in fog["attacker_pivots"]:
        fog["attacker_pivots"].append(node_id)
    if node_id not in fog["attacker_scanned"]:
        fog["attacker_scanned"].append(node_id)
    if node_id not in before:
        fog["attacker_discovered"].append(node_id)
        new_disc.append(node_id)

    for nb in adj.get(node_id, []):
        if nb not in before and nb not in new_disc:
            fog["attacker_discovered"].append(nb)
            new_disc.append(nb)

    return new_disc


def recompute_attacker_visibility(level: Dict[str, Any]) -> None:
    """
    Recompute attacker_discovered after a Defender eradicates a pivot foothold:
    keeps WAN anchors, remaining active pivots, and 1-hop neighbors of remaining pivots
    plus already-scanned nodes that are still adjacent to a pivot.
    """
    fog = ensure_fog_state(level)
    adj = _build_adj(level)
    wan_anchors = set(fog.get("wan_anchor_ids") or [])
    pivots = set(fog.get("attacker_pivots") or []) | wan_anchors

    keep_disc: Set[str] = set(pivots)
    for pid in pivots:
        for nb in adj.get(pid, []):
            keep_disc.add(nb)

    # Also preserve scanned nodes still reachable within 1 hop of a pivot
    keep_scanned = {nid for nid in fog.get("attacker_scanned", []) if nid in keep_disc} | wan_anchors
    fog["attacker_pivots"] = _unique_list(list(pivots))
    fog["attacker_discovered"] = _unique_list(sorted(keep_disc))
    fog["attacker_scanned"] = _unique_list(sorted(keep_scanned))


def pick_next_attacker_frontier(level: Dict[str, Any], from_node_id: Optional[str] = None) -> Optional[str]:
    """
    Choose the best discovered frontier node to scan/pivot next (for auto-target /sniffer
    or Red AI ticks so progression flows realistically WAN -> DMZ -> LAN -> Vault).
    """
    fog = ensure_fog_state(level)
    adj = _build_adj(level)
    disc = list(fog.get("attacker_discovered") or [])
    scanned = set(fog.get("attacker_scanned") or [])
    pivots = set(fog.get("attacker_pivots") or [])
    target_goal = level.get("primary_target_id") or level.get("vault_node_id")

    # 1. Prefer discovered nodes that are NOT scanned yet (closest to primary_target_id)
    unscanned = [nid for nid in disc if nid not in scanned]
    if unscanned:
        if target_goal:
            unscanned.sort(key=lambda nid: len(_shortest_path(adj, nid, target_goal)) or 99)
        return unscanned[0]

    # 2. Otherwise prefer discovered nodes that are NOT pivots yet and border undiscovered hosts
    unpivoted = [nid for nid in disc if nid not in pivots]
    if unpivoted:
        unpivoted.sort(
            key=lambda nid: (
                -sum(1 for nb in adj.get(nid, []) if nb not in disc),
                len(_shortest_path(adj, nid, target_goal)) if target_goal else 99,
            )
        )
        return unpivoted[0]

    # 3. Fallback: primary target if discovered, or deepest discovered node
    if target_goal and target_goal in disc:
        return target_goal
    return disc[-1] if disc else from_node_id


def defender_hunt_segment_or_node(level: Dict[str, Any], token: Optional[str] = None) -> Dict[str, Any]:
    """
    Defender goes on the Threat Hunt across a segment or node.
    - Sweeps & illuminates all hosts in that segment (or next unswept segment if token is None).
    - Inspects every swept host for hidden Red Team compromises, implants, or active pivots.
    - If perimeter compromise is uncovered, traces C2 back to the WAN origin (ISP Router & C2).
    """
    fog = ensure_fog_state(level)
    nodes = level.get("nodes") or []
    segments = level.get("segments") or []
    node_map = {n["id"]: n for n in nodes}
    adj = _build_adj(level)

    swept_segs: List[str] = list(fog.get("defender_swept_segments") or [])
    disc: Set[str] = set(fog.get("defender_discovered") or [])
    scanned: Set[str] = set(fog.get("defender_scanned") or [])
    detected: Set[str] = set(fog.get("defender_detected_threats") or [])
    pivots: Set[str] = set(fog.get("attacker_pivots") or [])
    wan_anchors: Set[str] = set(fog.get("wan_anchor_ids") or [])

    target_seg: Optional[Dict[str, Any]] = None
    explicit_node: Optional[Dict[str, Any]] = None

    if token:
        q = token.strip().lower()
        # Match segment by id, side, or name
        for seg in segments:
            if (
                q == str(seg.get("id", "")).lower()
                or q == str(seg.get("side", "")).lower()
                or q in str(seg.get("name", "")).lower()
                or q == str(seg.get("id", "")).lower().replace("seg_", "")
            ):
                target_seg = seg
                break
        if not target_seg:
            # Match specific node
            for n in nodes:
                if (
                    n["id"].lower() == q
                    or str(n.get("mp_code", "")).lower() == q
                    or q in n["id"].lower()
                    or q in str(n.get("label", "")).lower()
                ):
                    explicit_node = n
                    seg_id = n.get("segment_id")
                    target_seg = next((s for s in segments if s.get("id") == seg_id), None)
                    break

    if not target_seg and segments:
        # Auto-pick next unswept segment in realistic SOC hunt order: DMZ -> LAN -> OPS -> RESTRICTED -> WAN
        priority = {"DMZ": 0, "LAN": 1, "RESTRICTED": 2, "WAN": 3}
        unswept = [s for s in segments if s["id"] not in swept_segs]
        if unswept:
            unswept.sort(key=lambda s: priority.get(str(s.get("side", "LAN")), 1))
            target_seg = unswept[0]
        else:
            # All segments already swept — re-sweep the segment containing an undetected threat, or DMZ
            for seg in segments:
                seg_nodes = [n for n in nodes if n.get("segment_id") == seg["id"]]
                if any(
                    (n.get("status") == "infected" or (n["id"] in pivots and n["id"] not in wan_anchors))
                    and n["id"] not in detected
                    for n in seg_nodes
                ):
                    target_seg = seg
                    break
            if not target_seg:
                target_seg = segments[min(1, len(segments) - 1)]

    seg_id = target_seg["id"] if target_seg else None
    seg_name = target_seg["name"] if target_seg else "Facility Network"
    seg_cidr = target_seg.get("cidr", "") if target_seg else ""

    if seg_id and seg_id not in swept_segs:
        swept_segs.append(seg_id)

    swept_nodes: List[Dict[str, Any]] = []
    for n in nodes:
        if (seg_id and n.get("segment_id") == seg_id) or (explicit_node and n["id"] == explicit_node["id"]):
            swept_nodes.append(n)
    if explicit_node:
        for nb_id in adj.get(explicit_node["id"], []):
            nb = node_map.get(nb_id)
            if nb and nb not in swept_nodes and nb.get("network_side") != "WAN":
                swept_nodes.append(nb)

    newly_illuminated: List[str] = []
    newly_detected: List[str] = []
    all_detected_in_sweep: List[str] = []
    trace_to_wan = False

    for n in swept_nodes:
        nid = n["id"]
        if nid not in disc:
            disc.add(nid)
            newly_illuminated.append(nid)
        scanned.add(nid)

        has_red_op = any(o.get("team") == "red" for o in (n.get("operators_here") or []))
        is_compromised = (
            n.get("status") == "infected"
            or (nid in pivots and nid not in wan_anchors)
            or (has_red_op and nid not in wan_anchors)
            or (nid in wan_anchors and seg_id == "seg_wan")
        )
        if is_compromised:
            all_detected_in_sweep.append(nid)
            if nid not in detected:
                detected.add(nid)
                newly_detected.append(nid)
            if n.get("network_side") == "DMZ" or any(nb in wan_anchors for nb in adj.get(nid, [])):
                trace_to_wan = True

    # Tracing an uncovered perimeter intrusion reveals the external WAN attacker C2 origin!
    if trace_to_wan:
        for wid in wan_anchors:
            if wid not in disc:
                disc.add(wid)
                newly_illuminated.append(wid)
            scanned.add(wid)
            if node_map.get(wid, {}).get("type") == "attacker":
                if wid not in detected:
                    detected.add(wid)
                    newly_detected.append(wid)
        if "seg_wan" not in swept_segs and any(s.get("id") == "seg_wan" for s in segments):
            swept_segs.append("seg_wan")

    fog["defender_swept_segments"] = _unique_list(swept_segs)
    fog["defender_discovered"] = _unique_list(sorted(disc))
    fog["defender_scanned"] = _unique_list(sorted(scanned))
    fog["defender_detected_threats"] = _unique_list(sorted(detected))

    return {
        "segment_id": seg_id,
        "segment_name": seg_name,
        "segment_cidr": seg_cidr,
        "swept_count": len(swept_nodes),
        "newly_illuminated": newly_illuminated,
        "newly_detected": newly_detected,
        "detected_in_sweep": all_detected_in_sweep,
        "traced_to_wan": trace_to_wan,
        "total_detected": len(fog["defender_detected_threats"]),
    }


def defender_eradicate_node(
    level: Dict[str, Any],
    target_id: Optional[str] = None,
    armor_boost: int = 45,
    operators: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Defender eradicates adversary implants & hardens `target_id` (or auto-selects the
    highest-priority detected internal threat).
    - Cleanses host (`status = 'monitored'`) and adds Gatekeeper firewall armor.
    - Removes `target_id` from `attacker_pivots` & `defender_detected_threats`.
    - Pushes any Red operator standing on `target_id` back toward WAN and recomputes
      Red's Fog-of-War visibility!
    """
    fog = ensure_fog_state(level)
    nodes = level.get("nodes") or []
    node_map = {n["id"]: n for n in nodes}
    adj = _build_adj(level)
    wan_anchors = set(fog.get("wan_anchor_ids") or [])

    detected = list(fog.get("defender_detected_threats") or [])
    pivots = list(fog.get("attacker_pivots") or [])

    if not target_id or target_id not in node_map:
        # Prefer an internal detected threat over WAN External_Attacker
        internal_threats = [nid for nid in detected if nid not in wan_anchors]
        target_id = internal_threats[0] if internal_threats else None

    if not target_id or target_id not in node_map:
        return {
            "ok": False,
            "eradicated": False,
            "reason": "No detected compromises to eradicate yet — run /hunt to sweep subnets first!",
        }

    node = node_map[target_id]
    if target_id in wan_anchors:
        # Can't wipe External_Attacker on the internet, instead block its inbound gateway
        edge_fw = next((nb for nb in adj.get(target_id, []) if nb not in wan_anchors), None)
        if edge_fw:
            target_id = edge_fw
            node = node_map[target_id]

    # Ensure host & its segment are marked discovered for defenders
    if target_id not in fog["defender_discovered"]:
        fog["defender_discovered"].append(target_id)
    if target_id not in fog["defender_scanned"]:
        fog["defender_scanned"].append(target_id)
    seg_id = node.get("segment_id")
    if seg_id and seg_id not in fog["defender_swept_segments"]:
        fog["defender_swept_segments"].append(seg_id)

    was_threat = (
        node.get("status") == "infected"
        or target_id in detected
        or (target_id in pivots and target_id not in wan_anchors)
    )

    # Cleanse & fortify host
    node["status"] = "monitored"
    existing_ice = node.get("ice")
    if existing_ice and existing_ice.get("hp", 0) > 0:
        existing_ice["hp"] = min(140, int(existing_ice["hp"]) + armor_boost)
        existing_ice["max_hp"] = max(int(existing_ice["max_hp"]), int(existing_ice["hp"]))
        existing_ice["concealed"] = False
    else:
        node["ice"] = {"type": "icewall", "hp": armor_boost, "max_hp": armor_boost, "concealed": False}

    # Remove from detected threats & evict Red pivot
    fog["defender_detected_threats"] = [nid for nid in fog["defender_detected_threats"] if nid != target_id]
    evicted_pivot = False
    if target_id in fog["attacker_pivots"] and target_id not in wan_anchors:
        fog["attacker_pivots"] = [nid for nid in fog["attacker_pivots"] if nid != target_id]
        evicted_pivot = True

    # Eject any Red operator currently perched on the eradicated node one hop back toward WAN
    ejected_ops: List[str] = []
    entry_id = level.get("entry_node_id") or (list(wan_anchors)[0] if wan_anchors else target_id)
    for op in operators or []:
        if op.get("team") == "red" and op.get("node_id") == target_id:
            path = _shortest_path(adj, target_id, entry_id)
            fallback_node = path[1] if len(path) > 1 else entry_id
            op["node_id"] = fallback_node
            ejected_ops.append(op.get("callsign", "RED"))

    if evicted_pivot or ejected_ops:
        recompute_attacker_visibility(level)

    return {
        "ok": True,
        "eradicated": was_threat,
        "target_id": target_id,
        "evicted_pivot": evicted_pivot,
        "ejected_operators": ejected_ops,
        "armor_hp": node["ice"]["hp"],
        "remaining_threats": len([nid for nid in fog["defender_detected_threats"] if nid not in wan_anchors]),
    }


def project_level_for_role(
    level: Optional[Dict[str, Any]],
    viewer_role: str = "full",
    match_status: str = "active",
) -> Optional[Dict[str, Any]]:
    """
    Return a deep-copied, role-filtered projection of `level` so hidden nodes, IPs,
    CVEs, and un-hunted threats are NEVER leaked over HTTP or WebSocket!
    """
    if not level:
        return level

    fog = ensure_fog_state(level)
    out = copy.deepcopy(level)
    all_nodes: List[Dict[str, Any]] = out.get("nodes") or []
    all_links: List[Dict[str, Any]] = out.get("links") or []
    segments: List[Dict[str, Any]] = out.get("segments") or []

    effective_role = "full" if match_status == "finished" else viewer_role
    att_disc = set(fog.get("attacker_discovered") or [])
    att_scan = set(fog.get("attacker_scanned") or [])
    att_pivots = set(fog.get("attacker_pivots") or [])
    def_swept = set(fog.get("defender_swept_segments") or [])
    def_disc = set(fog.get("defender_discovered") or [])
    def_threats = set(fog.get("defender_detected_threats") or [])
    wan_anchors = set(fog.get("wan_anchor_ids") or [])

    if effective_role == "attacker":
        vis_nodes: List[Dict[str, Any]] = []
        for n in all_nodes:
            nid = n["id"]
            if nid not in att_disc:
                continue
            is_scanned = nid in att_scan
            n["fog_visibility"] = "scanned" if is_scanned else "discovered"
            n["is_pivot"] = nid in att_pivots
            # Hide Defender operators unless scanned
            n["operators_here"] = [
                o for o in (n.get("operators_here") or [])
                if o.get("team") == "red" or is_scanned
            ]
            if not is_scanned:
                # Mask internal host fingerprint until Attacker runs /sniffer!
                n["os"] = "Unfingerprinted Host (Run /sniffer)"
                n["cves"] = []
                n["ports"] = [443] if n.get("network_side") in ("WAN", "DMZ") else []
                n["credits_pool"] = 0
                n["cipher_lock"] = 0
                n["data_payload"] = False
                if n.get("ice") and n["ice"].get("hp", 0) > 0:
                    n["ice"] = {"type": "unknown", "hp": 1, "max_hp": 1, "concealed": True}
            vis_nodes.append(n)
        vis_ids = {n["id"] for n in vis_nodes}
        vis_links = [
            lk for lk in all_links
            if (lk["source"] if isinstance(lk["source"], str) else lk["source"].get("id")) in vis_ids
            and (lk["target"] if isinstance(lk["target"], str) else lk["target"].get("id")) in vis_ids
        ]

    elif effective_role == "defender":
        vis_nodes = []
        for n in all_nodes:
            nid = n["id"]
            if nid not in def_disc:
                continue
            n["fog_visibility"] = "scanned"
            is_detected_threat = nid in def_threats
            n["threat_detected"] = is_detected_threat
            # Never leak silent Red compromise or Red operators unless Threat Hunt uncovered them!
            if n.get("status") == "infected" and not is_detected_threat:
                n["status"] = "clean"
            n["operators_here"] = [
                o for o in (n.get("operators_here") or [])
                if o.get("team") in ("blue", "purple") or is_detected_threat
            ]
            n["kraken_here"] = False
            vis_nodes.append(n)
        vis_ids = {n["id"] for n in vis_nodes}
        vis_links = [
            lk for lk in all_links
            if (lk["source"] if isinstance(lk["source"], str) else lk["source"].get("id")) in vis_ids
            and (lk["target"] if isinstance(lk["target"], str) else lk["target"].get("id")) in vis_ids
        ]
    else:
        # Full visibility (Finished match post-mortem or Solo Sandbox)
        vis_nodes = all_nodes
        for n in vis_nodes:
            n["fog_visibility"] = "scanned"
            n["is_pivot"] = n["id"] in att_pivots
            n["threat_detected"] = n["id"] in def_threats or n.get("status") == "infected"
        vis_ids = {n["id"] for n in vis_nodes}
        vis_links = all_links

    # Annotate segments with per-viewer shroud & threat counts
    for seg in segments:
        sid = seg["id"]
        seg_all = [n for n in all_nodes if n.get("segment_id") == sid]
        seg_vis = [n for n in vis_nodes if n.get("segment_id") == sid]
        seg["total_count"] = len(seg_all)
        seg["visible_count"] = len(seg_vis)
        if effective_role == "defender":
            seg["swept"] = sid in def_swept
            seg["is_shrouded"] = sid not in def_swept and len(seg_vis) == 0
            seg["threats_found"] = sum(1 for n in seg_vis if n["id"] in def_threats)
        elif effective_role == "attacker":
            seg["swept"] = len(seg_vis) > 0
            seg["is_shrouded"] = len(seg_vis) == 0
            seg["threats_found"] = 0
        else:
            seg["swept"] = True
            seg["is_shrouded"] = False
            seg["threats_found"] = sum(1 for n in seg_all if n.get("status") == "infected")

    out["nodes"] = vis_nodes
    out["links"] = vis_links
    out["segments"] = segments
    out["fog_meta"] = {
        "viewer_role": effective_role,
        "discovered_nodes": len(vis_nodes),
        "total_nodes": len(all_nodes),
        "pivots_count": len([p for p in att_pivots if p not in wan_anchors]),
        "swept_segments": len(def_swept) if effective_role == "defender" else sum(1 for s in segments if not s.get("is_shrouded")),
        "total_segments": len(segments),
        "detected_threats": len([t for t in def_threats if t not in wan_anchors]) if effective_role == "defender" else 0,
    }
    # Strip raw fog_state from non-full projections so DevTools cannot inspect hidden IDs
    if effective_role != "full":
        out.pop("fog_state", None)
    return out
