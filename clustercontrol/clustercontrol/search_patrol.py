"""Patrol route generation and leader waypoint guidance for search preset."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Mapping, Optional, Tuple

import numpy as np

from .patrol_geometry import (
    compute_num_legs_for_search_area,
    patrol_routes_to_latlon,
    resolve_patrol_row_spacing_km,
)
from .region_partition import partition_agents_over_search_area
from .search_coverage import patrol_route_bbox, search_area_to_bbox
from .search_sensor_boundary import clamp_waypoint_neu_for_search

try:
    from envs.JSBSim.systems.command.tracking_modes import agent_is_rotary_wing, enable_rotary_steady_flight
except ImportError:
    def agent_is_rotary_wing(agent) -> bool:  # type: ignore[no-redef]
        model = str(getattr(agent, "model", "") or "").lower()
        return model in ("ah1s", "uh60", "bell206")

    def enable_rotary_steady_flight(agent) -> None:  # type: ignore[no-redef]
        return

SEARCH_ROUTE_MODES = ("lawnmower", "parallel", "expanding_square")
SEARCH_PARTITION_MODES = ("strip", "offset")
DEFAULT_SEARCH_ROUTE_MODE = "lawnmower"
DEFAULT_PARTITION_MODE = "strip"


def normalize_search_route_mode(mode: Optional[str]) -> str:
    key = str(mode or DEFAULT_SEARCH_ROUTE_MODE).strip().lower().replace("-", "_")
    if key in SEARCH_ROUTE_MODES:
        return key
    return DEFAULT_SEARCH_ROUTE_MODE


def normalize_partition_mode(mode: Optional[str]) -> str:
    key = str(mode or DEFAULT_PARTITION_MODE).strip().lower().replace("-", "_")
    if key in SEARCH_PARTITION_MODES:
        return key
    return DEFAULT_PARTITION_MODE


def _collect_patrol_ego_ids(env) -> List[str]:
    return [str(uid) for uid in (getattr(env, "ego_ids", []) or []) if uid in env.agents]


def _ref_center(env) -> Tuple[float, float, float]:
    bfc = getattr(getattr(env, "config", None), "battle_field_center", None) or [120.0, 60.0, 0.0]
    return float(bfc[0]), float(bfc[1]), float(bfc[2])


def _lla_to_neu(env, lon: float, lat: float, alt_m: float) -> np.ndarray:
    from envs.JSBSim.utils.utils import LLA2NEU

    lon0, lat0, alt0 = _ref_center(env)
    return np.asarray(LLA2NEU(lon, lat, alt_m, lon0, lat0, alt0), dtype=float)


def _default_alt_m(env) -> float:
    for uid in getattr(env, "ego_ids", []) or []:
        agent = env.agents.get(uid)
        if agent is not None and getattr(agent, "is_alive", True):
            return float(agent.get_position()[2])
    return 800.0


def _agent_alt_m(agent, fallback: float) -> float:
    if agent is None or not getattr(agent, "is_alive", True):
        return fallback
    return float(agent.get_position()[2])


def _sample_patrol_agent(env):
    for uid in getattr(env, "ego_ids", []) or []:
        agent = env.agents.get(uid)
        if agent is not None and getattr(agent, "is_alive", True):
            return agent
    return None


def _route_bbox(
    search_area: Mapping[str, Any],
    *,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    env=None,
    route_inset_ratio: Optional[float] = None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> Dict[str, float]:
    return patrol_route_bbox(
        search_area,
        route_inset_ratio,
        mission_geometry=mission_geometry,
        env=env,
        sample_agent=_sample_patrol_agent(env) if env is not None else None,
        outer_search_area=outer_search_area,
    )


def generate_lawnmower_route(
    search_area: Mapping[str, Any],
    *,
    alt_m: float,
    env,
    num_legs: int = 10,
    strip_offset: int = 0,
    route_inset_ratio: Optional[float] = None,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> List[np.ndarray]:
    """Zig-zag waypoints across the search rectangle (NEU)."""
    bbox = _route_bbox(
        search_area,
        mission_geometry=mission_geometry,
        env=env,
        route_inset_ratio=route_inset_ratio,
        outer_search_area=outer_search_area,
    )
    rows = max(4, int(num_legs))
    waypoints: List[np.ndarray] = []
    lat_span = float(bbox["max_lat"]) - float(bbox["min_lat"])
    for i in range(rows):
        row_idx = (i + strip_offset) % rows
        lat = float(bbox["min_lat"]) + (row_idx + 0.5) * lat_span / rows
        lons = (
            (float(bbox["min_lon"]), float(bbox["max_lon"]))
            if row_idx % 2 == 0
            else (float(bbox["max_lon"]), float(bbox["min_lon"]))
        )
        for lon in lons:
            waypoints.append(_lla_to_neu(env, lon, lat, alt_m))
    return waypoints


def generate_parallel_route(
    search_area: Mapping[str, Any],
    *,
    alt_m: float,
    env,
    num_legs: int = 10,
    strip_offset: int = 0,
    route_inset_ratio: Optional[float] = None,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> List[np.ndarray]:
    """Parallel transects — each leg runs the same direction (no zig-zag reversal)."""
    bbox = _route_bbox(
        search_area,
        mission_geometry=mission_geometry,
        env=env,
        route_inset_ratio=route_inset_ratio,
        outer_search_area=outer_search_area,
    )
    rows = max(4, int(num_legs))
    waypoints: List[np.ndarray] = []
    lat_span = float(bbox["max_lat"]) - float(bbox["min_lat"])
    min_lon = float(bbox["min_lon"])
    max_lon = float(bbox["max_lon"])
    for i in range(rows):
        row_idx = (i + strip_offset) % rows
        lat = float(bbox["min_lat"]) + (row_idx + 0.5) * lat_span / rows
        waypoints.append(_lla_to_neu(env, min_lon, lat, alt_m))
        waypoints.append(_lla_to_neu(env, max_lon, lat, alt_m))
    return waypoints


def generate_expanding_square_route(
    search_area: Mapping[str, Any],
    *,
    alt_m: float,
    env,
    num_legs: int = 10,
    strip_offset: int = 0,
    route_inset_ratio: Optional[float] = None,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> List[np.ndarray]:
    """Expanding square from search-area center outward."""
    bbox = _route_bbox(
        search_area,
        mission_geometry=mission_geometry,
        env=env,
        route_inset_ratio=route_inset_ratio,
        outer_search_area=outer_search_area,
    )
    rings = max(3, int(num_legs) // 2)
    cx = (float(bbox["min_lon"]) + float(bbox["max_lon"])) / 2.0
    cy = (float(bbox["min_lat"]) + float(bbox["max_lat"])) / 2.0
    half_w = (float(bbox["max_lon"]) - float(bbox["min_lon"])) / 2.0
    half_h = (float(bbox["max_lat"]) - float(bbox["min_lat"])) / 2.0
    waypoints: List[np.ndarray] = []
    start_corner = int(strip_offset) % 4
    for ring in range(rings):
        scale = float(ring + 1) / float(rings)
        w, h = half_w * scale, half_h * scale
        corners = (
            (cx - w, cy - h),
            (cx + w, cy - h),
            (cx + w, cy + h),
            (cx - w, cy + h),
        )
        for step in range(4):
            lon, lat = corners[(start_corner + step) % 4]
            waypoints.append(_lla_to_neu(env, lon, lat, alt_m))
    return waypoints


def generate_search_route(
    search_area: Mapping[str, Any],
    *,
    alt_m: float,
    env,
    route_mode: str = DEFAULT_SEARCH_ROUTE_MODE,
    num_legs: int = 10,
    strip_offset: int = 0,
    route_inset_ratio: Optional[float] = None,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> List[np.ndarray]:
    mode = normalize_search_route_mode(route_mode)
    common = dict(
        search_area=search_area,
        alt_m=alt_m,
        env=env,
        num_legs=num_legs,
        strip_offset=strip_offset,
        route_inset_ratio=route_inset_ratio,
        mission_geometry=mission_geometry,
        outer_search_area=outer_search_area,
    )
    if mode == "parallel":
        return generate_parallel_route(**common)
    if mode == "expanding_square":
        return generate_expanding_square_route(**common)
    return generate_lawnmower_route(**common)


def _build_patrol_routes_strip_partition(
    env,
    search: Mapping[str, Any],
    mission_geometry: Mapping[str, Any],
    patrol_cfg: Mapping[str, Any],
    *,
    alt_m: float,
) -> Dict[str, List[List[float]]]:
    """Strip-partition search area; one lawnmower route per ego agent."""
    ego_ids = _collect_patrol_ego_ids(env)
    if not ego_ids:
        return {}

    strip_axis = str(patrol_cfg.get("strip_axis", "lat")).lower()
    route_mode = normalize_search_route_mode(patrol_cfg.get("route_mode"))
    route_inset_ratio = patrol_cfg.get("route_inset_ratio")
    row_spacing_km, spacing_meta = resolve_patrol_row_spacing_km(env, mission_geometry)
    agent_regions = partition_agents_over_search_area(
        env, search, ego_ids, axis=strip_axis if strip_axis in ("lat", "lon") else "lat"
    )

    formations = getattr(env.config, "formations", None) or {}
    leader_by_formation: Dict[str, str] = {}
    if isinstance(formations, dict):
        for fid, entry in formations.items():
            if isinstance(entry, dict) and entry.get("leader"):
                leader_by_formation[str(fid)] = str(entry["leader"])

    routes: Dict[str, List[List[float]]] = {}
    partition_meta: Dict[str, Any] = {
        "mode": "strip",
        "strip_axis": strip_axis,
        "row_spacing": spacing_meta,
        "agents": {},
    }

    for uid in ego_ids:
        sub_area = agent_regions.get(uid)
        if not sub_area:
            continue
        agent = env.agents.get(uid)
        agent_alt = _agent_alt_m(agent, alt_m)
        num_legs = compute_num_legs_for_search_area(
            sub_area,
            row_spacing_km,
            strip_axis=strip_axis if strip_axis in ("lat", "lon") else "lat",
        )
        cap = patrol_cfg.get("num_legs")
        if cap is not None:
            num_legs = min(num_legs, max(2, int(cap)))
        neu_route = generate_search_route(
            sub_area,
            alt_m=agent_alt,
            env=env,
            route_mode=route_mode,
            num_legs=num_legs,
            strip_offset=0,
            route_inset_ratio=route_inset_ratio,
            mission_geometry=mission_geometry,
            outer_search_area=search,
        )
        serial = [wp.tolist() for wp in neu_route]
        routes[uid] = serial
        partition_meta["agents"][uid] = {
            "search_area": sub_area,
            "num_legs": num_legs,
        }
        fid = str(getattr(agent, "formation_id", "") or "")
        if fid and leader_by_formation.get(fid) == uid:
            routes[fid] = serial

    config = getattr(env, "config", None)
    if config is not None:
        setattr(config, "search_agent_partitions", partition_meta)

    return routes


def _build_patrol_routes_offset_legacy(
    env,
    search: Mapping[str, Any],
    mission_geometry: Mapping[str, Any],
    patrol_cfg: Mapping[str, Any],
    *,
    alt_m: float,
) -> Dict[str, List[List[float]]]:
    """Legacy strip_offset de-phasing across the full search rectangle."""
    formations = getattr(env.config, "formations", None) or {}
    if not isinstance(formations, dict):
        formations = {}
    red_formations = []
    for fid, entry in formations.items():
        if not isinstance(entry, dict):
            continue
        leader = str(entry.get("leader", ""))
        agent = env.agents.get(leader)
        if agent is None:
            continue
        color = str(getattr(agent, "color", "")).lower()
        if color and color != "red" and leader[0] != (env.ego_ids[0][0] if env.ego_ids else "A"):
            continue
        red_formations.append((str(fid), leader, entry))
    if not red_formations:
        return {}

    routes: Dict[str, List[List[float]]] = {}
    route_mode = normalize_search_route_mode(patrol_cfg.get("route_mode"))
    route_inset_ratio = patrol_cfg.get("route_inset_ratio")
    num_legs = int(patrol_cfg.get("num_legs", 10))
    wingman_offset = int(patrol_cfg.get("wingman_strip_offset", 4))
    for index, (fid, leader, entry) in enumerate(red_formations):
        leader_agent = env.agents.get(leader)
        leader_alt = _agent_alt_m(leader_agent, alt_m)
        neu_route = generate_search_route(
            search,
            alt_m=leader_alt,
            env=env,
            route_mode=route_mode,
            num_legs=num_legs,
            strip_offset=index * 2,
            route_inset_ratio=route_inset_ratio,
            mission_geometry=mission_geometry,
        )
        serial = [wp.tolist() for wp in neu_route]
        routes[fid] = serial
        routes[leader] = serial
        wingmen = [str(u) for u in (entry.get("wingmen") or [])]
        for wi, wuid in enumerate(wingmen):
            if wuid == leader:
                continue
            wing_agent = env.agents.get(wuid)
            wing_alt = _agent_alt_m(wing_agent, leader_alt)
            offset = (index * 2 + (wi + 1) * wingman_offset) % max(4, num_legs)
            w_route = generate_search_route(
                search,
                alt_m=wing_alt,
                env=env,
                route_mode=route_mode,
                num_legs=num_legs,
                strip_offset=offset,
                route_inset_ratio=route_inset_ratio,
                mission_geometry=mission_geometry,
            )
            routes[wuid] = [wp.tolist() for wp in w_route]
    return routes


def build_patrol_routes_config(env, mission_geometry: Mapping[str, Any]) -> Dict[str, List[List[float]]]:
    """Build ``patrol_routes`` dict for env config (formation_id / leader uid keys)."""
    search = mission_geometry.get("search_area")
    if not isinstance(search, dict):
        return {}
    alt_m = _default_alt_m(env)
    patrol_cfg = mission_geometry.get("patrol") or {}
    partition_mode = normalize_partition_mode(patrol_cfg.get("partition_mode"))

    if partition_mode == "strip":
        routes = _build_patrol_routes_strip_partition(
            env, search, mission_geometry, patrol_cfg, alt_m=alt_m
        )
    else:
        routes = _build_patrol_routes_offset_legacy(
            env, search, mission_geometry, patrol_cfg, alt_m=alt_m
        )

    config = getattr(env, "config", None)
    if config is not None and routes:
        row_spacing_km, spacing_meta = resolve_patrol_row_spacing_km(env, mission_geometry)
        from .patrol_geometry import resolve_patrol_boundary_inset_m

        _lat_inset, _lon_inset, inset_meta = resolve_patrol_boundary_inset_m(
            mission_geometry,
            env=env,
        )
        setattr(
            config,
            "search_patrol_orchestration",
            {
                "partition_mode": partition_mode,
                "row_spacing_km": row_spacing_km,
                "row_spacing_meta": spacing_meta,
                "route_inset_meta": inset_meta,
                "patrol_routes_latlon": patrol_routes_to_latlon(env, routes),
            },
        )
    return routes


def gap_center_to_neu(env, lat: float, lon: float) -> np.ndarray:
    return _lla_to_neu(env, lon, lat, _default_alt_m(env))


def _formation_members(formation) -> List[Any]:
    members: List[Any] = []
    leader = getattr(formation, "leader", None)
    if leader is not None:
        members.append(leader)
    members.extend(list(getattr(formation, "wingmen", None) or []))
    return members


def formation_is_mixed_airframe(formation) -> bool:
    """True when a formation contains both fixed-wing and rotary members."""
    if formation is None:
        return False
    has_rotary = False
    has_fixed = False
    for member in _formation_members(formation):
        if member is None or not getattr(member, "is_alive", True):
            continue
        if agent_is_rotary_wing(member):
            has_rotary = True
        else:
            has_fixed = True
        if has_rotary and has_fixed:
            return True
    return False


def formation_keeps_slots(formation) -> bool:
    """Homogeneous formations keep slots; mixed airframes patrol independently."""
    return formation is not None and not formation_is_mixed_airframe(formation)


class PatrolGuidance:
    """Assign patrol waypoints to red formation leaders."""

    def __init__(self) -> None:
        self._routes: Dict[str, List[np.ndarray]] = {}
        self._indices: Dict[str, int] = {}
        self._arrival_m = 2500.0
        self._gap_targets: Dict[str, np.ndarray] = {}

    def reset(self, env) -> None:
        self._routes.clear()
        self._indices.clear()
        self._gap_targets.clear()
        for uid in getattr(env, "agents", {}) or {}:
            agent = env.agents.get(uid)
            if agent is None or not getattr(agent, "is_alive", True):
                continue
            geo = agent.get_geodetic()
            hold_alt = float(geo[2]) if geo is not None and len(geo) > 2 else float(agent.get_position()[2])
            if hold_alt > 1.0:
                from envs.JSBSim.systems.command.tracking_modes import ensure_patrol_cruise_altitude_m

                ensure_patrol_cruise_altitude_m(agent, fallback_alt_m=hold_alt)
            if agent_is_rotary_wing(agent):
                enable_rotary_steady_flight(agent)
        mg = getattr(getattr(env, "config", None), "mission_geometry", None)
        if not isinstance(mg, dict):
            return
        patrol_cfg = mg.get("patrol") or {}
        self._arrival_m = float(patrol_cfg.get("arrival_radius_m", 2500.0))
        raw = getattr(env.config, "patrol_routes", None) or build_patrol_routes_config(env, mg)
        if isinstance(raw, dict):
            for key, points in raw.items():
                parsed = [np.asarray(p, dtype=float) for p in (points or []) if p]
                if parsed:
                    self._routes[str(key)] = parsed

    def set_gap_target(self, agent_uid: str, waypoint_neu: np.ndarray) -> None:
        self._gap_targets[str(agent_uid)] = np.asarray(waypoint_neu, dtype=float)

    def clear_gap_target(self, agent_uid: str) -> None:
        self._gap_targets.pop(str(agent_uid), None)

    def _route_key(self, agent) -> Optional[str]:
        uid = agent.uid
        fid = getattr(agent, "formation_id", None)
        formation = getattr(agent, "formation", None)
        mixed = formation_is_mixed_airframe(formation)

        # Mixed: each aircraft flies its own strip / route — no slot following.
        if mixed:
            if uid in self._routes:
                return uid
            if fid and fid in self._routes:
                return str(fid)
            return None

        # Homogeneous: wingmen prefer formation key so apply() can assign FORMATION slots.
        from envs.JSBSim.systems.formation import FormationRole

        role = getattr(agent, "formation_role", FormationRole.FREE)
        if not getattr(role, "is_leader", False) and fid and fid in self._routes:
            return str(fid)
        if uid in self._routes:
            return uid
        if fid and fid in self._routes:
            return str(fid)
        return None

    def _advance_if_arrived(self, agent) -> None:
        if getattr(agent, "_search_sensor_boundary_hold", False):
            return
        key = self._route_key(agent)
        if not key:
            return
        route = self._routes[key]
        if not route:
            return
        idx = self._indices.get(agent.uid, 0) % len(route)
        target = route[idx]
        pos = agent.get_position()
        dist = float(np.linalg.norm(pos[:2] - target[:2]))
        if dist <= self._arrival_m:
            self._indices[agent.uid] = (idx + 1) % len(route)

    def apply(self, env) -> None:
        from envs.JSBSim.systems.command.task_assignment import AssignedTask
        from envs.JSBSim.systems.formation import FormationRole

        phase = str(getattr(env, "_cluster_phase", "")).lower()
        if phase in ("rtb", "complete", "engage", "detect"):
            return

        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is None or not agent.is_alive:
                continue
            role = getattr(agent, "formation_role", FormationRole.FREE)
            gap_wp = self._gap_targets.get(uid)
            if gap_wp is not None:
                agent.assigned_task = AssignedTask.PATROL
                wp = np.asarray(gap_wp, dtype=float).copy()
                hold = getattr(agent, "_patrol_cruise_alt_m", None)
                if hold is not None:
                    wp[2] = float(hold)
                agent.mission_waypoint = clamp_waypoint_neu_for_search(env, agent, wp)
                continue
            key = self._route_key(agent)
            if not key:
                continue
            fid = str(getattr(agent, "formation_id", "") or "")
            formation = getattr(agent, "formation", None)
            if (
                key != uid
                and key == fid
                and not role.is_leader
                and formation_keeps_slots(formation)
            ):
                if formation is not None and hasattr(formation, "get_wingman_desired_world_position"):
                    slot = formation.get_wingman_desired_world_position(agent)
                    if slot is not None:
                        agent.assigned_task = AssignedTask.FORMATION
                        agent.command_tracking_mode = "preset_route"
                        wp = np.asarray(slot, dtype=float).copy()
                        hold = getattr(agent, "_patrol_cruise_alt_m", None)
                        if hold is not None:
                            wp[2] = float(hold)
                        agent.mission_waypoint = wp
                continue
            self._advance_if_arrived(agent)
            route = self._routes[key]
            idx = self._indices.get(uid, 0) % len(route)
            agent.assigned_task = AssignedTask.PATROL
            wp = np.asarray(route[idx], dtype=float).copy()
            hold = getattr(agent, "_patrol_cruise_alt_m", None)
            if hold is None:
                agent._patrol_cruise_alt_m = float(agent.get_position()[2])
                hold = agent._patrol_cruise_alt_m
            wp[2] = float(hold)
            agent.mission_waypoint = clamp_waypoint_neu_for_search(env, agent, wp)
