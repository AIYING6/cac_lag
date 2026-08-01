"""Blue target patrol — keep maneuvering targets inside the search area with mission guidance."""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, Optional

import numpy as np

from ..systems.command.task_assignment import AssignedTask

BLUE_PATROL_ALT_M = 800.0
BLUE_PATROL_ALT_MIN_M = 450.0
BLUE_PATROL_ALT_MAX_M = 1200.0
BLUE_PATROL_ALT_TIGHT_M = 150.0


def _blue_hold_alt_m(agent) -> float:
    hold = getattr(agent, "_patrol_cruise_alt_m", None)
    if hold is not None and np.isfinite(hold) and float(hold) >= BLUE_PATROL_ALT_MIN_M:
        return float(hold)
    hold = getattr(agent, "_hold_alt_m", None)
    if hold is not None and np.isfinite(hold) and float(hold) >= BLUE_PATROL_ALT_MIN_M:
        return float(hold)
    pos = np.asarray(agent.get_position(), dtype=float)
    if pos.size >= 3 and np.isfinite(pos[2]):
        return float(np.clip(pos[2], BLUE_PATROL_ALT_MIN_M, BLUE_PATROL_ALT_MAX_M))
    return BLUE_PATROL_ALT_M


def blue_fixed_wing_action(env, agent, *, allow_maneuver: bool = True):
    """Patrol-band altitude + waypoint track for blue fixed-wing targets."""
    from .jet_patrol_control import compute_jet_patrol_action, jet_emergency_climb_action

    from .red_actuator import _ground_recovery_action

    recovery = _ground_recovery_action(agent)
    if recovery is not None:
        return recovery

    ensure_blue_rtb_altitude(env, agent)
    pos = np.asarray(agent.get_position(), dtype=float)
    alt_m = float(pos[2]) if pos.size >= 3 else BLUE_PATROL_ALT_M
    if alt_m < BLUE_PATROL_ALT_MIN_M:
        return jet_emergency_climb_action(agent, min_alt_m=BLUE_PATROL_ALT_M)
    if alt_m > BLUE_PATROL_ALT_MAX_M:
        from .red_actuator import _level_hold_action

        hold = _level_hold_action(agent)
        if hold is not None:
            return hold

    wp = getattr(agent, "mission_waypoint", None)
    if wp is None and allow_maneuver:
        return None
    if wp is None and not allow_maneuver:
        from .red_actuator import _level_hold_action

        hold = _level_hold_action(agent)
        if hold is not None:
            return hold
        return None
    if wp is not None:
        advance_blue_patrol_waypoint(env, agent)
        wp = getattr(agent, "mission_waypoint", None)
        if wp is not None:
            return compute_jet_patrol_action(agent, np.asarray(wp, dtype=float), env=env)

    from .red_actuator import _level_hold_action

    hold = _level_hold_action(agent)
    return hold


def ensure_blue_rtb_altitude(env, agent) -> None:
    """Keep blue jets in the search patrol band during red RTB."""
    pos = np.asarray(agent.get_position(), dtype=float)
    alt_m = float(pos[2]) if pos.size >= 3 and np.isfinite(pos[2]) else BLUE_PATROL_ALT_M
    if alt_m < BLUE_PATROL_ALT_MIN_M:
        hold = BLUE_PATROL_ALT_M
    elif alt_m > BLUE_PATROL_ALT_MAX_M:
        hold = BLUE_PATROL_ALT_MAX_M
    elif abs(alt_m - BLUE_PATROL_ALT_M) > BLUE_PATROL_ALT_TIGHT_M:
        hold = BLUE_PATROL_ALT_M
    else:
        hold = _blue_hold_alt_m(agent)
    agent._patrol_cruise_alt_m = hold
    agent._hold_alt_m = hold
    wp = getattr(agent, "mission_waypoint", None)
    if wp is not None:
        arr = np.asarray(wp, dtype=float).copy()
        if arr.size >= 3:
            arr[2] = hold
            agent.mission_waypoint = arr
    if getattr(agent, "assigned_task", None) is None:
        agent.assigned_task = AssignedTask.PATROL


def _ref_center(env) -> tuple[float, float, float]:
    bfc = getattr(getattr(env, "config", None), "battle_field_center", None) or [120.0, 60.0, 0.0]
    return float(bfc[0]), float(bfc[1]), float(bfc[2])


def _lla_to_neu(env, lon: float, lat: float, alt_m: float) -> np.ndarray:
    from ..utils.utils import LLA2NEU

    lon0, lat0, alt0 = _ref_center(env)
    return np.asarray(LLA2NEU(lon, lat, alt_m, lon0, lat0, alt0), dtype=float)


def _search_bbox(mission_geometry: Mapping[str, Any]) -> Optional[Dict[str, float]]:
    search = mission_geometry.get("search_area")
    if not isinstance(search, dict):
        return None
    try:
        from clustercontrol.clustercontrol.search_coverage import search_area_to_bbox
    except ImportError:
        center = search.get("center") or [120.0, 60.05]
        width_km = float(search.get("width_km", 10.0))
        height_km = float(search.get("height_km", 10.0))
        lon, lat = float(center[0]), float(center[1])
        lat_delta = height_km / 2.0 / 111.0
        lon_delta = width_km / 2.0 / (111.0 * max(abs(np.cos(np.radians(lat))), 0.2))
        return {
            "min_lon": lon - lon_delta,
            "max_lon": lon + lon_delta,
            "min_lat": lat - lat_delta,
            "max_lat": lat + lat_delta,
        }
    return search_area_to_bbox(dict(search))


def blue_patrol_waypoints_neu(env, *, agent=None) -> List[np.ndarray]:
    """Corner-ish patrol points inside mission search_area at agent patrol altitude."""
    mg = getattr(getattr(env, "config", None), "mission_geometry", None)
    if not isinstance(mg, dict):
        return []
    bbox = _search_bbox(mg)
    if not bbox:
        return []
    if agent is not None:
        alt_m = _blue_hold_alt_m(agent)
    else:
        alt_m = BLUE_PATROL_ALT_M
        for uid in getattr(env, "enm_ids", []) or []:
            cand = env.agents.get(uid)
            if cand is None or not getattr(cand, "is_alive", True):
                continue
            alt_m = _blue_hold_alt_m(cand)
            break
    lon_mid = (float(bbox["min_lon"]) + float(bbox["max_lon"])) / 2.0
    lat_mid = (float(bbox["min_lat"]) + float(bbox["max_lat"])) / 2.0
    lon_span = float(bbox["max_lon"]) - float(bbox["min_lon"])
    lat_span = float(bbox["max_lat"]) - float(bbox["min_lat"])
    # Keep targets near search-area center so 3 km UAV radar can re-acquire both.
    inset = 0.06
    anchors = (
        (lon_mid - inset * lon_span, lat_mid + inset * lat_span),
        (lon_mid + inset * lon_span, lat_mid + inset * lat_span),
        (lon_mid + inset * lon_span, lat_mid - inset * lat_span),
        (lon_mid - inset * lon_span, lat_mid - inset * lat_span),
    )
    return [_lla_to_neu(env, lon, lat, alt_m) for lon, lat in anchors]


def assign_blue_patrol_waypoints(env) -> None:
    """Give blue agents PATROL + mission_waypoint so mission_guidance holds altitude."""
    waypoints = blue_patrol_waypoints_neu(env)
    if not waypoints:
        return
    enm_ids = list(getattr(env, "enm_ids", []) or [])
    for index, uid in enumerate(enm_ids):
        agent = env.agents.get(uid)
        if agent is None or not getattr(agent, "is_alive", True):
            continue
        agent.assigned_task = AssignedTask.PATROL
        pos_alt = float(agent.get_position()[2])
        if (
            BLUE_PATROL_ALT_MIN_M <= pos_alt <= BLUE_PATROL_ALT_MAX_M
            and abs(pos_alt - BLUE_PATROL_ALT_M) <= BLUE_PATROL_ALT_TIGHT_M
        ):
            hold = pos_alt
        else:
            hold = BLUE_PATROL_ALT_M
        agent._patrol_cruise_alt_m = hold
        agent._hold_alt_m = hold
        waypoints = blue_patrol_waypoints_neu(env, agent=agent)
        if not waypoints:
            continue
        agent.mission_waypoint = np.asarray(waypoints[index % len(waypoints)], dtype=float)
        agent.mission_waypoint[2] = hold


def advance_blue_patrol_waypoint(env, agent, *, arrival_m: float = 3500.0) -> None:
    """Cycle blue agents through search-area waypoints when close enough."""
    waypoints = blue_patrol_waypoints_neu(env, agent=agent)
    if len(waypoints) < 2:
        return
    wp = np.asarray(getattr(agent, "mission_waypoint", None), dtype=float)
    if wp.size < 3:
        return
    pos = np.asarray(agent.get_position(), dtype=float)
    if float(np.linalg.norm(pos[:2] - wp[:2])) > arrival_m:
        return
    best_idx = 0
    best_dist = float("inf")
    for idx, candidate in enumerate(waypoints):
        dist = float(np.linalg.norm(pos[:2] - np.asarray(candidate, dtype=float)[:2]))
        if dist < best_dist:
            best_dist = dist
            best_idx = idx
    next_idx = (best_idx + 1) % len(waypoints)
    wp_next = np.asarray(waypoints[next_idx], dtype=float).copy()
    hold = _blue_hold_alt_m(agent)
    wp_next[2] = hold
    agent.mission_waypoint = wp_next
    agent._patrol_cruise_alt_m = hold
    agent._hold_alt_m = hold
