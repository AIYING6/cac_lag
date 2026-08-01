"""Search coverage grid — aligned with cluster_search_acceptance_spec G1."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Mapping, Optional, Set, Tuple

# Keep patrol legs inside the search rectangle so fixed-wing guidance does not
# overshoot the border and appear to "bounce" at the operational bbox edge.
# Fallback when mission_geometry / sensor params are unavailable.
DEFAULT_ROUTE_INSET_RATIO = 0.05


def _meters_to_lat_delta(meters: float) -> float:
    return float(meters) / 111320.0


def _meters_to_lon_delta(meters: float, lat: float) -> float:
    return float(meters) / (111320.0 * max(math.cos(math.radians(lat)), 0.2))


def _bbox_edges_align(a: float, b: float, *, tol: float = 1e-7) -> bool:
    return abs(float(a) - float(b)) <= tol


def inset_bbox_by_meters(
    bbox: Mapping[str, float],
    *,
    lat_inset_m: float,
    lon_inset_m: float,
    outer_bbox: Optional[Mapping[str, float]] = None,
) -> Dict[str, float]:
    """Shrink bbox inward by sensor reach; only outer edges inset when ``outer_bbox`` given."""
    min_lat = float(bbox["min_lat"])
    max_lat = float(bbox["max_lat"])
    min_lon = float(bbox["min_lon"])
    max_lon = float(bbox["max_lon"])
    lat_mid = (min_lat + max_lat) / 2.0
    dlat = _meters_to_lat_delta(max(0.0, lat_inset_m))
    dlon = _meters_to_lon_delta(max(0.0, lon_inset_m), lat_mid)

    if outer_bbox is not None:
        o_min_lat = float(outer_bbox["min_lat"])
        o_max_lat = float(outer_bbox["max_lat"])
        o_min_lon = float(outer_bbox["min_lon"])
        o_max_lon = float(outer_bbox["max_lon"])
        if _bbox_edges_align(min_lat, o_min_lat):
            min_lat += dlat
        if _bbox_edges_align(max_lat, o_max_lat):
            max_lat -= dlat
        if _bbox_edges_align(min_lon, o_min_lon):
            min_lon += dlon
        if _bbox_edges_align(max_lon, o_max_lon):
            max_lon -= dlon
    else:
        min_lat += dlat
        max_lat -= dlat
        min_lon += dlon
        max_lon -= dlon

    if min_lat >= max_lat or min_lon >= max_lon:
        lat_span = float(bbox["max_lat"]) - float(bbox["min_lat"])
        lon_span = float(bbox["max_lon"]) - float(bbox["min_lon"])
        shrink_lat = lat_span * 0.35 / 2.0
        shrink_lon = lon_span * 0.35 / 2.0
        min_lat = float(bbox["min_lat"]) + shrink_lat
        max_lat = float(bbox["max_lat"]) - shrink_lat
        min_lon = float(bbox["min_lon"]) + shrink_lon
        max_lon = float(bbox["max_lon"]) - shrink_lon

    return {
        "min_lat": min_lat,
        "max_lat": max_lat,
        "min_lon": min_lon,
        "max_lon": max_lon,
    }


def search_area_to_bbox(search_area: Dict[str, Any]) -> Dict[str, float]:
    center = search_area.get("center") or [120.0, 60.05]
    lon, lat = float(center[0]), float(center[1])
    width_km = float(search_area.get("width_km", 40.0))
    height_km = float(search_area.get("height_km", 40.0))
    lat_delta = height_km / 2.0 / 111.0
    lon_delta = width_km / 2.0 / (111.0 * max(math.cos(math.radians(lat)), 0.2))
    return {
        "min_lat": lat - lat_delta,
        "max_lat": lat + lat_delta,
        "min_lon": lon - lon_delta,
        "max_lon": lon + lon_delta,
    }


def inset_bbox(bbox: Mapping[str, float], inset_ratio: float = DEFAULT_ROUTE_INSET_RATIO) -> Dict[str, float]:
    """Shrink a lat/lon bbox inward for patrol route generation."""
    ratio = max(0.0, min(0.45, float(inset_ratio)))
    min_lat = float(bbox["min_lat"])
    max_lat = float(bbox["max_lat"])
    min_lon = float(bbox["min_lon"])
    max_lon = float(bbox["max_lon"])
    lat_span = max_lat - min_lat
    lon_span = max_lon - min_lon
    if lat_span <= 0.0 or lon_span <= 0.0:
        return {
            "min_lat": min_lat,
            "max_lat": max_lat,
            "min_lon": min_lon,
            "max_lon": max_lon,
        }
    dlat = lat_span * ratio / 2.0
    dlon = lon_span * ratio / 2.0
    return {
        "min_lat": min_lat + dlat,
        "max_lat": max_lat - dlat,
        "min_lon": min_lon + dlon,
        "max_lon": max_lon - dlon,
    }


def patrol_route_bbox(
    search_area: Mapping[str, Any],
    inset_ratio: Optional[float] = None,
    *,
    mission_geometry: Optional[Mapping[str, Any]] = None,
    env=None,
    sample_agent=None,
    outer_search_area: Optional[Mapping[str, Any]] = None,
) -> Dict[str, float]:
    """BBox for patrol legs — inset so sensor outer edge stays inside search bounds."""
    area_bbox = search_area_to_bbox(dict(search_area))
    outer_bbox = (
        search_area_to_bbox(dict(outer_search_area))
        if outer_search_area is not None
        else area_bbox
    )

    if mission_geometry is not None:
        from .patrol_geometry import resolve_patrol_boundary_inset_m

        lat_inset_m, lon_inset_m, _meta = resolve_patrol_boundary_inset_m(
            mission_geometry,
            env=env,
            sample_agent=None,
        )
        return inset_bbox_by_meters(
            area_bbox,
            lat_inset_m=lat_inset_m,
            lon_inset_m=lon_inset_m,
            outer_bbox=outer_bbox if outer_search_area is not None else None,
        )

    ratio = DEFAULT_ROUTE_INSET_RATIO if inset_ratio is None else float(inset_ratio)
    return inset_bbox(area_bbox, ratio)


def init_coverage_grid(
    bbox: Dict[str, float],
    *,
    rows: int = 6,
    cols: int = 6,
) -> Dict[str, Any]:
    return {
        "rows": max(2, int(rows)),
        "cols": max(2, int(cols)),
        "min_lat": float(bbox["min_lat"]),
        "max_lat": float(bbox["max_lat"]),
        "min_lon": float(bbox["min_lon"]),
        "max_lon": float(bbox["max_lon"]),
        "covered": set(),  # type: Set[Tuple[int, int]]
    }


def init_grid_from_mission_geometry(mission_geometry: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not mission_geometry:
        return None
    search = mission_geometry.get("search_area")
    if not isinstance(search, dict):
        return None
    bbox = search_area_to_bbox(search)
    cell_km = float((mission_geometry.get("coverage") or {}).get("grid_cell_km", 2.0))
    cols = max(2, int(round(float(search.get("width_km", 40.0)) / cell_km)))
    rows = max(2, int(round(float(search.get("height_km", 40.0)) / cell_km)))
    return init_coverage_grid(bbox, rows=rows, cols=cols)


_EARTH_RADIUS_M = 6371000.0


def _cell_for_point(grid: Dict[str, Any], lat: float, lon: float) -> Optional[Tuple[int, int]]:
    min_lat = float(grid["min_lat"])
    max_lat = float(grid["max_lat"])
    min_lon = float(grid["min_lon"])
    max_lon = float(grid["max_lon"])
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    if max_lat <= min_lat or max_lon <= min_lon:
        return None
    if lat < min_lat or lat > max_lat or lon < min_lon or lon > max_lon:
        return None
    row = min(rows - 1, max(0, int((lat - min_lat) / (max_lat - min_lat) * rows)))
    col = min(cols - 1, max(0, int((lon - min_lon) / (max_lon - min_lon) * cols)))
    return row, col


def _cell_center(grid: Dict[str, Any], row: int, col: int) -> Tuple[float, float]:
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    min_lat = float(grid["min_lat"])
    max_lat = float(grid["max_lat"])
    min_lon = float(grid["min_lon"])
    max_lon = float(grid["max_lon"])
    lat_step = (max_lat - min_lat) / rows
    lon_step = (max_lon - min_lon) / cols
    return min_lat + (row + 0.5) * lat_step, min_lon + (col + 0.5) * lon_step


def _meters_between_points(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    return 2.0 * _EARTH_RADIUS_M * math.atan2(math.sqrt(a), math.sqrt(max(1e-12, 1.0 - a)))


def _bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_lon = math.radians(lon2 - lon1)
    y = math.sin(d_lon) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(d_lon)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def _angular_delta_deg(a: float, b: float) -> float:
    return abs((a - b + 180.0) % 360.0 - 180.0)


def mark_coverage_omni_disk(
    grid: Dict[str, Any],
    lat: float,
    lon: float,
    *,
    range_m: float,
) -> None:
    if range_m <= 0.0:
        return
    covered: Set[Tuple[int, int]] = grid["covered"]
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    for row in range(rows):
        for col in range(cols):
            if (row, col) in covered:
                continue
            clat, clon = _cell_center(grid, row, col)
            if _meters_between_points(lat, lon, clat, clon) <= range_m:
                covered.add((row, col))


def mark_coverage_sensor_sector(
    grid: Dict[str, Any],
    lat: float,
    lon: float,
    *,
    heading_deg: float,
    range_m: float,
    azimuth_fov_deg: float = 120.0,
) -> None:
    if range_m <= 0.0:
        return
    if float(azimuth_fov_deg) >= 359.0:
        mark_coverage_omni_disk(grid, lat, lon, range_m=range_m)
        return
    covered: Set[Tuple[int, int]] = grid["covered"]
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    half_fov = max(5.0, float(azimuth_fov_deg)) / 2.0
    for row in range(rows):
        for col in range(cols):
            if (row, col) in covered:
                continue
            clat, clon = _cell_center(grid, row, col)
            if _meters_between_points(lat, lon, clat, clon) > range_m:
                continue
            bearing = _bearing_deg(lat, lon, clat, clon)
            if _angular_delta_deg(bearing, heading_deg) <= half_fov:
                covered.add((row, col))


def mark_coverage_along_segment(
    grid: Dict[str, Any],
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
    *,
    heading_deg: float,
    range_m: float,
    azimuth_fov_deg: float = 120.0,
    sample_spacing_m: float = 400.0,
) -> None:
    dist_m = _meters_between_points(lat1, lon1, lat2, lon2)
    if not math.isfinite(dist_m):
        return
    if dist_m <= sample_spacing_m:
        mark_coverage_sensor_sector(
            grid, lat2, lon2, heading_deg=heading_deg, range_m=range_m, azimuth_fov_deg=azimuth_fov_deg
        )
        return
    steps = max(2, int(math.ceil(dist_m / sample_spacing_m)))
    for idx in range(steps + 1):
        t = idx / steps
        lat = lat1 + (lat2 - lat1) * t
        lon = lon1 + (lon2 - lon1) * t
        mark_coverage_sensor_sector(
            grid, lat, lon, heading_deg=heading_deg, range_m=range_m, azimuth_fov_deg=azimuth_fov_deg
        )


def coverage_ratio(grid: Optional[Dict[str, Any]]) -> float:
    if not grid:
        return 0.0
    total = int(grid["rows"]) * int(grid["cols"])
    if total <= 0:
        return 0.0
    return float(len(grid["covered"])) / float(total)


def gap_metrics(grid: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    """Uncovered region stats for R3 gap replan."""
    if not grid:
        return {
            "uncovered_ratio": 0.0,
            "uncovered_count": 0,
            "gap_center_lat": None,
            "gap_center_lon": None,
        }
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    total = rows * cols
    covered: Set[Tuple[int, int]] = grid.get("covered") or set()
    uncovered: List[Tuple[int, int]] = [
        (row, col) for row in range(rows) for col in range(cols) if (row, col) not in covered
    ]
    if total <= 0 or not uncovered:
        return {
            "uncovered_ratio": 0.0,
            "uncovered_count": 0,
            "gap_center_lat": None,
            "gap_center_lon": None,
        }
    centers = [_cell_center(grid, row, col) for row, col in uncovered]
    lat = sum(c[0] for c in centers) / len(centers)
    lon = sum(c[1] for c in centers) / len(centers)
    sec_lat, sec_lon = None, None
    if len(uncovered) > 1:
        far_row, far_col = max(
            uncovered,
            key=lambda rc: _meters_between_points(lat, lon, *_cell_center(grid, rc[0], rc[1])),
        )
        sec_lat, sec_lon = _cell_center(grid, far_row, far_col)
    return {
        "uncovered_ratio": float(len(uncovered)) / float(total),
        "uncovered_count": len(uncovered),
        "gap_center_lat": lat,
        "gap_center_lon": lon,
        "gap_secondary_lat": sec_lat,
        "gap_secondary_lon": sec_lon,
    }


def coverage_grid_cells(grid: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
    if not grid:
        return []
    rows = int(grid["rows"])
    cols = int(grid["cols"])
    min_lat = float(grid["min_lat"])
    max_lat = float(grid["max_lat"])
    min_lon = float(grid["min_lon"])
    max_lon = float(grid["max_lon"])
    lat_step = (max_lat - min_lat) / rows
    lon_step = (max_lon - min_lon) / cols
    covered: Set[Tuple[int, int]] = grid.get("covered") or set()
    cells: List[Dict[str, Any]] = []
    for row in range(rows):
        for col in range(cols):
            cells.append(
                {
                    "row": row,
                    "col": col,
                    "covered": (row, col) in covered,
                    "bounds": {
                        "min_lat": min_lat + row * lat_step,
                        "max_lat": min_lat + (row + 1) * lat_step,
                        "min_lon": min_lon + col * lon_step,
                        "max_lon": min_lon + (col + 1) * lon_step,
                    },
                }
            )
    return cells


_UAV_SEARCH_FW_RANGE_M = 3000.0
_UAV_SEARCH_RW_RANGE_M = 2200.0


def _agent_uid(agent) -> str:
    return str(getattr(agent, "uid", "") or getattr(agent, "id", "") or "")


def _configured_radar(agent, env) -> tuple[float, float]:
    """Resolve range/FOV from aircraft system_configs when sensor state is unavailable."""
    if env is None:
        return _UAV_SEARCH_FW_RANGE_M, 75.0
    uid = _agent_uid(agent)
    if not uid:
        return _UAV_SEARCH_FW_RANGE_M, 75.0
    try:
        system_configs = getattr(env, "system_configs", None)
        if system_configs is None:
            return _UAV_SEARCH_FW_RANGE_M, 75.0
        aircraft_cfg = system_configs.get_aircraft(uid)
        if not aircraft_cfg.radar_enabled:
            return 0.0, 0.0
        radar_cfg = system_configs.get_radar(aircraft_cfg.radar_model)
        return float(radar_cfg.max_range), float(radar_cfg.azimuth_fov)
    except (KeyError, AttributeError):
        return _UAV_SEARCH_FW_RANGE_M, 75.0


def _radar_range_m(agent, env=None, *, fallback_m: float = _UAV_SEARCH_FW_RANGE_M) -> float:
    ss = getattr(agent, "sensor_system", None)
    if ss is None:
        range_m, _ = _configured_radar(agent, env)
        return range_m if range_m > 0.0 else fallback_m
    radar = getattr(ss, "radar", None)
    if radar is None:
        range_m, _ = _configured_radar(agent, env)
        return range_m if range_m > 0.0 else fallback_m
    cfg = getattr(radar, "config", None) or getattr(radar, "_config", None)
    if cfg is not None:
        val = float(getattr(cfg, "max_range", 0.0) or 0.0)
        if val > 0.0:
            return val
    val = float(getattr(radar, "max_range", 0.0) or 0.0)
    if val > 0.0:
        return val
    range_m, _ = _configured_radar(agent, env)
    return range_m if range_m > 0.0 else fallback_m


def _radar_azimuth_fov_deg(agent, fallback: float, env=None) -> float:
    ss = getattr(agent, "sensor_system", None)
    if ss is None:
        _, fov = _configured_radar(agent, env)
        return fov if fov > 0.0 else fallback
    radar = getattr(ss, "radar", None)
    if radar is None:
        _, fov = _configured_radar(agent, env)
        return fov if fov > 0.0 else fallback
    cfg = getattr(radar, "config", None) or getattr(radar, "_config", None)
    if cfg is not None:
        val = float(getattr(cfg, "azimuth_fov", 0.0) or 0.0)
        if val > 0.0:
            return val
    _, fov = _configured_radar(agent, env)
    return fov if fov > 0.0 else fallback


def _coverage_sensor_params(agent, tracker: "SearchCoverageTracker", env=None) -> tuple[float, float]:
    """Range + azimuth FOV for coverage paint — prefer onboard radar model params."""
    from envs.JSBSim.systems.command.tracking_modes import agent_is_rotary_wing

    range_m = _radar_range_m(agent, env, fallback_m=tracker._rotary_scan_range_m)
    if tracker._coverage_max_range_m is not None:
        range_m = min(range_m, tracker._coverage_max_range_m)
    fov = _radar_azimuth_fov_deg(agent, tracker._azimuth_fov_deg, env)
    if agent_is_rotary_wing(agent):
        vel = agent.get_velocity()
        horiz_speed = float((vel[0] ** 2 + vel[1] ** 2) ** 0.5)
        if horiz_speed < tracker._rotary_omni_speed_mps:
            fov = tracker._rotary_scan_fov_deg
            range_m = min(range_m, tracker._rotary_scan_range_m)
    return range_m, fov


class SearchCoverageTracker:
    """Updates coverage grid from red aircraft radar sweeps each step."""

    def __init__(self) -> None:
        self._grid: Optional[Dict[str, Any]] = None
        self._last_geo: Dict[str, Tuple[float, float]] = {}
        self._threshold = 0.85
        self._azimuth_fov_deg = 120.0
        self._sample_spacing_m = 400.0
        self._rotary_omni_speed_mps = 25.0
        self._rotary_scan_fov_deg = 360.0
        self._rotary_scan_range_m = 3000.0
        self._coverage_max_range_m: Optional[float] = None

    def reset(self, env) -> None:
        self._last_geo.clear()
        mg = getattr(getattr(env, "config", None), "mission_geometry", None)
        self._grid = init_grid_from_mission_geometry(mg if isinstance(mg, dict) else None)
        if isinstance(mg, dict):
            cov = mg.get("coverage") or {}
            self._threshold = float(cov.get("threshold", 0.85))
            self._azimuth_fov_deg = float(cov.get("azimuth_fov_deg", 120.0))
            self._sample_spacing_m = float(cov.get("sample_spacing_m", 400.0))
            self._rotary_omni_speed_mps = float(cov.get("rotary_omni_speed_mps", 25.0))
            self._rotary_scan_fov_deg = float(cov.get("rotary_scan_fov_deg", 360.0))
            self._rotary_scan_range_m = float(cov.get("rotary_scan_range_m", 3000.0))
            cap = cov.get("coverage_max_range_m")
            self._coverage_max_range_m = float(cap) if cap is not None else None

    def _mark_agent(self, agent, lat: float, lon: float, heading: float, prev, env) -> None:
        eff_range, fov = _coverage_sensor_params(agent, self, env)
        if prev is not None:
            mark_coverage_along_segment(
                self._grid,
                prev[1],
                prev[0],
                lat,
                lon,
                heading_deg=heading,
                range_m=eff_range,
                azimuth_fov_deg=fov,
                sample_spacing_m=self._sample_spacing_m,
            )
        else:
            mark_coverage_sensor_sector(
                self._grid,
                lat,
                lon,
                heading_deg=heading,
                range_m=eff_range,
                azimuth_fov_deg=fov,
            )

    @property
    def enabled(self) -> bool:
        return self._grid is not None

    @property
    def threshold(self) -> float:
        return self._threshold

    @property
    def grid(self) -> Optional[Dict[str, Any]]:
        return self._grid

    def gap_metrics(self) -> Dict[str, Any]:
        return gap_metrics(self._grid)

    def ratio(self) -> float:
        return coverage_ratio(self._grid)

    def update(self, env) -> None:
        if self._grid is None:
            return
        ego_ids = list(getattr(env, "ego_ids", []) or [])
        for uid in ego_ids:
            agent = env.agents.get(uid)
            if agent is None or not getattr(agent, "is_alive", True):
                continue
            lon, lat, _ = agent.get_geodetic()
            if not (math.isfinite(lon) and math.isfinite(lat)):
                continue
            heading = float(agent.get_rpy()[2] * 180.0 / math.pi)
            prev = self._last_geo.get(uid)
            self._mark_agent(agent, lat, lon, heading, prev, env)
            self._last_geo[uid] = (float(lon), float(lat))

    def export_cells(self) -> List[Dict[str, Any]]:
        return coverage_grid_cells(self._grid)

    def summary(self) -> Dict[str, Any]:
        ratio = self.ratio()
        grid = self._grid or {}
        total = int(grid.get("rows", 0)) * int(grid.get("cols", 0))
        covered = len(grid.get("covered") or set()) if grid else 0
        return {
            "enabled": self.enabled,
            "coverage_ratio": round(ratio, 4),
            "coverage_percent": round(ratio * 100.0, 1),
            "covered_cells": covered,
            "total_cells": total,
            "target_ratio": self._threshold,
            "target_met": ratio >= self._threshold,
        }
