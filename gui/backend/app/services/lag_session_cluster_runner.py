"""
LAG 集群仿真桥接：Web 仅通过 clustercontrol.SessionRunner 步进（验收红线）。

实现 CAC ClusterJSBSimRunner 的子集 API，供 cluster.py 与 BattlefieldCommandPage 复用。
"""

from __future__ import annotations

import logging
import math
import threading
import time
from copy import deepcopy
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from app.api.v1.websocket import broadcast_battlefield_state, broadcast_sync
from app.services.lag_snapshot_ws_adapter import (
    build_session_overlay_from_task,
    cluster_snapshot_to_ws_state,
    json_safe_float,
    merge_search_session_overlay,
    normalize_cluster_phase,
    _sanitize_float_tree,
)
from envs.JSBSim.systems.cluster_control.mission_profiles import friendly_coalition_for_preset
from clustercontrol.formation_plan_ops import export_friendly_sub_formations
from clustercontrol.overlay import default_search_overlay
from clustercontrol.session import SessionRunner

logger = logging.getLogger(__name__)

DEFAULT_SCENARIO = "3v3/NoWeapon/ClusterSearchUAV"

_TRACK_STRIKE_SCENARIOS = {
    "open_loop": "5v5/NoWeapon/ClusterStrike_Open",
    "software_closed": "5v5/NoWeapon/ClusterStrike_Closed",
    "human_in_loop": "5v5/NoWeapon/ClusterStrike_Human",
}

_AVOIDANCE_SCENARIOS = {
    "open_loop": "5v5/NoWeapon/ClusterAvoidance_Open",
    "software_closed": "5v5/NoWeapon/ClusterAvoidance_Closed",
    "human_in_loop": "5v5/NoWeapon/ClusterAvoidance_Human",
}


def _scenario_for_preset(preset_mission_type: str, decision_mode: str) -> str:
    """Pick base YAML for the preset task template."""
    preset = str(preset_mission_type).strip().lower()
    mode = str(decision_mode).strip().lower()
    if preset == "track_strike":
        return _TRACK_STRIKE_SCENARIOS.get(mode, _TRACK_STRIKE_SCENARIOS["human_in_loop"])
    if preset == "cluster_avoidance":
        return _AVOIDANCE_SCENARIOS.get(mode, _AVOIDANCE_SCENARIOS["open_loop"])
    return DEFAULT_SCENARIO


def _bbox_center_lla(operational_bbox: Dict[str, float]) -> tuple[float, float, float]:
    lon0 = (float(operational_bbox["min_lon"]) + float(operational_bbox["max_lon"])) / 2.0
    lat0 = (float(operational_bbox["min_lat"]) + float(operational_bbox["max_lat"])) / 2.0
    return lon0, lat0, 0.0


def _lla_to_neu_list(
    lat: float,
    lon: float,
    alt_m: float,
    lon0: float,
    lat0: float,
    alt0: float = 0.0,
) -> List[float]:
    from envs.JSBSim.utils.utils import LLA2NEU

    n, e, u = LLA2NEU(float(lon), float(lat), float(alt_m), lon0, lat0, alt0)
    return [float(n), float(e), float(u)]


def _bearing_deg(lat0: float, lon0: float, lat1: float, lon1: float) -> float:
    """Initial bearing from (lat0,lon0) to (lat1,lon1), degrees [0, 360)."""
    phi1 = math.radians(lat0)
    phi2 = math.radians(lat1)
    dlon = math.radians(lon1 - lon0)
    y = math.sin(dlon) * math.cos(phi2)
    x = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlon)
    return (math.degrees(math.atan2(y, x)) + 360.0) % 360.0


def _anchor_avoidance_aircraft_to_patrol(
    aircraft_configs: Optional[Dict[str, Dict[str, Any]]],
    patrol_waypoints: List[Dict[str, float]],
    *,
    alt_m: float = 800.0,
) -> Optional[Dict[str, Dict[str, Any]]]:
    """Place red aircraft at patrol start, heading toward the next waypoint."""
    if not aircraft_configs or not patrol_waypoints:
        return aircraft_configs
    wp0 = patrol_waypoints[0]
    wp1 = patrol_waypoints[1] if len(patrol_waypoints) > 1 else wp0
    lat0 = float(wp0.get("lat", 0.0))
    lon0 = float(wp0.get("lon", 0.0))
    heading = _bearing_deg(
        lat0,
        lon0,
        float(wp1.get("lat", lat0)),
        float(wp1.get("lon", lon0)),
    )
    # Seed a wedge-like footprint (~250 m) so they don't spawn stacked.
    meter_lat = 1.0 / 111_320.0
    meter_lon = 1.0 / max(1e-6, 111_320.0 * math.cos(math.radians(lat0)))
    cross_hdg = math.radians(heading + 90.0)
    along_hdg = math.radians(heading)

    out = deepcopy(aircraft_configs)
    red_uids = sorted(
        uid for uid, cfg in out.items()
        if str((cfg or {}).get("color", "")).lower() == "red"
    )
    spacing_m = 250.0
    for index, uid in enumerate(red_uids):
        cfg = out[uid]
        if not isinstance(cfg, dict):
            continue
        # Match rail-follow wedge: leader at WP0; wingmen trail + left/right.
        if index == 0:
            along_m, cross_m = 0.0, 0.0
        else:
            wi = index - 1
            angle = math.radians(min(30 + 15 * wi, 75))
            offset = (wi + 1) * spacing_m
            along_m = -offset * math.cos(angle)
            cross_m = (-1.0 if wi % 2 == 0 else 1.0) * offset * math.sin(angle)
        init_state = dict(cfg.get("init_state") or {})
        init_state["ic_lat_geod_deg"] = (
            lat0
            + (along_m * math.cos(along_hdg) + cross_m * math.cos(cross_hdg)) * meter_lat
        )
        init_state["ic_long_gc_deg"] = (
            lon0
            + (along_m * math.sin(along_hdg) + cross_m * math.sin(cross_hdg)) * meter_lon
        )
        init_state["ic_h_sl_ft"] = float(alt_m) / 0.3048
        init_state["ic_psi_true_deg"] = heading
        init_state.setdefault("ic_u_fps", 250.0)
        cfg["init_state"] = init_state
        out[uid] = cfg
    return out


def _densify_neu_route(route: List[List[float]], spacing_m: float = 350.0) -> List[List[float]]:
    """Insert waypoints along each segment so early WP capture stays on the drawn polyline."""
    if len(route) < 2:
        return [list(pt) for pt in route]
    out: List[List[float]] = [list(route[0])]
    spacing = max(80.0, float(spacing_m))
    for i in range(len(route) - 1):
        a = route[i]
        b = route[i + 1]
        dx = float(b[0]) - float(a[0])
        dy = float(b[1]) - float(a[1])
        dz = float(b[2]) - float(a[2]) if len(a) > 2 and len(b) > 2 else 0.0
        length = math.hypot(dx, dy)
        if length < 1.0:
            out.append(list(b))
            continue
        steps = max(1, int(math.ceil(length / spacing)))
        for k in range(1, steps + 1):
            t = k / steps
            out.append([
                float(a[0]) + dx * t,
                float(a[1]) + dy * t,
                float(a[2] if len(a) > 2 else 0.0) + dz * t,
            ])
    return out


def _build_avoidance_patrol_routes(
    patrol_waypoints: List[Dict[str, float]],
    operational_bbox: Dict[str, float],
    formations_plan: Optional[List[Dict[str, Any]]],
    aircraft_configs: Optional[Dict[str, Dict[str, Any]]],
    *,
    alt_m: float = 800.0,
) -> Dict[str, List[List[float]]]:
    """Convert Web lat/lon patrol points to NEU patrol_routes keyed by formation/leader/members."""
    if not patrol_waypoints or not operational_bbox:
        return {}
    lon0, lat0, alt0 = _bbox_center_lla(operational_bbox)
    route = [
        _lla_to_neu_list(
            float(wp.get("lat", lat0)),
            float(wp.get("lon", lon0)),
            float(wp.get("alt", alt_m) or alt_m),
            lon0,
            lat0,
            alt0,
        )
        for wp in patrol_waypoints
    ]
    if len(route) < 2:
        return {}
    route = _densify_neu_route(route, spacing_m=350.0)
    keys: List[str] = []
    for plan in formations_plan or []:
        fid = str(plan.get("formation_id") or plan.get("sub_id") or "").strip()
        leader = str(plan.get("leader_id") or "").strip()
        if fid:
            keys.append(fid)
        if leader:
            keys.append(leader)
        for mid in plan.get("member_ids") or []:
            mid_s = str(mid or "").strip()
            if mid_s:
                keys.append(mid_s)
    if not keys and aircraft_configs:
        for uid, cfg in aircraft_configs.items():
            if str(cfg.get("color", "")).lower() != "red":
                continue
            fid = str(cfg.get("formation_id") or "").strip()
            if fid:
                keys.append(fid)
            keys.append(str(uid))
    if not keys:
        keys = ["red_a"]
    return {key: [list(pt) for pt in route] for key in dict.fromkeys(keys)}


def _build_avoidance_threat_zones(
    threat_zones: Optional[List[Dict[str, Any]]],
    operational_bbox: Dict[str, float],
    *,
    alt_m: float = 800.0,
) -> List[Dict[str, Any]]:
    if not threat_zones or not operational_bbox:
        return []
    lon0, lat0, alt0 = _bbox_center_lla(operational_bbox)
    out: List[Dict[str, Any]] = []
    for zone in threat_zones:
        if not isinstance(zone, dict):
            continue
        lat = zone.get("lat")
        lon = zone.get("lon")
        if lat is None or lon is None:
            continue
        out.append({
            "center": _lla_to_neu_list(float(lat), float(lon), alt_m, lon0, lat0, alt0),
            "radius": float(zone.get("radius", 3000.0) or 3000.0),
            "threat_level": float(zone.get("threat_level", 0.8) or 0.8),
            "source_id": str(zone.get("id") or zone.get("source_id") or ""),
            "is_dynamic": False,
        })
    return out


def _default_detection_info(task_id: int) -> Dict[str, Any]:
    return {
        "task_id": task_id,
        "detection_enabled": True,
        "recognition_enabled": True,
        "detection_range_m": 3000.0,
        "detection_range_km": 3.0,
        "detection_capacity": 32,
        "position_error_spec": {"min": -1.0, "max": 1.0, "unit": "m"},
        "fine_position_error_spec": {"min": -0.5, "max": 0.5, "unit": "m"},
        "velocity_error_spec": {"min": -0.5, "max": 0.5, "unit": "m/s"},
        "detected_count": 0,
        "targets": [],
    }


def _default_mesh_network_status(task_id: int) -> Dict[str, Any]:
    return {
        "task_id": task_id,
        "mesh_mode": "decentralized",
        "active_nodes": 0,
        "active_links": 0,
        "avg_latency_ms": 0.0,
        "datalink_loss_count": 0,
        "auto_reposition_enabled": True,
    }


def _live_radar_contact_uids_from_snapshot(
    snapshot: Dict[str, Any],
    blue_uids: set[str],
) -> set[str]:
    """Blue UIDs currently in a friendly radar FOV contact list."""
    contacts: set[str] = set()
    sensors = snapshot.get("sensors") or {}
    if not isinstance(sensors, dict):
        return contacts
    for block in sensors.values():
        if not isinstance(block, dict):
            continue
        radar_raw = block.get("radar") if isinstance(block.get("radar"), dict) else {}
        for contact in list(radar_raw.get("contacts") or block.get("contacts") or []):
            if not isinstance(contact, dict):
                continue
            uid = contact.get("target_uid")
            if uid and str(uid) in blue_uids:
                contacts.add(str(uid))
        for uid in radar_raw.get("tracked_uids") or []:
            if uid and str(uid) in blue_uids:
                contacts.add(str(uid))
    return contacts


def _identified_uids_from_snapshot(snapshot: Dict[str, Any]) -> set[str]:
    """Resolve sticky identified blue UIDs: metrics → live radar → fusion picture.

    Product rule: radar FOV contact counts as identified (show recognition UI).
    """
    blue_uids = {
        str(agent.get("uid"))
        for agent in (snapshot.get("agents") or [])
        if str(agent.get("color", "")).lower() == "blue" and agent.get("uid")
    }
    identified: set[str] = set()

    metrics = snapshot.get("cluster_metrics") or {}
    explicit = metrics.get("identified_target_uids")
    if isinstance(explicit, list) and explicit:
        identified.update(str(uid) for uid in explicit if uid)

    # Live radar FOV contacts also count as identified for detection/recognition UI.
    identified |= _live_radar_contact_uids_from_snapshot(snapshot, blue_uids)

    if identified:
        return identified

    unified = snapshot.get("unified_picture") or {}
    if isinstance(unified, dict):
        for picture in unified.values():
            if not isinstance(picture, dict):
                continue
            for track in picture.get("tracks") or []:
                if not isinstance(track, dict):
                    continue
                uid = track.get("target_uid")
                if not uid or str(uid) not in blue_uids:
                    continue
                sources = [str(s).upper() for s in (track.get("sources") or [])]
                if sources and "RADAR" not in sources:
                    continue
                identified.add(str(uid))
    return identified


def _targets_from_snapshot(snapshot: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Build DetectionInfo targets from LAG cluster snapshot agents/metrics."""
    agents = snapshot.get("agents") or []
    identified_uids = _identified_uids_from_snapshot(snapshot)
    targets: List[Dict[str, Any]] = []
    blue_agents = [
        agent
        for agent in agents
        if str(agent.get("color", "")).lower() == "blue" and agent.get("alive", True)
    ]
    for idx, agent in enumerate(blue_agents):
        uid = str(agent.get("uid") or f"blue-{idx}")
        geodetic = agent.get("geodetic") or [0.0, 0.0, 0.0]
        parts = (list(geodetic) + [0.0, 0.0, 0.0])[:3]
        if not all(math.isfinite(float(v)) for v in parts[:2]):
            continue
        lon = json_safe_float(parts[0])
        lat = json_safe_float(parts[1])
        alt = json_safe_float(parts[2])
        velocity = agent.get("velocity") or [0.0, 0.0, 0.0]
        vx = json_safe_float(velocity[0] if len(velocity) > 0 else 0.0)
        vy = json_safe_float(velocity[1] if len(velocity) > 1 else 0.0)
        vz = json_safe_float(velocity[2] if len(velocity) > 2 else 0.0)
        speed = json_safe_float((vx * vx + vy * vy + vz * vz) ** 0.5)
        recognized = uid in identified_uids
        targets.append(
            {
                "target_id": uid,
                "position": {"lat": lat, "lon": lon, "alt": alt},
                "velocity": {"vx": vx, "vy": vy, "speed": speed},
                "position_error": {"lat": 0.0, "lon": 0.0},
                "fine_position_error": {"lat": 0.0, "lon": 0.0},
                "velocity_error": {"vx": 0.0, "vy": 0.0},
                "target_type": str(agent.get("aircraft_type") or "unknown"),
                "confidence": 0.92 if recognized else 0.65,
                "recognized": recognized,
            }
        )
    return targets


@dataclass
class LagSessionWorker:
    task_id: int
    mission_id: str
    runner: SessionRunner
    thread: threading.Thread
    stop_event: threading.Event
    pause_event: threading.Event
    lock: threading.Lock = field(default_factory=threading.Lock)
    meta: Dict[str, Any] = field(default_factory=dict)
    last_state: Dict[str, Any] = field(default_factory=dict)
    time_scale: float = 1.0
    task_state: str = "running"
    phase: str = "patrol"
    patrol_index: int = 0


class LagSessionClusterRunner:
    """SessionRunner-backed cluster simulation for CAC GUI."""

    def __init__(self) -> None:
        self._workers: Dict[int, LagSessionWorker] = {}
        self._lock = threading.Lock()

    def start_task(
        self,
        *,
        task_id: int,
        mission_id: str,
        formation_type: str,
        execution_mode: str,
        preset_mission_type: str = "search",
        decision_mode: str = "software_closed",
        time_scale: float,
        patrol_waypoints: List[Dict[str, float]],
        operational_bbox: Dict[str, float],
        aircraft_configs: Optional[Dict[str, Dict[str, Any]]],
        force_config: Optional[Dict[str, Any]],
        threat_zones: Optional[List[Dict[str, Any]]] = None,
        auto_avoid_threat_zones: bool = True,
        cluster_config: Any = None,
        formations_plan: Optional[List[Dict[str, Any]]] = None,
        search_route_mode: Optional[str] = None,
        avoidance_path_algorithm: str = "weighted_astar",
    ) -> None:
        self.stop_task(task_id)
        preset = str(preset_mission_type or "search").strip().lower()
        # 突防避障：仅红方，不挂载搜索传感器栈。
        if preset == "cluster_avoidance" and isinstance(aircraft_configs, dict):
            aircraft_configs = {
                uid: cfg for uid, cfg in aircraft_configs.items()
                if str((cfg or {}).get("color", "")).lower() == "red"
            }
            # Spawn on the patrol polyline so guidance starts on-route (not mid-bbox wander).
            aircraft_configs = _anchor_avoidance_aircraft_to_patrol(
                aircraft_configs,
                patrol_waypoints,
                alt_m=800.0,
            )
        overlay = build_session_overlay_from_task(
            operational_bbox=operational_bbox,
            preset_mission_type=preset,
            decision_mode=decision_mode,
            formations_plan=formations_plan,
            force_config=force_config,
            aircraft_configs=aircraft_configs,
            search_route_mode=search_route_mode,
        )
        if preset == "cluster_avoidance":
            # 不用搜索区 mission_geometry（会触发 EO/雷达传感器栈）。
            overlay.pop("mission_geometry", None)
            overlay["disable_search_sensor_stack"] = True

            # 动态威胁来自感知或运行中注入；不启用搜索专用 EO 栈。
            overlay["enable_sensor_system"] = True
            overlay["enable_communication"] = True
            overlay["enable_situation_awareness"] = True
            overlay["recognition_enabled"] = False

            overlay["enable_path_planning"] = True
            overlay["path_planning_mode"] = "threat_avoidance"
            overlay["avoidance_path_algorithm"] = str(
                avoidance_path_algorithm or "weighted_astar"
            )
            overlay["command_path_planning_linkage"] = False

            # 唯一低层引导：BaseEnv rule_only → MissionGuidance。
            overlay["flight_mode"] = "rule_only"
            overlay["enable_action_blender"] = False
            overlay["enable_mission_guidance"] = False

            overlay["enable_formation_system"] = True
            overlay["enable_dynamic_formation"] = True
            overlay["formation_type"] = formation_type or "wedge"
            overlay["formation_target_spacing_m"] = 250
            overlay["altitude_limit"] = 50
            overlay["engagement_rule"] = "WEAPONS_HOLD"

            overlay["fleet"] = {
                "red_count": int((force_config or {}).get("red", {}).get("aircraft_count", 3) or 3),
                "blue_count": 0,
            }
            patrol_routes = _build_avoidance_patrol_routes(
                patrol_waypoints,
                operational_bbox,
                formations_plan,
                aircraft_configs,
            )
            if patrol_routes:
                overlay["patrol_routes"] = patrol_routes
            threat_neu = _build_avoidance_threat_zones(threat_zones, operational_bbox)
            if threat_neu:
                overlay["threat_zones"] = threat_neu
            # 关闭单机雷达显示源；保持起飞点=巡逻起点
            if isinstance(overlay.get("aircraft_configs"), dict):
                anchored = _anchor_avoidance_aircraft_to_patrol(
                    overlay["aircraft_configs"],
                    patrol_waypoints,
                    alt_m=800.0,
                )
                if isinstance(anchored, dict):
                    overlay["aircraft_configs"] = anchored
                for cfg in overlay["aircraft_configs"].values():
                    if isinstance(cfg, dict):
                        cfg["radar_enabled"] = False
                        cfg.pop("radar_model", None)
            if not formations_plan:
                overlay.pop("formations", None)
        elif preset in ("search", "track_strike"):
            # 所有预设任务默认兵力 3v2（红 3 / 蓝 2）
            search_defaults = default_search_overlay(
                red_count=int((force_config or {}).get("red", {}).get("aircraft_count", 3)),
                blue_count=int((force_config or {}).get("blue", {}).get("aircraft_count", 2)),
            )
            if preset == "track_strike":
                search_defaults["engagement_rule"] = (
                    "WEAPONS_HOLD" if decision_mode == "human_in_loop" else "WEAPONS_FREE"
                )
                search_defaults["cluster_preset"] = "track_strike"
                search_defaults["enable_auto_command_execution"] = True
                search_defaults["command_execute_for_leader"] = True
                mg = search_defaults.get("mission_geometry") or {}
                patrol = dict(mg.get("patrol") or {})
                patrol["min_patrol_steps"] = max(int(patrol.get("min_patrol_steps", 250)), 150)
                mg = {**mg, "patrol": patrol}
                identify = dict(mg.get("identify") or {})
                identify["require_all"] = False
                mg = {**mg, "identify": identify}
                search_defaults["mission_geometry"] = mg
            overlay = merge_search_session_overlay(search_defaults, overlay)
            if not formations_plan:
                overlay.pop("formations", None)
            overlay["_trace_task_id"] = task_id
        scenario_name = _scenario_for_preset(preset, decision_mode)
        runner = SessionRunner(
            scenario_name,
            preset_mission_type,
            decision_mode,
            session_overlay=overlay,
        )
        runner.start()
        stop_event = threading.Event()
        pause_event = threading.Event()
        pause_event.set()
        meta = {
            "mission_id": mission_id,
            "formation_type": formation_type,
            "execution_mode": execution_mode,
            "preset_mission_type": preset_mission_type,
            "decision_mode": decision_mode,
            "time_scale": max(0.25, min(8.0, float(time_scale or 1.0))),
            "patrol_waypoints": patrol_waypoints,
            "operational_bbox": operational_bbox,
            "phase": "patrol",
            "task_state": "running",
            "patrol_index": 0,
            "formations_plan": deepcopy(formations_plan) if formations_plan else [],
        }
        worker = LagSessionWorker(
            task_id=task_id,
            mission_id=mission_id,
            runner=runner,
            thread=threading.Thread(
                target=self._run_loop,
                args=(task_id,),
                name=f"lag-session-{task_id}",
                daemon=True,
            ),
            stop_event=stop_event,
            pause_event=pause_event,
            meta=meta,
            time_scale=meta["time_scale"],
        )
        with self._lock:
            self._workers[task_id] = worker
        self._publish_state(worker, force=True)
        worker.thread.start()

    def stop_task(self, task_id: int) -> None:
        with self._lock:
            worker = self._workers.pop(task_id, None)
        if worker is None:
            return
        worker.stop_event.set()
        worker.pause_event.set()
        if worker.thread.is_alive():
            worker.thread.join(timeout=2.0)
        try:
            worker.runner.close()
        except Exception:
            logger.debug("close session runner failed task=%s", task_id, exc_info=True)

    def has_active_worker(self, task_id: int) -> bool:
        worker = self._get_worker(task_id)
        return worker is not None and worker.thread.is_alive()

    def has_worker(self, task_id: int) -> bool:
        return self._get_worker(task_id) is not None

    def ensure_worker_running(self, task_id: int) -> bool:
        """Restart the step thread on an existing SessionRunner without env.reset()."""
        worker = self._get_worker(task_id)
        if worker is None:
            return False
        if worker.task_state == "completed":
            return True
        if not worker.thread.is_alive():
            if worker.task_state == "failed":
                worker.task_state = "running"
                worker.meta["task_state"] = "running"
            self._restart_run_loop(worker)
        return True

    def pause_task(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        with worker.lock:
            worker.task_state = "paused"
            worker.meta["task_state"] = "paused"
        worker.pause_event.clear()
        worker.runner.pause()

    def resume_task(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        if worker.task_state == "completed":
            return
        if not worker.thread.is_alive():
            self._restart_run_loop(worker)
        with worker.lock:
            worker.task_state = "running"
            worker.meta["task_state"] = "running"
        worker.pause_event.set()
        worker.runner.resume()

    def set_time_scale(self, task_id: int, time_scale: float) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        clamped = max(0.25, min(8.0, float(time_scale or 1.0)))
        with worker.lock:
            worker.time_scale = clamped
            worker.meta["time_scale"] = clamped

    def set_phase(
        self,
        task_id: int,
        phase: str,
        *,
        engage_command: Optional[str] = None,
        engage_approved: bool = False,
    ) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        phase_key = str(phase or "patrol").strip().lower()
        with worker.lock:
            worker.phase = phase_key
            worker.meta["phase"] = phase_key
            if engage_command:
                worker.meta["engage_command"] = engage_command
        try:
            worker.runner.set_cluster_phase(
                phase_key,
                engage_approved=engage_approved or phase_key == "engage",
            )
        except Exception:
            logger.debug("set_cluster_phase failed task=%s phase=%s", task_id, phase_key, exc_info=True)
        self._publish_state(worker, force=True)

    def set_engage_approved(self, task_id: int, engage_command: str = "strike") -> None:
        self.set_phase(task_id, "engage", engage_command=engage_command, engage_approved=True)

    def approve_restrike(self, task_id: int) -> None:
        self.set_engage_approved(task_id, engage_command="strike")

    def list_pending_commands(self, task_id: int) -> List[Dict[str, Any]]:
        worker = self._get_worker(task_id)
        if worker is None:
            return []
        try:
            raw = worker.runner.list_pending_commands()
        except Exception:
            logger.debug("list_pending_commands failed task=%s", task_id, exc_info=True)
            return []
        from datetime import datetime, timezone

        now = datetime.now(timezone.utc).isoformat()
        items: List[Dict[str, Any]] = []
        for item in raw:
            if str(item.get("status", "pending")) != "pending":
                continue
            items.append(
                {
                    "command_id": str(item.get("command_id") or ""),
                    "task_id": task_id,
                    "action": str(item.get("action") or "engage"),
                    "payload": dict(item.get("detail") or {}),
                    "status": "pending",
                    "created_at": now,
                }
            )
        return items

    def approve_command(self, task_id: int, command_id: str) -> bool:
        worker = self._get_worker(task_id)
        if worker is None:
            return False
        try:
            approved_action = worker.runner.approve_command(command_id)
        except Exception:
            logger.debug("approve_command failed task=%s cmd=%s", task_id, command_id, exc_info=True)
            return False
        if approved_action == "engage":
            worker.runner.set_cluster_phase("engage", engage_approved=True)
            self._publish_state(worker, force=True)
        elif approved_action in ("focus_recon", "route_replan"):
            self._publish_state(worker, force=True)
        return approved_action is not None

    def set_detection_enabled(self, task_id: int, enabled: bool) -> None:
        return

    def set_recognition_enabled(self, task_id: int, enabled: bool) -> None:
        return

    def update_formation(self, task_id: int, formation_type: str, formation_id: Optional[str] = None) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        with worker.lock:
            worker.meta["formation_type"] = formation_type
            result = worker.runner.apply_override(
                "change_formation",
                {
                    "formation_type": formation_type,
                    "formation_id": formation_id,
                },
            )
            if not result.get("ok"):
                logger.warning(
                    "change_formation failed task=%s formation_id=%s error=%s",
                    task_id,
                    formation_id,
                    result.get("error"),
                )
                return
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)

    def apply_formations_plan(self, task_id: int, plan: List[Dict[str, Any]]) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            raise ValueError("cluster runner not active")
        with worker.lock:
            coalition = friendly_coalition_for_preset(worker.meta.get("preset_mission_type"))
            worker.meta["formations_plan"] = deepcopy(plan)
            result = worker.runner.apply_override(
                "apply_formations_plan",
                {
                    "plan": plan,
                    "coalition": coalition,
                    "reason": "manual",
                    "hold_adaptation_steps": 120,
                },
            )
            if not result.get("ok"):
                raise ValueError(str(result.get("error") or "apply_formations_plan_failed"))
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)

    def approve_route_replan(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        with worker.lock:
            pending = worker.runner.list_pending_commands()
            command = next(
                (
                    item
                    for item in pending
                    if item.get("action") == "route_replan"
                    and item.get("status", "pending") == "pending"
                ),
                None,
            )
            if command:
                worker.runner.approve_command(str(command["command_id"]))
                snapshot = worker.runner.get_snapshot()
            else:
                snapshot = None
        self._publish_state(worker, snapshot=snapshot, force=True)

    def clear_route_replan_pending(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        with worker.lock:
            for item in worker.runner.list_pending_commands():
                if item.get("action") == "route_replan":
                    worker.runner.reject_command(str(item["command_id"]))
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)

    def auto_reposition(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        with worker.lock:
            worker.runner.force_avoidance_replan()
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)

    def update_avoidance_threats(
        self,
        task_id: int,
        threat_zones: List[Dict[str, Any]],
    ) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            raise ValueError("cluster runner not active")
        bbox = worker.meta.get("operational_bbox") or {}
        neu_zones = _build_avoidance_threat_zones(threat_zones, bbox)
        with worker.lock:
            worker.runner.update_avoidance_threats(neu_zones)
            worker.meta["threat_zones"] = deepcopy(threat_zones)
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)

    def latest_state(self, task_id: int) -> Dict[str, Any]:
        worker = self._get_worker(task_id)
        if worker is None:
            return {}
        with worker.lock:
            return deepcopy(worker.last_state)

    def get_detection_info(self, task_id: int) -> Dict[str, Any]:
        info = _default_detection_info(task_id)
        worker = self._get_worker(task_id)
        if worker is None:
            return info
        try:
            snapshot = worker.runner.get_snapshot()
        except Exception:
            logger.debug("get_snapshot failed for detection_info task=%s", task_id, exc_info=True)
            return info
        targets = _targets_from_snapshot(snapshot)
        info["targets"] = targets[: info["detection_capacity"]]
        info["detected_count"] = len(info["targets"])
        sensors = snapshot.get("sensors") or {}
        if isinstance(sensors, dict):
            for block in sensors.values():
                if isinstance(block, dict) and block.get("detection_range_m"):
                    info["detection_range_m"] = json_safe_float(block["detection_range_m"], info["detection_range_m"])
                    info["detection_range_km"] = round(info["detection_range_m"] / 1000.0, 2)
                    break
        return _sanitize_float_tree(info)

    def get_mesh_network_status(self, task_id: int) -> Dict[str, Any]:
        status = _default_mesh_network_status(task_id)
        worker = self._get_worker(task_id)
        if worker is None:
            return status
        try:
            snapshot = worker.runner.get_snapshot()
        except Exception:
            return status
        agents = snapshot.get("agents") or []
        alive = [agent for agent in agents if agent.get("alive", True)]
        status["active_nodes"] = len(alive)
        from app.services.lag_snapshot_ws_adapter import comm_links_from_snapshot

        status["active_links"] = len(comm_links_from_snapshot(snapshot))
        comm_network = snapshot.get("comm_network") if isinstance(snapshot.get("comm_network"), dict) else {}
        latencies = [
            float(entry.get("latency_ms") or 0.0)
            for entry in comm_network.values()
            if isinstance(entry, dict) and str(entry.get("link_state", "up")) != "down"
        ]
        if latencies:
            status["avg_latency_ms"] = round(sum(latencies) / len(latencies), 1)
        return status

    def get_recognition_windows(self, task_id: int) -> List[Dict[str, Any]]:
        info = self.get_detection_info(task_id)
        if not info.get("recognition_enabled", True):
            return []
        windows: List[Dict[str, Any]] = []
        for idx, target in enumerate(info.get("targets") or []):
            if not target.get("recognized"):
                continue
            target_id = str(target.get("target_id") or f"target_{idx}")
            windows.append(
                {
                    "window_id": f"rw_{task_id}_{target_id}",
                    "target_id": target_id,
                    "target_type": target.get("target_type", "unknown"),
                    "confidence": json_safe_float(target.get("confidence"), 0.0),
                    "recognized": True,
                    "position": target.get("position") or {},
                    "video_feed_url": f"/api/v1/cluster/tasks/{task_id}/video/{target_id}",
                    "thumbnail_url": f"/api/v1/cluster/tasks/{task_id}/thumbnail/{target_id}",
                }
            )
        return windows

    def get_sub_formations(self, task_id: int) -> List[Dict[str, Any]]:
        """Read sub-formations from live FormationManager (CAC cluster_jsbsim_runner pattern)."""
        worker = self._get_worker(task_id)
        if worker is None:
            return []
        with worker.lock:
            env = worker.runner.env
            coalition = friendly_coalition_for_preset(worker.meta.get("preset_mission_type"))
            if env is not None:
                subs = export_friendly_sub_formations(env, coalition)
                if subs:
                    return subs
            plan = worker.meta.get("formations_plan") or []
            if isinstance(plan, list) and plan:
                normalized: List[Dict[str, Any]] = []
                for group in plan:
                    if not isinstance(group, dict):
                        continue
                    sub_id = str(group.get("sub_id") or group.get("formation_id") or "")
                    if not sub_id:
                        continue
                    member_ids = [str(uid) for uid in (group.get("member_ids") or []) if uid]
                    leader_id = str(group.get("leader_id") or (member_ids[0] if member_ids else ""))
                    normalized.append(
                        {
                            "sub_id": sub_id,
                            "formation_type": str(group.get("formation_type") or "wedge"),
                            "member_ids": member_ids,
                            "leader_id": leader_id or None,
                        }
                    )
                if normalized:
                    return normalized
            state = deepcopy(worker.last_state)
        raw = state.get("cluster_formations") or []
        normalized = []
        for group in raw:
            if not isinstance(group, dict):
                continue
            normalized.append(
                {
                    "sub_id": str(group.get("sub_id") or group.get("formation_id") or ""),
                    "formation_type": str(group.get("formation_type") or "wedge"),
                    "member_ids": list(group.get("member_ids") or []),
                    "leader_id": group.get("leader_id"),
                }
            )
        return [item for item in normalized if item["sub_id"]]

    def get_trace_path(self, task_id: int) -> Optional[str]:
        worker = self._get_worker(task_id)
        if worker is None:
            return None
        return worker.runner.trace_path

    def get_trace_tail(self, task_id: int, tail: int = 50) -> List[Dict[str, Any]]:
        import json
        from pathlib import Path

        path = self.get_trace_path(task_id)
        if not path:
            return []
        trace_file = Path(path)
        if not trace_file.exists():
            return []
        lines = trace_file.read_text(encoding="utf-8").strip().splitlines()
        records: List[Dict[str, Any]] = []
        for line in lines[-max(1, int(tail)) :]:
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError:
                continue
        return records

    def apply_search_override(self, task_id: int, command: str, payload: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        worker = self._get_worker(task_id)
        if worker is None:
            return {"ok": False, "error": "task_not_running"}
        with worker.lock:
            result = worker.runner.apply_override(command, payload)
            snapshot = worker.runner.get_snapshot()
        self._publish_state(worker, snapshot=snapshot, force=True)
        return result

    def split_formation_via_service(self, task_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        return self.apply_search_override(task_id, "split_formation", payload)

    def merge_formations_via_service(self, task_id: int, payload: Dict[str, Any]) -> Dict[str, Any]:
        return self.apply_search_override(task_id, "merge_formations", payload)

    def _get_worker(self, task_id: int) -> Optional[LagSessionWorker]:
        with self._lock:
            return self._workers.get(task_id)

    def _restart_run_loop(self, worker: LagSessionWorker) -> None:
        """Spawn a new step thread when the previous loop exited after an error."""
        worker.stop_event.clear()
        worker.thread = threading.Thread(
            target=self._run_loop,
            args=(worker.task_id,),
            name=f"lag-session-{worker.task_id}",
            daemon=True,
        )
        worker.thread.start()

    def _run_loop(self, task_id: int) -> None:
        worker = self._get_worker(task_id)
        if worker is None:
            return
        base_interval = 0.1
        while not worker.stop_event.is_set():
            if not worker.pause_event.is_set():
                time.sleep(0.05)
                continue
            try:
                snaps = worker.runner.step(1)
                if snaps:
                    self._publish_state(worker, snapshot=snaps[-1])
                if worker.runner.is_mission_finished():
                    with worker.lock:
                        worker.task_state = "completed"
                        worker.meta["task_state"] = "completed"
                        worker.phase = "completed"
                        worker.meta["phase"] = "completed"
                    self._publish_state(worker, snapshot=snaps[-1] if snaps else None, force=True)
                    break
            except Exception:
                logger.exception("LAG session step failed task=%s", task_id)
                with worker.lock:
                    if worker.task_state != "completed":
                        worker.task_state = "failed"
                        worker.meta["task_state"] = "failed"
                self._publish_state(worker, force=True)
                break
            with worker.lock:
                scale = worker.time_scale
            time.sleep(base_interval / max(scale, 0.25))

    def _publish_state(
        self,
        worker: LagSessionWorker,
        *,
        snapshot: Optional[Dict[str, Any]] = None,
        force: bool = False,
    ) -> None:
        if snapshot is None:
            snapshot = worker.runner.get_snapshot()
        with worker.lock:
            meta = dict(worker.meta)
            meta["task_state"] = worker.task_state
            meta["patrol_index"] = worker.patrol_index
            meta["time_scale"] = worker.time_scale
            cluster = snapshot.get("cluster") or {}
            if cluster.get("phase"):
                worker.phase = normalize_cluster_phase(str(cluster["phase"]))
            meta["phase"] = worker.phase
        state = cluster_snapshot_to_ws_state(snapshot, task_meta=meta)
        with worker.lock:
            worker.last_state = deepcopy(state)
            worker.meta["battlefield_events"] = state.get("events") or []
            mission_id = worker.mission_id
        if force or state.get("aircrafts"):
            broadcast_sync(broadcast_battlefield_state(mission_id, state))
