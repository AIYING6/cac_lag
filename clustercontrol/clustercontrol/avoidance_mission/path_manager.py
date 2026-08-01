"""Algorithm selection, active/candidate paths and replan policy."""

from __future__ import annotations

from typing import Any, Dict, Optional

import numpy as np

from envs.JSBSim.systems.path_planning.avoidance.geometry import path_is_safe
from envs.JSBSim.systems.path_planning.avoidance.models import (
    AvoidanceAlgorithm,
    AvoidancePlanRequest,
    AvoidancePlanResult,
)
from envs.JSBSim.systems.path_planning.avoidance.registry import create_avoidance_planner


class AvoidancePathManager:
    def __init__(self) -> None:
        self.algorithm = AvoidanceAlgorithm.WEIGHTED_ASTAR.value
        self._planner = create_avoidance_planner(self.algorithm)
        self.active_path: Optional[AvoidancePlanResult] = None
        self.candidate_path: Optional[AvoidancePlanResult] = None
        self.active_path_version = 0
        self.replan_count = 0
        self.last_replan_step = -10_000_000
        self.last_failure_reason = ""

    def reset(self, env) -> None:
        combat = env.system_configs.get_combat()
        self.algorithm = AvoidanceAlgorithm.from_string(
            getattr(combat, "avoidance_path_algorithm", "weighted_astar")
        ).value
        self._planner = create_avoidance_planner(self.algorithm)
        self.active_path = None
        self.candidate_path = None
        self.active_path_version = 0
        self.replan_count = 0
        self.last_replan_step = -10_000_000
        self.last_failure_reason = ""

    def build_request(self, env, leader, goal: np.ndarray, threat_manager) -> AvoidancePlanRequest:
        combat = env.system_configs.get_combat()
        velocity = np.asarray(leader.get_velocity(), dtype=float)
        try:
            heading = float(leader.get_rpy()[2])
        except Exception:
            heading = 0.0
        formation_radius = self._formation_radius(env)
        return AvoidancePlanRequest(
            start_neu=np.asarray(leader.get_position(), dtype=float),
            goal_neu=np.asarray(goal, dtype=float),
            start_velocity_neu_mps=velocity,
            start_heading_rad=heading,
            threat_zones=threat_manager.predicted_zones(
                float(getattr(combat, "avoidance_prediction_horizon_s", 8.0))
            ),
            threat_version=threat_manager.version,
            formation_radius_m=formation_radius,
            safety_margin_m=float(getattr(combat, "avoidance_safety_margin_m", 800.0)),
            tracking_error_margin_m=float(getattr(combat, "avoidance_tracking_error_margin_m", 400.0)),
            grid_resolution_m=float(getattr(combat, "avoidance_grid_resolution_m", 1000.0)),
            max_iterations=int(getattr(combat, "avoidance_max_iterations", 12000)),
            cruise_speed_mps=float(getattr(combat, "avoidance_cruise_speed_mps", 160.0)),
            min_turn_radius_m=float(getattr(combat, "avoidance_min_turn_radius_m", 1200.0)),
            max_climb_rate_mps=float(getattr(combat, "avoidance_max_climb_rate_mps", 20.0)),
            max_descent_rate_mps=float(getattr(combat, "avoidance_max_descent_rate_mps", 25.0)),
            random_seed=int(getattr(combat, "avoidance_random_seed", 0)),
            planning_padding_m=float(getattr(combat, "avoidance_planning_padding_m", 10000.0)),
        )

    def plan_initial(self, env, leader, goal: np.ndarray, threat_manager, step: int) -> AvoidancePlanResult:
        request = self.build_request(env, leader, goal, threat_manager)
        result = self._planner.plan(request)
        if result.valid:
            self.activate(result, step=step, count_as_replan=False)
        else:
            self.last_failure_reason = result.reason
        return result

    def propose_replan(self, env, leader, goal: np.ndarray, threat_manager, step: int) -> AvoidancePlanResult:
        request = self.build_request(env, leader, goal, threat_manager)
        result = self._planner.plan(request)
        self.candidate_path = result if result.valid else None
        if not result.valid:
            self.last_failure_reason = result.reason
        return result

    def activate(self, result: AvoidancePlanResult, *, step: int, count_as_replan: bool) -> None:
        if not result.valid:
            raise ValueError("cannot activate invalid avoidance path")
        self.active_path = result
        self.candidate_path = None
        self.active_path_version += 1
        self.last_replan_step = int(step)
        if count_as_replan:
            self.replan_count += 1

    def reject_candidate(self) -> None:
        self.candidate_path = None

    def needs_replan(self, env, threat_manager, step: int) -> bool:
        if self.active_path is None or not self.active_path.valid:
            return True
        combat = env.system_configs.get_combat()
        cooldown_steps = int(getattr(combat, "avoidance_replan_cooldown_steps", 90))
        if int(step) - self.last_replan_step < cooldown_steps:
            return False
        if self.active_path.threat_version == threat_manager.version:
            return False
        request_margin = (
            self._formation_radius(env)
            + float(getattr(combat, "avoidance_safety_margin_m", 800.0))
            + float(getattr(combat, "avoidance_tracking_error_margin_m", 400.0))
        )
        return not path_is_safe(
            self.active_path.waypoints_neu,
            threat_manager.predicted_zones(float(getattr(combat, "avoidance_prediction_horizon_s", 8.0))),
            request_margin,
        )

    def state_dict(self) -> Dict[str, Any]:
        return {
            "algorithm": self.algorithm,
            "active_path_version": self.active_path_version,
            "active_path": self.active_path.to_dict() if self.active_path else None,
            "candidate_path": self.candidate_path.to_dict() if self.candidate_path else None,
            "replan_count": self.replan_count,
            "last_failure_reason": self.last_failure_reason,
        }

    @staticmethod
    def _formation_radius(env) -> float:
        combat = env.system_configs.get_combat()
        count = sum(
            1
            for uid in getattr(env, "ego_ids", []) or []
            if uid in env.agents and getattr(env.agents[uid], "is_alive", True)
        )
        spacing = float(getattr(combat, "formation_target_spacing_m", 250.0) or 250.0)
        return max(spacing * max(count - 1, 0) * 0.75, 0.0)
