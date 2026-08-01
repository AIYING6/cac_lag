"""Convert LAG ClusterSnapshot → CAC battlefield WebSocket payload (subset)."""

from __future__ import annotations

import math
from copy import deepcopy
from typing import Any, Dict, List, Optional

from envs.JSBSim.systems.cluster_control.mission_profiles import friendly_coalition_for_preset


def json_safe_float(value: Any, default: float = 0.0) -> float:
    """Coerce to JSON-serializable float (NaN/Inf → default)."""
    try:
        out = float(value)
    except (TypeError, ValueError):
        return float(default)
    return out if math.isfinite(out) else float(default)


def _sanitize_float_tree(value: Any) -> Any:
    """Recursively replace NaN/Inf floats so json.dumps never raises."""
    if isinstance(value, float):
        return json_safe_float(value)
    if isinstance(value, dict):
        return {k: _sanitize_float_tree(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_sanitize_float_tree(v) for v in value]
    if isinstance(value, tuple):
        return [_sanitize_float_tree(v) for v in value]
    return value


def _coalition_from_agent(agent: Dict[str, Any]) -> str:
    color = str(agent.get("color", "")).lower()
    uid = str(agent.get("uid", ""))
    if color == "red":
        return "red"
    if color == "blue":
        return "blue"
    return "blue" if uid.startswith("B") else "red"


def normalize_cluster_phase(phase: Optional[str]) -> str:
    """Map LAG cluster phase names to CAC frontend ClusterTaskPhase."""
    raw = str(phase or "patrol").strip().lower()
    if raw == "complete":
        return "completed"
    return raw


def merge_mission_geometry(defaults: Dict[str, Any], override: Dict[str, Any]) -> Dict[str, Any]:
    """Keep search patrol/gap/identify defaults; apply Web bbox search_area + coverage overrides."""
    merged = deepcopy(defaults)
    if "search_area" in override:
        merged["search_area"] = {**(merged.get("search_area") or {}), **override["search_area"]}
    if "coverage" in override:
        merged["coverage"] = {**(merged.get("coverage") or {}), **override["coverage"]}
    for key in ("patrol", "gap_replan", "identify"):
        if key in override:
            if key == "patrol" and isinstance(override[key], dict):
                merged[key] = {**(merged.get(key) or {}), **override[key]}
            else:
                merged[key] = override[key]
    return merged


def merge_search_session_overlay(base: Dict[str, Any], task: Dict[str, Any]) -> Dict[str, Any]:
    """Merge default_search_overlay with task-specific overlay without clobbering search stack."""
    merged = {**base, **task}
    base_mg = base.get("mission_geometry")
    task_mg = task.get("mission_geometry")
    if isinstance(base_mg, dict) and isinstance(task_mg, dict):
        merged["mission_geometry"] = merge_mission_geometry(base_mg, task_mg)
    elif isinstance(base_mg, dict):
        merged["mission_geometry"] = deepcopy(base_mg)
    for key in (
        "search_sensor_stack",
        "recognition_enabled",
        "mission_lifecycle",
        "max_steps",
        "action_high_level_weight",
    ):
        if key in base and key not in task:
            merged[key] = base[key]
    return merged


def _adaptation_from_metrics(
    metrics: Dict[str, Any],
    *,
    formation_locked: bool = False,
    formation_events: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Expose cluster adaptation counters for search decision-mode observability."""
    events = formation_events if isinstance(formation_events, list) else []
    recent = [
        {
            "type": str(item.get("type") or ""),
            "reason": str(item.get("reason") or ""),
            "step": int(item.get("step") or 0),
            "source": item.get("source"),
            "created": item.get("created"),
            "merged": item.get("merged"),
        }
        for item in events[-8:]
        if isinstance(item, dict)
    ]
    return {
        "formation_locked": bool(formation_locked),
        "gap_ratio": round(float(metrics.get("gap_ratio") or 0.0), 4),
        "gap_cells": int(metrics.get("gap_cells") or 0),
        "formation_splits": int(metrics.get("formation_splits") or 0),
        "formation_merges": int(metrics.get("formation_merges") or 0),
        "adaptation_events": int(metrics.get("adaptation_events") or 0),
        "replan_count": int(metrics.get("replan_count") or 0),
        "recent_formation_events": recent,
    }


def _search_progress_from_metrics(
    metrics: Dict[str, Any],
    cells: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    coverage = float(metrics.get("coverage") or 0.0)
    threshold = float(metrics.get("coverage_threshold") or 0.85)
    total_cells = 0
    covered_cells = 0
    if cells:
        total_cells = len(cells)
        covered_cells = sum(1 for cell in cells if cell.get("covered"))
    return {
        "enabled": True,
        "coverage_ratio": round(coverage, 4),
        "coverage_percent": round(coverage * 100.0, 1),
        "covered_cells": covered_cells,
        "total_cells": total_cells,
        "target_ratio": threshold,
        "target_met": bool(metrics.get("objectives_met")) or coverage >= threshold,
    }


def normalize_mission_progress(
    progress: Optional[Dict[str, Any]],
    metrics: Dict[str, Any],
    cells: Optional[List[Dict[str, Any]]] = None,
    *,
    formation_locked: bool = False,
    formation_events: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Ensure search progress panel fields exist for Web UI."""
    adaptation = _adaptation_from_metrics(
        metrics,
        formation_locked=formation_locked,
        formation_events=formation_events,
    )
    if not isinstance(progress, dict) or not progress:
        return {
            "search": _search_progress_from_metrics(metrics, cells),
            "targets_identified": metrics.get("targets_identified"),
            "targets_required": metrics.get("targets_required"),
            "objectives_met": metrics.get("objectives_met"),
            "mission_complete": metrics.get("mission_complete"),
            "mission_success": metrics.get("mission_success"),
            "rtb_progress": float(metrics["rtb_progress"]) if metrics.get("rtb_progress") is not None else None,
            "adaptation": adaptation,
        }
    normalized = dict(progress)
    search = dict(normalized.get("search") or {})
    if not search.get("enabled"):
        fallback = _search_progress_from_metrics(metrics, cells)
        if fallback["coverage_percent"] or metrics.get("coverage") is not None:
            search = {**fallback, **{k: v for k, v in search.items() if v is not None}}
        elif metrics:
            search.setdefault("enabled", True)
    normalized["search"] = search
    for key in ("targets_identified", "targets_required", "objectives_met"):
        if key not in normalized and key in metrics:
            normalized[key] = metrics[key]
    if "rtb_progress" not in normalized and metrics.get("rtb_progress") is not None:
        normalized["rtb_progress"] = float(metrics["rtb_progress"])
    if metrics.get("mission_complete") is not None:
        normalized["mission_complete"] = bool(metrics["mission_complete"])
    existing_adaptation = normalized.get("adaptation")
    if isinstance(existing_adaptation, dict):
        normalized["adaptation"] = {**adaptation, **{k: v for k, v in existing_adaptation.items() if v is not None}}
    else:
        normalized["adaptation"] = adaptation
    return normalized


def _sensor_status_for_agent(uid: str, sensors: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not isinstance(sensors, dict):
        return None
    block = sensors.get(uid)
    if not isinstance(block, dict):
        return None
    range_m = block.get("detection_range_m")
    if range_m is None or not float(range_m) > 0:
        return None
    radar_raw = block.get("radar") if isinstance(block.get("radar"), dict) else {}
    mode = str(radar_raw.get("mode", "search")).lower()
    if mode.endswith("_mode"):
        mode = mode[:-5]
    contact_uids: list[str] = []
    contacts = list(radar_raw.get("contacts") or block.get("contacts") or [])
    for contact in contacts:
        if isinstance(contact, dict) and contact.get("target_uid"):
            contact_uids.append(str(contact["target_uid"]))
    tracked = [str(uid) for uid in (radar_raw.get("tracked_uids") or []) if uid]
    return {
        "radar": {
            "mode": mode or "search",
            "range": json_safe_float(range_m),
            "azimuth_fov": json_safe_float(block.get("azimuth_fov_deg") or 75.0),
            "elevation_fov": json_safe_float(block.get("elevation_fov_deg") or 35.0),
            "azimuth": json_safe_float(radar_raw.get("scan_azimuth_deg") or 0.0),
            "detected_targets": int(block.get("active_air_tracks") or len(contact_uids) or 0),
            # Prefer live FOV contacts over stale track table for identify UI.
            "tracked_target_ids": contact_uids or tracked,
            "contacts": contacts,
        }
    }


def _extract_agent_uid(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, dict):
        uid = value.get("uid")
        return str(uid) if uid else None
    text = str(value).strip()
    return text or None


def _dedupe_member_ids(member_ids: List[str]) -> List[str]:
    seen: set[str] = set()
    ordered: List[str] = []
    for uid in member_ids:
        if not uid or uid in seen:
            continue
        seen.add(uid)
        ordered.append(uid)
    return ordered


def _formation_entry_members(entry: Dict[str, Any]) -> tuple[Optional[str], List[str]]:
    leader_id = _extract_agent_uid(entry.get("leader_uid") or entry.get("leader"))
    member_ids: List[str] = []
    if leader_id:
        member_ids.append(leader_id)

    wingmen_raw = entry.get("wingmen_uids")
    if wingmen_raw is None:
        wingmen_raw = entry.get("wingmen") or []
    if isinstance(wingmen_raw, list):
        for item in wingmen_raw:
            uid = _extract_agent_uid(item)
            if uid:
                member_ids.append(uid)

    return leader_id, _dedupe_member_ids(member_ids)


def _agent_color_lookup(snapshot: Dict[str, Any]) -> Dict[str, str]:
    lookup: Dict[str, str] = {}
    for agent in snapshot.get("agents") or []:
        if not isinstance(agent, dict):
            continue
        uid = agent.get("uid")
        if uid:
            lookup[str(uid)] = str(agent.get("color", "")).lower()
    return lookup


def _formation_matches_friendly(
    formation_id: str,
    entry: Dict[str, Any],
    friendly: str,
    agent_colors: Dict[str, str],
) -> bool:
    leader, _ = _formation_entry_members(entry)
    if leader:
        color = agent_colors.get(leader, "")
        if color:
            return color == friendly
    fid = str(formation_id).lower()
    prefix = "red" if friendly == "red" else "blue"
    return fid == prefix or fid.startswith(f"{prefix}_")


def _friendly_formations_from_agents(snapshot: Dict[str, Any], preset: Optional[str]) -> List[Dict[str, Any]]:
    friendly = friendly_coalition_for_preset(preset)
    lookup = _formation_lookup(snapshot)
    groups: Dict[str, List[str]] = {}
    for agent in snapshot.get("agents") or []:
        if not isinstance(agent, dict) or not agent.get("alive", True):
            continue
        if str(agent.get("color", "")).lower() != friendly:
            continue
        fid = str(agent.get("formation_id") or "").strip()
        uid = str(agent.get("uid") or "").strip()
        if not fid or not uid:
            continue
        bucket = groups.setdefault(fid, [])
        if uid not in bucket:
            bucket.append(uid)

    result: List[Dict[str, Any]] = []
    for fid, member_ids in groups.items():
        meta = lookup.get(fid, {})
        leader_id = _extract_agent_uid(meta.get("leader_id"))
        if not leader_id or leader_id not in member_ids:
            leader_id = member_ids[0]
        result.append(
            {
                "formation_id": fid,
                "formation_type": str(meta.get("formation_type") or "wedge"),
                "leader_id": leader_id,
                "member_ids": list(member_ids),
            }
        )
    return result


def _formation_member_stats(formations: List[Dict[str, Any]]) -> tuple[int, int]:
    total = 0
    unique: set[str] = set()
    for group in formations:
        members = group.get("member_ids") or []
        total += len(members)
        unique.update(str(uid) for uid in members if uid)
    return total, len(unique)


def _friendly_agent_count(snapshot: Dict[str, Any], preset: Optional[str]) -> int:
    friendly = friendly_coalition_for_preset(preset)
    count = 0
    for agent in snapshot.get("agents") or []:
        if not isinstance(agent, dict) or not agent.get("alive", True):
            continue
        if str(agent.get("color", "")).lower() == friendly:
            count += 1
    return count


def _friendly_formations_from_snapshot(snapshot: Dict[str, Any], preset: Optional[str]) -> List[Dict[str, Any]]:
    formations = snapshot.get("formation_store") or snapshot.get("formations")
    friendly = friendly_coalition_for_preset(preset)
    agent_colors = _agent_color_lookup(snapshot)
    from_store: List[Dict[str, Any]] = []
    if isinstance(formations, dict):
        for fid, entry in formations.items():
            if not isinstance(entry, dict):
                continue
            if not _formation_matches_friendly(str(fid), entry, friendly, agent_colors):
                continue
            leader_id, member_ids = _formation_entry_members(entry)
            from_store.append({
                "formation_id": str(fid),
                "formation_type": str(entry.get("formation_type") or "wedge"),
                "leader_id": leader_id,
                "member_ids": member_ids,
            })

    from_agents = _friendly_formations_from_agents(snapshot, preset)
    if not from_store:
        return from_agents

    total_members, unique_members = _formation_member_stats(from_store)
    friendly_count = _friendly_agent_count(snapshot, preset)
    if from_agents and len(from_agents) != len(from_store):
        return from_agents
    if (
        from_agents
        and friendly_count > 0
        and (total_members > friendly_count or unique_members < total_members)
    ):
        return from_agents
    return from_store


def _formation_lookup(snapshot: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
    """Map formation_id → {leader_id, formation_type, member_ids}."""
    lookup: Dict[str, Dict[str, Any]] = {}
    formations = snapshot.get("formation_store") or snapshot.get("formations")
    if not isinstance(formations, dict):
        return lookup
    for fid, entry in formations.items():
        if not isinstance(entry, dict):
            continue
        leader_id, member_ids = _formation_entry_members(entry)
        lookup[str(fid)] = {
            "leader_id": leader_id,
            "formation_type": str(entry.get("formation_type") or "wedge"),
            "member_ids": member_ids,
        }
    return lookup


def comm_links_from_snapshot(snapshot: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Build intra-formation comm_links for battlefield map rendering."""
    agents = snapshot.get("agents") or []
    if not isinstance(agents, list):
        return []

    alive_by_uid: Dict[str, Dict[str, Any]] = {}
    for agent in agents:
        if not isinstance(agent, dict):
            continue
        uid = str(agent.get("uid") or "")
        if not uid or not agent.get("alive", True):
            continue
        alive_by_uid[uid] = agent

    if not alive_by_uid:
        return []

    comm_network = snapshot.get("comm_network") if isinstance(snapshot.get("comm_network"), dict) else {}
    links: List[Dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()

    def _append_link(uid_a: str, uid_b: str, *, signal_quality: float, latency: float) -> None:
        key = tuple(sorted((uid_a, uid_b)))
        if key in seen:
            return
        seen.add(key)
        links.append(
            {
                "from_id": uid_a,
                "to_id": uid_b,
                "link_type": "data",
                "signal_quality": max(0.25, min(float(signal_quality), 1.0)),
                "bandwidth": 1000,
                "latency": int(max(0.0, latency)),
            }
        )

    def _same_formation(uid_a: str, uid_b: str) -> bool:
        agent_a = alive_by_uid.get(uid_a) or {}
        agent_b = alive_by_uid.get(uid_b) or {}
        color_a = str(agent_a.get("color", "")).lower()
        color_b = str(agent_b.get("color", "")).lower()
        if color_a != color_b:
            return False
        fid_a = agent_a.get("formation_id")
        fid_b = agent_b.get("formation_id")
        return bool(fid_a and fid_b and str(fid_a) == str(fid_b))

    for uid, entry in comm_network.items():
        uid = str(uid)
        if uid not in alive_by_uid:
            continue
        if not isinstance(entry, dict):
            continue
        if str(entry.get("link_state", "up")) == "down":
            continue
        packet_loss = float(entry.get("packet_loss") or 0.0)
        signal_quality = max(0.25, 1.0 - packet_loss)
        latency = float(entry.get("latency_ms") or 50.0)
        partners = entry.get("partners_reachable") or entry.get("mesh_reachable") or []
        for partner in partners:
            partner = str(partner)
            if partner not in alive_by_uid or partner == uid:
                continue
            if not _same_formation(uid, partner):
                continue
            _append_link(uid, partner, signal_quality=signal_quality, latency=latency)

    if not links:
        uids = sorted(alive_by_uid.keys())
        for i, uid_a in enumerate(uids):
            for uid_b in uids[i + 1 :]:
                if not _same_formation(uid_a, uid_b):
                    continue
                _append_link(uid_a, uid_b, signal_quality=0.85, latency=50.0)

    return links


def comm_messages_from_snapshot(snapshot: Dict[str, Any], *, limit: int = 200) -> List[Dict[str, Any]]:
    """Flatten snapshot comm_messages into CAC-compatible battlefield message rows."""
    raw = snapshot.get("comm_messages")
    if not isinstance(raw, dict):
        return []

    rows: List[Dict[str, Any]] = []
    sim_time = float(snapshot.get("sim_time") or 0.0)
    for owner_uid, messages in raw.items():
        if not isinstance(messages, list):
            continue
        for index, message in enumerate(messages):
            if not isinstance(message, dict):
                continue
            msg_type = str(message.get("type") or "UNKNOWN")
            priority = str(message.get("priority") or "normal").lower()
            rows.append(
                {
                    "id": str(message.get("msg_id") or f"{owner_uid}:{index}"),
                    "timestamp": float(message.get("timestamp_s") or sim_time),
                    "from_aircraft": str(message.get("source_uid") or owner_uid),
                    "to_aircraft": str(message.get("dest_uid") or ""),
                    "category": str(message.get("category") or "system"),
                    "type": msg_type,
                    "content": msg_type.replace("_", " ").title(),
                    "status": str(message.get("status") or "success"),
                    "priority": priority if priority in ("low", "normal", "high", "urgent") else "normal",
                    "requires_ack": bool(message.get("requires_ack", False)),
                    "acknowledged": bool(message.get("acknowledged", True)),
                    "direction": str(message.get("direction") or "out"),
                }
            )
    rows.sort(key=lambda item: float(item.get("timestamp") or 0.0), reverse=True)
    return rows[: max(1, int(limit))]


def _resolve_agent_geodetic(
    agent: Dict[str, Any],
    *,
    geo_origin: Optional[Dict[str, Any]] = None,
) -> Optional[tuple[float, float, float]]:
    """Resolve lon/lat/alt; fall back to NEU position when geodetic is invalid."""
    geodetic = agent.get("geodetic")
    position = agent.get("position")
    origin = geo_origin or {}
    lon0 = json_safe_float(origin.get("lon"), 120.0)
    lat0 = json_safe_float(origin.get("lat"), 60.0)
    alt0 = json_safe_float(origin.get("alt"), 0.0)

    lon: Optional[float] = None
    lat: Optional[float] = None
    alt = 0.0
    if isinstance(geodetic, list) and len(geodetic) >= 2:
        try:
            g_lon = float(geodetic[0])
            g_lat = float(geodetic[1])
        except (TypeError, ValueError):
            g_lon = g_lat = float("nan")
        if math.isfinite(g_lon) and math.isfinite(g_lat) and not (abs(g_lon) < 0.01 and abs(g_lat) < 0.01):
            lon = json_safe_float(g_lon)
            lat = json_safe_float(g_lat)
            alt = json_safe_float(geodetic[2] if len(geodetic) > 2 else 0.0)

    if (lon is None or lat is None) and isinstance(position, list) and len(position) >= 3:
        try:
            north = float(position[0])
            east = float(position[1])
            up = float(position[2])
        except (TypeError, ValueError):
            north = east = up = float("nan")
        if all(math.isfinite(v) for v in (north, east, up)):
            from envs.JSBSim.utils.utils import NEU2LLA

            ll_lon, ll_lat, ll_alt = NEU2LLA(north, east, up, lon0, lat0, alt0)
            lon = json_safe_float(ll_lon)
            lat = json_safe_float(ll_lat)
            alt = json_safe_float(ll_alt)

    if lon is None or lat is None:
        return None
    if isinstance(position, list) and len(position) >= 3:
        neu_up = json_safe_float(position[2])
        if alt <= 1.0 and neu_up > 1.0:
            alt = neu_up
    return lon, lat, alt


def agents_to_aircrafts(
    agents: List[Dict[str, Any]],
    sensors: Optional[Dict[str, Any]] = None,
    formation_lookup: Optional[Dict[str, Dict[str, Any]]] = None,
    *,
    sim_step: int = 0,
    geo_origin: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for agent in agents:
        uid = str(agent.get("uid", ""))
        if not uid:
            continue
        resolved = _resolve_agent_geodetic(agent, geo_origin=geo_origin)
        if resolved is None:
            continue
        lon, lat, alt = resolved
        heading = json_safe_float(agent.get("heading_deg", 0.0))
        alive = bool(agent.get("alive", True))
        coalition = _coalition_from_agent(agent)
        sensor_status = _sensor_status_for_agent(uid, sensors)
        velocity_raw = agent.get("velocity")
        if isinstance(velocity_raw, list) and len(velocity_raw) >= 2:
            vx = json_safe_float(velocity_raw[0])
            vy = json_safe_float(velocity_raw[1])
            vz = json_safe_float(velocity_raw[2] if len(velocity_raw) > 2 else 0.0)
            speed = json_safe_float((vx * vx + vy * vy + vz * vz) ** 0.5)
        else:
            vx = vy = vz = speed = 0.0
        if abs(lon) < 0.01 and abs(lat) < 0.01 and alt <= 1.0 and speed <= 0.0:
            continue
        if speed <= 0.0 and alive and alt <= 1.0:
            continue
        aircraft_type = str(agent.get("aircraft_type") or "fixed_wing").strip().lower()
        jsbsim_model = str(agent.get("model") or "").strip().lower()
        if jsbsim_model in {"ah1s", "helicopter", "helo"}:
            aircraft_type = "rotary_wing"
        formation_id = agent.get("formation_id")
        formation_meta = formation_lookup.get(str(formation_id)) if formation_lookup and formation_id else None
        formation_info: Dict[str, Any] = {
            "formation_id": formation_id,
            "role": agent.get("formation_role"),
        }
        if formation_meta:
            if formation_meta.get("leader_id"):
                formation_info["leader_id"] = formation_meta["leader_id"]
            if formation_meta.get("formation_type"):
                formation_info["formation_type"] = formation_meta["formation_type"]
        row = {
            "id": uid,
            "name": uid,
            "position": {"lon": lon, "lat": lat, "alt": alt},
            "attitude": {"heading": heading, "pitch": 0.0, "roll": 0.0},
            "velocity": {"speed": speed, "vx": vx, "vy": vy, "vz": vz},
            "coalition": coalition,
            "type": aircraft_type,
            "aircraft_type": aircraft_type,
            "model": jsbsim_model or ("ah1s" if aircraft_type == "rotary_wing" else "f16"),
            "status": "active" if alive else "destroyed",
            "formationInfo": formation_info,
        }
        if sensor_status is not None:
            row["has_radar"] = True
            row["sensorStatus"] = sensor_status
        rows.append(row)
    return rows


_SIM_EVENT_TO_BATTLEFIELD = {
    "missile_launched": "missile_launch",
    "missile_hit": "missile_hit",
    "missile_miss": "missile_miss",
    "aircraft_destroyed": "aircraft_destroyed",
}


def missiles_from_snapshot(snapshot: Dict[str, Any]) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    for missile in snapshot.get("missiles") or []:
        if not isinstance(missile, dict):
            continue
        uid = str(missile.get("uid") or "")
        if not uid:
            continue
        geodetic = missile.get("geodetic") or [0.0, 0.0, 0.0]
        velocity = missile.get("velocity") or [0.0, 0.0, 0.0]
        if not isinstance(geodetic, list) or len(geodetic) < 2:
            continue
        if not all(math.isfinite(json_safe_float(v)) for v in geodetic[:2]):
            continue
        lon = json_safe_float(geodetic[0])
        lat = json_safe_float(geodetic[1])
        alt = json_safe_float(geodetic[2] if len(geodetic) > 2 else 0.0)
        vx = json_safe_float(velocity[0] if len(velocity) > 0 else 0.0)
        vy = json_safe_float(velocity[1] if len(velocity) > 1 else 0.0)
        vz = json_safe_float(velocity[2] if len(velocity) > 2 else 0.0)
        speed = json_safe_float((vx * vx + vy * vy + vz * vz) ** 0.5)
        coalition = str(missile.get("coalition") or "red").lower()
        if coalition not in ("red", "blue"):
            coalition = "red"
        rows.append(
            {
                "id": uid,
                "position": {"lon": lon, "lat": lat, "alt": alt},
                "velocity": {"speed": speed, "vx": vx, "vy": vy, "vz": vz},
                "target_id": missile.get("target_uid"),
                "parent_id": missile.get("parent_uid"),
                "coalition": coalition,
                "status": str(missile.get("status") or "active"),
                "type": missile.get("model"),
            }
        )
    return rows


def step_events_to_battlefield_events(
    step_events: List[Dict[str, Any]],
    *,
    sim_time: float,
    agents: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    agents_by_uid: Dict[str, Dict[str, Any]] = {}
    for agent in agents or []:
        if isinstance(agent, dict) and agent.get("uid"):
            agents_by_uid[str(agent["uid"])] = agent

    rows: List[Dict[str, Any]] = []
    for idx, evt in enumerate(step_events):
        if not isinstance(evt, dict):
            continue
        raw_type = str(evt.get("type") or "")
        bf_type = _SIM_EVENT_TO_BATTLEFIELD.get(raw_type)
        if bf_type is None:
            continue
        step = int(evt.get("step") or 0)
        missile_uid = str(evt.get("missile_uid") or "")
        parent_uid = str(evt.get("parent_uid") or "")
        target_uid = str(evt.get("target_uid") or "")
        event_id = f"{raw_type}-{step}-{missile_uid or parent_uid or idx}"
        data: Dict[str, Any] = dict(evt)
        geo_from_evt = evt.get("geo_position")
        if isinstance(geo_from_evt, dict):
            data["geo_position"] = {
                "lon": json_safe_float(geo_from_evt.get("lon")),
                "lat": json_safe_float(geo_from_evt.get("lat")),
                "alt": json_safe_float(geo_from_evt.get("alt", 0.0)),
            }
        elif "lon" in evt and "lat" in evt:
            data["geo_position"] = {
                "lon": json_safe_float(evt.get("lon")),
                "lat": json_safe_float(evt.get("lat")),
                "alt": json_safe_float(evt.get("alt", 0.0)),
            }
        elif target_uid and target_uid in agents_by_uid:
            geo = agents_by_uid[target_uid].get("geodetic") or []
            if isinstance(geo, list) and len(geo) >= 2:
                data["geo_position"] = {
                    "lon": json_safe_float(geo[0]),
                    "lat": json_safe_float(geo[1]),
                    "alt": json_safe_float(geo[2] if len(geo) > 2 else 0.0),
                }
        message = {
            "missile_launch": "导弹发射",
            "missile_hit": "导弹命中",
            "missile_miss": "导弹未命中",
            "aircraft_destroyed": "目标击毁",
        }.get(bf_type, bf_type)
        rows.append(
            {
                "id": event_id,
                "timestamp": sim_time,
                "type": bf_type,
                "priority": "high" if bf_type in ("missile_hit", "aircraft_destroyed") else "medium",
                "source_id": parent_uid or missile_uid or None,
                "target_id": target_uid or None,
                "message": message,
                "data": data,
            }
        )
        # Mirror hit as aircraft_destroyed so 3D explosion always has a typed boom event.
        if bf_type == "missile_hit" and target_uid:
            destroy_id = f"aircraft_destroyed-{step}-{target_uid}-{missile_uid or idx}"
            rows.append(
                {
                    "id": destroy_id,
                    "timestamp": sim_time,
                    "type": "aircraft_destroyed",
                    "priority": "high",
                    "source_id": parent_uid or missile_uid or None,
                    "target_id": target_uid,
                    "message": "目标击毁",
                    "data": dict(data),
                }
            )
    return rows


def accumulate_battlefield_events(
    existing: Optional[List[Dict[str, Any]]],
    new_events: List[Dict[str, Any]],
    *,
    limit: int = 500,
) -> List[Dict[str, Any]]:
    acc = list(existing or [])
    seen = {str(item.get("id")) for item in acc if isinstance(item, dict) and item.get("id")}
    for event in new_events:
        if not isinstance(event, dict):
            continue
        event_id = str(event.get("id") or "")
        if not event_id or event_id in seen:
            continue
        seen.add(event_id)
        acc.append(event)
    return acc[-limit:]


def cluster_snapshot_to_ws_state(
    snapshot: Dict[str, Any],
    *,
    task_meta: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Minimal battlefield_state payload for BattlefieldCommandPage cluster mode."""
    meta = task_meta or {}
    agents = snapshot.get("agents") or []
    sensors = snapshot.get("sensors") if isinstance(snapshot.get("sensors"), dict) else None
    formation_lookup = _formation_lookup(snapshot)
    aircrafts = agents_to_aircrafts(
        agents if isinstance(agents, list) else [],
        sensors,
        formation_lookup=formation_lookup,
        sim_step=int(snapshot.get("step", 0)),
        geo_origin=snapshot.get("geo_origin") if isinstance(snapshot.get("geo_origin"), dict) else None,
    )
    step = int(snapshot.get("step", 0))
    sim_time = float(snapshot.get("sim_time", 0.0))
    missiles = missiles_from_snapshot(snapshot)
    step_events = snapshot.get("step_events") or []
    new_events = step_events_to_battlefield_events(
        step_events if isinstance(step_events, list) else [],
        sim_time=sim_time,
        agents=agents if isinstance(agents, list) else [],
    )
    accumulated = accumulate_battlefield_events(meta.get("battlefield_events"), new_events)
    cluster = snapshot.get("cluster") or {}
    mission_geometry = snapshot.get("mission_geometry") or {}
    search_area = mission_geometry.get("search_area") or {}
    raw_phase = cluster.get("phase") or meta.get("phase", "patrol")

    state: Dict[str, Any] = {
        "step": step,
        "sim_time": sim_time,
        "time_interval": 0.1,
        "aircrafts": aircrafts,
        "missiles": missiles,
        "threat_zones": [],
        "comm_links": comm_links_from_snapshot(snapshot),
        "comm_messages": comm_messages_from_snapshot(snapshot),
        "events": accumulated,
        "cluster_phase": normalize_cluster_phase(raw_phase),
        "cluster_task_state": meta.get("task_state", "running"),
        "cluster_execution_mode": meta.get("execution_mode", "rule"),
        "cluster_time_scale": meta.get("time_scale", 1.0),
        "cluster_paused": meta.get("task_state") == "paused",
        "cluster_formation_type": meta.get("formation_type", "wedge"),
        "cluster_patrol_index": meta.get("patrol_index", 0),
        "cluster_patrol_waypoints": meta.get("patrol_waypoints", []),
        "cluster_preset_mission_type": cluster.get("preset") or meta.get("preset_mission_type", "search"),
        "cluster_decision_mode": cluster.get("decision_mode") or meta.get("decision_mode", "software_closed"),
        "cluster_operational_bbox": meta.get("operational_bbox", {}),
        "cluster_flight_control_mode": cluster.get("flight_mode", "rule_only"),
    }

    if search_area:
        state["cluster_operational_bbox"] = state["cluster_operational_bbox"] or _search_area_to_bbox(search_area)

    avoidance = snapshot.get("cluster_avoidance") or {}
    if isinstance(avoidance, dict) and avoidance:
        state["cluster_avoidance"] = avoidance
        state["cluster_route_replan_pending"] = snapshot.get(
            "cluster_route_replan_pending"
        )
        state["cluster_pending_commands"] = snapshot.get(
            "cluster_pending_commands"
        ) or []

        zones = avoidance.get("threat_zones") or []
        if isinstance(zones, list):
            state["threat_zones_neu"] = zones

    metrics = snapshot.get("cluster_metrics") or {}
    cells = snapshot.get("coverage_grid_cells") or snapshot.get("cluster_coverage_grid_cells")
    if not isinstance(cells, list):
        cells = None
    progress = snapshot.get("cluster_mission_progress")
    session_overlay = snapshot.get("session_overlay") or {}
    formation_locked = bool(session_overlay.get("formation_locked", cluster.get("decision_mode") == "open_loop"))
    formation_events = snapshot.get("formation_events")
    state["cluster_mission_progress"] = normalize_mission_progress(
        progress,
        metrics,
        cells,
        formation_locked=formation_locked,
        formation_events=formation_events if isinstance(formation_events, list) else None,
    )
    mission_geometry = snapshot.get("mission_geometry") or {}
    route_mode = (mission_geometry.get("patrol") or {}).get("route_mode")
    if route_mode and isinstance(state["cluster_mission_progress"].get("search"), dict):
        state["cluster_mission_progress"]["search"]["route_mode"] = str(route_mode)

    if isinstance(cells, list):
        state["cluster_coverage_grid_cells"] = cells

    orchestration = snapshot.get("cluster_orchestration")
    routes_latlon = snapshot.get("cluster_patrol_routes_by_agent")
    if isinstance(orchestration, dict) and orchestration.get("agents"):
        state["cluster_orchestration"] = orchestration
    elif isinstance(routes_latlon, dict) and routes_latlon:
        state["cluster_orchestration"] = {"patrol_routes_latlon": routes_latlon, "agents": {}}

    preset = cluster.get("preset") or meta.get("preset_mission_type", "search")
    friendly_formations = _friendly_formations_from_snapshot(snapshot, preset)
    if friendly_formations:
        state["cluster_formations"] = friendly_formations

    identified = metrics.get("targets_identified")
    required = metrics.get("targets_required")
    if identified is not None or required is not None:
        state["cluster_detection_summary"] = {
            "targets": [
                {"target_id": f"target-{idx}", "identified": True}
                for idx in range(int(identified or 0))
            ],
            "identified_count": int(identified or 0),
            "required_count": int(required or 0),
        }

    rtb_progress = snapshot.get("cluster_rtb_progress")
    if rtb_progress is not None:
        state["cluster_rtb_progress"] = float(rtb_progress)
    if snapshot.get("cluster_mission_complete") is not None:
        state["cluster_mission_complete"] = bool(snapshot.get("cluster_mission_complete"))
    if snapshot.get("cluster_objectives_met") is not None:
        state["cluster_objectives_met"] = bool(snapshot.get("cluster_objectives_met"))

    return _sanitize_float_tree(state)


def _search_area_to_bbox(search_area: Dict[str, Any]) -> Dict[str, float]:
    center = search_area.get("center") or [120.0, 60.05]
    width_km = float(search_area.get("width_km", 40.0))
    height_km = float(search_area.get("height_km", 40.0))
    lon, lat = float(center[0]), float(center[1])
    lat_delta = height_km / 2 / 111.0
    lon_delta = width_km / 2 / (111.0 * max(math.cos(math.radians(lat)), 0.2))
    return {
        "min_lat": lat - lat_delta,
        "max_lat": lat + lat_delta,
        "min_lon": lon - lon_delta,
        "max_lon": lon + lon_delta,
    }


def build_session_overlay_from_task(
    *,
    operational_bbox: Dict[str, float],
    preset_mission_type: str,
    decision_mode: str,
    formations_plan: Optional[List[Dict[str, Any]]] = None,
    force_config: Optional[Dict[str, Any]] = None,
    aircraft_configs: Optional[Dict[str, Dict[str, Any]]] = None,
    search_route_mode: Optional[str] = None,
) -> Dict[str, Any]:
    overlay: Dict[str, Any] = {
        "enable_cluster_control": True,
        "enable_cluster_snapshot": True,
        "flight_mode": "rule_only",
        "formation_locked": decision_mode == "open_loop",
    }
    if operational_bbox:
        overlay["operational_bbox"] = dict(operational_bbox)
        center_lon = (operational_bbox["min_lon"] + operational_bbox["max_lon"]) / 2
        center_lat = (operational_bbox["min_lat"] + operational_bbox["max_lat"]) / 2
        lat_mid = (operational_bbox["min_lat"] + operational_bbox["max_lat"]) / 2
        width_km = abs(operational_bbox["max_lon"] - operational_bbox["min_lon"]) * 111.0 * max(
            math.cos(math.radians(lat_mid)), 0.2
        )
        height_km = abs(operational_bbox["max_lat"] - operational_bbox["min_lat"]) * 111.0
        search_area: Dict[str, Any] = {
            "type": "rect",
            "center": [center_lon, center_lat],
            "width_km": max(width_km, 1.0),
            "height_km": max(height_km, 1.0),
        }
        mission_geometry: Dict[str, Any] = {"search_area": search_area}
        if str(preset_mission_type).strip().lower() == "search" and search_route_mode:
            mission_geometry["patrol"] = {"route_mode": str(search_route_mode).strip().lower()}
        overlay["mission_geometry"] = mission_geometry
    if force_config:
        blue = force_config.get("blue") or {}
        red = force_config.get("red") or {}
        overlay["fleet"] = {
            "red_count": int(red.get("aircraft_count", 3)),
            "blue_count": int(blue.get("aircraft_count", 2)),
        }
    if aircraft_configs:
        # CAC-style: Web list fully replaces YAML fleet (counts not limited by stub scenario).
        overlay["aircraft_configs"] = dict(aircraft_configs)
        overlay["replace_aircraft_configs"] = True
    if formations_plan:
        formations: Dict[str, Any] = {}
        for plan in formations_plan:
            fid = str(plan.get("formation_id") or plan.get("sub_id") or "")
            if not fid:
                continue
            formations[fid] = {
                "leader": plan.get("leader_id"),
                "wingmen": plan.get("member_ids") or plan.get("wingmen") or [],
                "formation_type": plan.get("formation_type", "wedge"),
                "spacing": plan.get("spacing", 900),
            }
        if formations:
            overlay["formations"] = formations
    overlay["cluster_preset"] = preset_mission_type
    overlay["cluster_decision_mode"] = decision_mode
    return overlay
