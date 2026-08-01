"""Complete cluster penetration/avoidance mission orchestration."""

from __future__ import annotations

from typing import Any, Dict, Iterable, Optional

import numpy as np

from envs.JSBSim.systems.command.task_assignment import AssignedTask
from envs.JSBSim.systems.path_planning.avoidance.path_follower import ClusterPathFollower

from ..mission_lifecycle import (
    agent_rtb_sticky_capture,
    apply_rtb,
    mark_agent_rtb_home,
    mission_complete,
)
from ..types import ClusterDecisionMode, ClusterPhase
from .path_manager import AvoidancePathManager
from .state import AvoidancePhase
from .threat_manager import ThreatManager


class AvoidanceMissionOrchestrator:
    def __init__(self) -> None:
        self.phase = AvoidancePhase.TAKEOFF
        self.threat_manager = ThreatManager()
        self.path_manager = AvoidancePathManager()
        self.path_follower = ClusterPathFollower()
        self._goal_neu: Optional[np.ndarray] = None
        self._pending_command_id: Optional[str] = None
        self._pending_result = None
        self._rtb_arrived: set[str] = set()
        self._formation_stable_steps = 0
        self._form_up_step_count = 0
        self._failure_reason = ""
        self._last_guidance_targets: Dict[str, list[float]] = {}

    def reset(self, env, coordinator) -> None:
        self.phase = AvoidancePhase.TAKEOFF
        self.threat_manager.reset(env)
        self.path_manager.reset(env)
        self.path_follower.reset()
        self._goal_neu = self._resolve_goal(env)
        self._pending_command_id = None
        self._pending_result = None
        self._rtb_arrived.clear()
        self._formation_stable_steps = 0
        self._form_up_step_count = 0
        self._failure_reason = ""
        self._last_guidance_targets.clear()
        self._set_cluster_phase(coordinator, ClusterPhase.TAKEOFF)
        self._assign_patrol(env)
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None:
                agent._force_polyline_track = False

    def pre_command(self, env, ctx, mode: ClusterDecisionMode, coordinator) -> None:
        self.threat_manager.update(env, ctx)

        # Only assign PATROL during active flight phases; never during RTB / terminal.
        if self.phase not in (AvoidancePhase.RTB, AvoidancePhase.COMPLETE, AvoidancePhase.FAILED):
            self._assign_patrol(env)

        if self.phase == AvoidancePhase.TAKEOFF:
            if self._all_airborne(env):
                self.phase = AvoidancePhase.FORM_UP
                self._set_cluster_phase(coordinator, ClusterPhase.PATROL)

        if self.phase == AvoidancePhase.FORM_UP:
            self._form_up_step_count += 1
            combat = env.system_configs.get_combat()
            form_up_timeout = int(getattr(combat, "avoidance_form_up_timeout_steps", 600))
            if self._form_up_step_count > form_up_timeout:
                self._fail(coordinator, "form_up_timeout")
            elif self._formation_stable(env):
                leader = self._leader(env)
                if leader is None or self._goal_neu is None:
                    self._fail(coordinator, "missing_leader_or_goal")
                else:
                    result = self.path_manager.plan_initial(
                        env,
                        leader,
                        self._goal_neu,
                        self.threat_manager,
                        int(ctx.step_index),
                    )
                    if result.valid:
                        self.phase = AvoidancePhase.PENETRATION
                    else:
                        self._fail(coordinator, result.reason)

        if self.phase in (AvoidancePhase.PENETRATION, AvoidancePhase.REPLAN_PENDING):
            self._handle_replan(env, ctx, mode, coordinator)

        if self.phase == AvoidancePhase.RTB:
            apply_rtb(env, coordinator._departure_points, arrived_uids=self._rtb_arrived)

        self._publish(ctx, coordinator)

    def post_command(self, env, ctx, mode: ClusterDecisionMode, coordinator) -> None:
        del mode
        if self.phase in (AvoidancePhase.PENETRATION, AvoidancePhase.REPLAN_PENDING):
            if self._all_reached_goal(env):
                coordinator._objectives_met = True
                self.phase = AvoidancePhase.BREACH_COMPLETE

        if self.phase == AvoidancePhase.BREACH_COMPLETE:
            self.phase = AvoidancePhase.RTB
            self._set_cluster_phase(coordinator, ClusterPhase.RTB)
            apply_rtb(env, coordinator._departure_points, arrived_uids=self._rtb_arrived)

        if self.phase == AvoidancePhase.RTB:
            for uid in getattr(env, "ego_ids", []) or []:
                agent = env.agents.get(uid)
                if agent is None or not getattr(agent, "is_alive", True):
                    continue
                if str(uid) in self._rtb_arrived:
                    continue
                if agent_rtb_sticky_capture(env, coordinator._departure_points, agent):
                    mark_agent_rtb_home(agent, coordinator._departure_points)
                    self._rtb_arrived.add(str(uid))
            if mission_complete(env, coordinator._departure_points, arrived_uids=self._rtb_arrived):
                self.phase = AvoidancePhase.COMPLETE
                coordinator._mission_complete = True
                self._set_cluster_phase(coordinator, ClusterPhase.COMPLETE)

        coordinator._replan_count = self.path_manager.replan_count
        self._publish(ctx, coordinator)

    def sync_guidance(self, env, ctx) -> Dict[str, Any]:
        """Called by PathPlanningCoordinator; this is the only avoidance waypoint writer."""
        if self.phase not in (AvoidancePhase.PENETRATION, AvoidancePhase.REPLAN_PENDING):
            return self.state_dict()
        active = self.path_manager.active_path
        if active is None or not active.valid or len(active.waypoints_neu) < 2:
            return self.state_dict()
        combat = env.system_configs.get_combat()
        targets = self.path_follower.update(
            env,
            active.waypoints_neu,
            formation_type=str(
                getattr(getattr(env, "config", None), "formation_type", None)
                or getattr(combat, "default_formation_type", "wedge")
            ),
            spacing_m=float(getattr(combat, "formation_target_spacing_m", 250.0) or 250.0),
        )
        self._last_guidance_targets = targets
        state = self.state_dict()
        state["guidance_targets"] = targets
        ctx.info["cluster_avoidance"] = state
        return state

    def approve_replan(self, command_id: str, step: int) -> bool:
        if command_id != self._pending_command_id or self._pending_result is None:
            return False
        self.path_manager.activate(self._pending_result, step=step, count_as_replan=True)
        self._pending_command_id = None
        self._pending_result = None
        self.phase = AvoidancePhase.PENETRATION
        return True

    def reject_replan(self, command_id: str) -> bool:
        if command_id != self._pending_command_id:
            return False
        self.path_manager.reject_candidate()
        self._pending_command_id = None
        self._pending_result = None
        self.phase = AvoidancePhase.PENETRATION
        return True

    def replace_runtime_threats(self, items: Iterable[Dict[str, Any]]) -> None:
        self.threat_manager.replace_runtime(items)

    def force_replan(self, env, step: int) -> bool:
        leader = self._leader(env)
        if leader is None or self._goal_neu is None:
            return False
        result = self.path_manager.propose_replan(
            env,
            leader,
            self._goal_neu,
            self.threat_manager,
            step,
        )
        if not result.valid:
            self._failure_reason = result.reason
            return False
        self.path_manager.activate(result, step=step, count_as_replan=True)
        self.phase = AvoidancePhase.PENETRATION
        return True

    def state_dict(self) -> Dict[str, Any]:
        return {
            "phase": self.phase.value,
            "goal_neu": self._goal_neu.tolist() if self._goal_neu is not None else None,
            "threat_version": self.threat_manager.version,
            "threat_zones": self.threat_manager.to_dict(),
            "pending_command_id": self._pending_command_id,
            "failure_reason": self._failure_reason,
            "rtb_arrived_uids": sorted(self._rtb_arrived),
            **self.path_manager.state_dict(),
        }

    def _handle_replan(self, env, ctx, mode: ClusterDecisionMode, coordinator) -> None:
        if self._pending_command_id is not None:
            return
        if not self.path_manager.needs_replan(env, self.threat_manager, int(ctx.step_index)):
            return
        if mode == ClusterDecisionMode.OPEN_LOOP:
            return
        leader = self._leader(env)
        if leader is None or self._goal_neu is None:
            return
        result = self.path_manager.propose_replan(
            env,
            leader,
            self._goal_neu,
            self.threat_manager,
            int(ctx.step_index),
        )
        if not result.valid:
            self._failure_reason = result.reason
            return
        if mode == ClusterDecisionMode.SOFTWARE_CLOSED:
            self.path_manager.activate(result, step=int(ctx.step_index), count_as_replan=True)
            coordinator._adaptation_events += 1
            return
        command = coordinator.command_gate.submit(
            "route_replan",
            {
                "reason": "active_path_blocked_by_updated_threat",
                "algorithm": result.algorithm,
                "candidate_path": result.to_dict(),
            },
        )
        self._pending_command_id = command.command_id
        self._pending_result = result
        self.phase = AvoidancePhase.REPLAN_PENDING

    def _publish(self, ctx, coordinator) -> None:
        state = self.state_dict()
        state["guidance_targets"] = dict(self._last_guidance_targets)
        ctx.info["cluster_avoidance"] = state
        ctx.info["cluster_route_replan_pending"] = (
            {
                "command_id": self._pending_command_id,
                "action": "route_replan",
                "candidate_path": self._pending_result.to_dict() if self._pending_result else None,
            }
            if self._pending_command_id
            else None
        )
        ctx.info["cluster_pending_commands"] = coordinator.command_gate.list_pending()

    def _set_cluster_phase(self, coordinator, phase: ClusterPhase) -> None:
        coordinator._phase = phase
        coordinator._phases_seen.add(phase.value)

    def _fail(self, coordinator, reason: str) -> None:
        self.phase = AvoidancePhase.FAILED
        self._failure_reason = str(reason)
        coordinator._mission_complete = False

    @staticmethod
    def _leader(env):
        candidates = []
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None and getattr(agent, "is_alive", True):
                candidates.append((str(uid), agent))
        candidates.sort(key=lambda item: item[0])
        return candidates[0][1] if candidates else None

    @staticmethod
    def _assign_patrol(env) -> None:
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is None or not getattr(agent, "is_alive", True):
                continue
            if getattr(agent, "assigned_task", None) != AssignedTask.RTB:
                agent.assigned_task = AssignedTask.PATROL

    @staticmethod
    def _resolve_goal(env) -> Optional[np.ndarray]:
        explicit = getattr(getattr(env, "config", None), "avoidance_goal_neu", None)
        if explicit is not None:
            return np.asarray(explicit, dtype=float)[:3].copy()
        routes = getattr(getattr(env, "config", None), "patrol_routes", None) or {}
        if isinstance(routes, dict):
            for key in sorted(routes):
                route = routes.get(key) or []
                if route:
                    return np.asarray(route[-1], dtype=float)[:3].copy()
        return None

    @staticmethod
    def _all_airborne(env) -> bool:
        combat = env.system_configs.get_combat()
        minimum_altitude = float(getattr(combat, "avoidance_takeoff_altitude_m", 250.0))
        alive = []
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None and getattr(agent, "is_alive", True):
                alive.append(agent)
        return bool(alive) and all(float(agent.get_position()[2]) >= minimum_altitude for agent in alive)

    def _formation_stable(self, env) -> bool:
        combat = env.system_configs.get_combat()
        required_steps = int(getattr(combat, "avoidance_formation_stable_steps", 15))
        max_dispersion = float(getattr(combat, "avoidance_max_formation_dispersion_m", 3000.0))
        points = []
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None and getattr(agent, "is_alive", True):
                points.append(np.asarray(agent.get_position(), dtype=float)[:2])
        dispersion = 0.0
        for i in range(len(points)):
            for j in range(i + 1, len(points)):
                dispersion = max(dispersion, float(np.linalg.norm(points[i] - points[j])))
        if points and dispersion <= max_dispersion:
            self._formation_stable_steps += 1
        else:
            self._formation_stable_steps = 0
        return self._formation_stable_steps >= required_steps

    def _all_reached_goal(self, env) -> bool:
        if self._goal_neu is None:
            return False
        combat = env.system_configs.get_combat()
        arrival = float(getattr(combat, "avoidance_goal_arrival_radius_m", 1000.0))
        arrival += self.path_manager._formation_radius(env)
        alive = []
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None and getattr(agent, "is_alive", True):
                alive.append(agent)
        return bool(alive) and all(
            float(np.linalg.norm(np.asarray(agent.get_position(), dtype=float)[:2] - self._goal_neu[:2])) <= arrival
            for agent in alive
        )
