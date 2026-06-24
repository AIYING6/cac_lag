"""Environment-level path planning coordinator (CAC-aligned, LAG coordinator pattern)."""

from typing import Any, Dict, List, Optional

import numpy as np

from ...system_configs.scenario_loader import SystemConfigBundle
from ..command.task_assignment import AssignedTask
from ..formation import FormationRole
from .planner import PathPlanner, PathPlannerMode, ThreatZone

_PHASE_TO_PLANNER_MODE = {
    "patrol": PathPlannerMode.OPTIMAL_FUEL,
    "monitor": PathPlannerMode.OPTIMAL_FUEL,
    "formation": PathPlannerMode.OPTIMAL_FUEL,
    "approach": PathPlannerMode.OPTIMAL_TIME,
    "attack": PathPlannerMode.THREAT_AVOIDANCE,
    "engage": PathPlannerMode.THREAT_AVOIDANCE,
    "evade": PathPlannerMode.THREAT_AVOIDANCE,
    "rtb": PathPlannerMode.DIRECT,
    "defend": PathPlannerMode.THREAT_AVOIDANCE,
}


def _parse_route_points(raw_points: List) -> List[np.ndarray]:
    points = []
    for item in raw_points or []:
        arr = np.asarray(item, dtype=float)
        if arr.shape[0] >= 3:
            points.append(arr[:3].copy())
    return points


def _parse_threat_zones(raw_zones: List) -> List[ThreatZone]:
    zones = []
    for item in raw_zones or []:
        if not isinstance(item, dict):
            continue
        center = item.get("center")
        if center is None:
            continue
        zones.append(
            ThreatZone(
                center=np.asarray(center, dtype=float),
                radius=float(item.get("radius", 3000.0)),
                threat_level=float(item.get("threat_level", 1.0)),
                source_id=str(item.get("source_id", "")),
                is_dynamic=bool(item.get("is_dynamic", False)),
            )
        )
    return zones


class PathPlanningCoordinator:
    """Attach per-aircraft path planners and publish planned waypoints."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._planners: Dict[str, PathPlanner] = {}
        self._patrol_routes: Dict[str, List[np.ndarray]] = {}
        self._patrol_index: Dict[str, int] = {}
        self._static_threat_zones: List[ThreatZone] = []
        self._last_goal: Dict[str, Optional[np.ndarray]] = {}

    @property
    def enabled(self) -> bool:
        return bool(getattr(self.system_configs.get_combat(), "enable_path_planning", False))

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "PathPlanningCoordinator":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._planners.clear()
        self._patrol_index.clear()
        self._last_goal.clear()
        if not self.enabled:
            return

        combat = self.system_configs.get_combat()
        mode = PathPlanner.mode_from_string(getattr(combat, "path_planning_mode", "threat_avoidance"))
        static_zones = _parse_threat_zones(getattr(env.config, "threat_zones", []) or [])
        self._static_threat_zones = static_zones
        self._patrol_routes = self._load_patrol_routes(env)

        for uid in env.agents.keys():
            planner = PathPlanner(combat)
            planner.mode = mode
            planner.set_threat_zones(list(static_zones))
            self._planners[uid] = planner
            self._patrol_index[uid] = 0
            self._last_goal[uid] = None
            env.agents[uid].path_goal = None

    def _load_patrol_routes(self, env) -> Dict[str, List[np.ndarray]]:
        routes: Dict[str, List[np.ndarray]] = {}
        raw = getattr(env.config, "patrol_routes", None) or {}
        if isinstance(raw, dict):
            for key, points in raw.items():
                parsed = _parse_route_points(points)
                if parsed:
                    routes[str(key)] = parsed

        formations = getattr(env.config, "formations", None) or {}
        if isinstance(formations, dict):
            for formation_id, formation_cfg in formations.items():
                if formation_id in routes:
                    continue
                leader_uid = formation_cfg.get("leader")
                if leader_uid and leader_uid in routes:
                    routes[formation_id] = routes[leader_uid]
        return routes

    def _route_for_agent(self, agent) -> Optional[List[np.ndarray]]:
        uid = agent.uid
        if uid in self._patrol_routes:
            return self._patrol_routes[uid]
        formation_id = getattr(agent, "formation_id", None)
        if formation_id and formation_id in self._patrol_routes:
            role = getattr(agent, "formation_role", FormationRole.FREE)
            if role.is_leader:
                return self._patrol_routes[formation_id]
        return None

    def _resolve_goal(self, agent, env, ctx) -> Optional[np.ndarray]:
        path_goal = getattr(agent, "path_goal", None)
        if path_goal is not None:
            return np.asarray(path_goal, dtype=float)

        assigned_task = getattr(agent, "assigned_task", AssignedTask.FREE)
        if assigned_task == AssignedTask.ATTACK:
            target = getattr(agent, "assigned_target", None)
            if target is not None and target.is_alive:
                return target.get_position().copy()

        if assigned_task in (AssignedTask.PATROL, AssignedTask.FORMATION, AssignedTask.FREE):
            route = self._route_for_agent(agent)
            if route:
                idx = self._patrol_index.get(agent.uid, 0) % len(route)
                return route[idx].copy()

        return None

    def _phase_name_for_agent(self, agent, ctx) -> Optional[str]:
        leader_uid = None
        role = getattr(agent, "formation_role", FormationRole.FREE)
        if role.is_leader:
            leader_uid = agent.uid
        else:
            leader = getattr(agent, "formation_leader", None)
            if leader is not None:
                leader_uid = leader.uid
        if leader_uid is None:
            return None
        decision = (ctx.info.get("command_decision") or {}).get(leader_uid, {})
        plan = decision.get("task_plan") or {}
        phases = plan.get("phases") or []
        metrics = decision.get("execution_metrics") or {}
        phase_index = int(metrics.get("phase_index", 0))
        if phases and 0 <= phase_index < len(phases):
            return str(phases[phase_index].get("name", ""))
        return str(decision.get("recommended_action") or plan.get("recommended_action") or "")

    def _resolve_planner_mode_from_command(self, agent, ctx, combat) -> Optional[PathPlannerMode]:
        if not bool(getattr(combat, "command_path_planning_linkage", False)):
            return None
        phase_name = self._phase_name_for_agent(agent, ctx)
        if not phase_name:
            return None
        return _PHASE_TO_PLANNER_MODE.get(phase_name.lower())

    def update(self, env, ctx) -> None:
        if not self.enabled:
            return

        combat = self.system_configs.get_combat()
        replan_interval = float(getattr(combat, "path_replan_interval", 1.0))
        snapshot: Dict[str, dict] = {}

        for uid, planner in self._planners.items():
            agent = env.agents.get(uid)
            if agent is None or not agent.is_alive:
                continue

            situation = ctx.info.get("situation", {}).get(uid, {})
            planner.set_threat_zones(list(self._static_threat_zones))
            if getattr(combat, "path_use_situation_threats", True):
                planner.update_threat_zones_from_situation(env, uid, situation)

            linked_mode = self._resolve_planner_mode_from_command(agent, ctx, combat)
            phase_name = self._phase_name_for_agent(agent, ctx)
            if linked_mode is not None:
                planner.mode = linked_mode

            goal = self._resolve_goal(agent, env, ctx)
            pos = agent.get_position()
            vel = agent.get_velocity()

            elapsed = float(getattr(agent, "_path_replan_elapsed", 0.0)) + float(env.time_interval)
            agent._path_replan_elapsed = elapsed
            goal_changed = goal is not None and (
                self._last_goal.get(uid) is None
                or float(np.linalg.norm(goal - self._last_goal[uid])) > planner._waypoint_radius
            )
            need_plan = (
                planner.current_path is None
                or not planner.current_path.waypoints
                or planner.check_replan_needed(pos)
                or (goal_changed and elapsed >= replan_interval)
            )

            if goal is not None and need_plan:
                planner.plan(pos, goal, vel)
                self._last_goal[uid] = goal.copy()
                agent._path_replan_elapsed = 0.0

            waypoint = planner.sync_waypoint(agent)
            if waypoint is not None:
                agent.mission_waypoint = waypoint
                self._advance_patrol_if_reached(agent, planner)

            snapshot[uid] = planner.get_state_dict()
            if linked_mode is not None:
                snapshot[uid]["selected_by_command"] = True
                snapshot[uid]["command_phase"] = phase_name
            if goal is not None:
                snapshot[uid]["goal"] = goal.tolist()
            if agent.mission_waypoint is not None:
                snapshot[uid]["mission_waypoint"] = np.asarray(agent.mission_waypoint, dtype=float).tolist()

        ctx.info["path_planning"] = snapshot

    def _advance_patrol_if_reached(self, agent, planner: PathPlanner) -> None:
        route = self._route_for_agent(agent)
        if not route or planner.current_path is None:
            return
        if planner.current_path.waypoints:
            return
        idx = self._patrol_index.get(agent.uid, 0)
        self._patrol_index[agent.uid] = (idx + 1) % len(route)
        agent.path_goal = route[self._patrol_index[agent.uid]].copy()
        self._last_goal[agent.uid] = None
