"""Heading-constrained RRT* for fixed-wing-compatible penetration paths.

This is a lightweight kinodynamic planner: each extension is a bounded-curvature
arc whose heading change is limited by step_length / min_turn_radius.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Sequence

import numpy as np

from .base import AvoidancePathPlanner
from .geometry import segment_is_safe, wrap_pi
from .models import AvoidancePlanRequest, AvoidancePlanResult


@dataclass
class _Node:
    position: np.ndarray
    heading_rad: float
    parent: Optional[int]
    cost: float
    edge_points: List[np.ndarray]


class KinodynamicRRTStarPlanner(AvoidancePathPlanner):
    algorithm_name = "kinodynamic_rrt_star"

    def __init__(self, *, goal_bias: float = 0.18, neighbor_radius_factor: float = 3.0) -> None:
        self.goal_bias = float(np.clip(goal_bias, 0.0, 1.0))
        self.neighbor_radius_factor = max(float(neighbor_radius_factor), 1.0)

    def plan(self, request: AvoidancePlanRequest) -> AvoidancePlanResult:
        if any(zone.contains(request.start_neu, request.effective_margin_m) for zone in request.threat_zones):
            return AvoidancePlanResult.invalid(self.algorithm_name, "start_inside_threat", request.threat_version)
        if any(zone.contains(request.goal_neu, request.effective_margin_m) for zone in request.threat_zones):
            return AvoidancePlanResult.invalid(self.algorithm_name, "goal_inside_threat", request.threat_version)

        rng = np.random.default_rng(request.random_seed)
        minimum, maximum = self._bounds(request)
        step_length = max(request.grid_resolution_m * 1.5, request.min_turn_radius_m * 0.35, 700.0)
        nodes: List[_Node] = [
            _Node(
                position=request.start_neu.copy(),
                heading_rad=float(request.start_heading_rad),
                parent=None,
                cost=0.0,
                edge_points=[request.start_neu.copy()],
            )
        ]
        goal_index: Optional[int] = None

        for iteration in range(request.max_iterations):
            sample = self._sample(rng, minimum, maximum, request.goal_neu)
            nearest_index = self._nearest(nodes, sample)
            candidate = self._steer(nodes[nearest_index], sample, step_length, request)
            if candidate is None or not self._edge_is_safe(candidate.edge_points, request):
                continue

            neighbor_radius = step_length * self.neighbor_radius_factor
            neighbors = self._near(nodes, candidate.position, neighbor_radius)
            parent_index = nearest_index
            best_candidate = candidate
            best_cost = nodes[nearest_index].cost + self._edge_length(candidate.edge_points)

            for neighbor_index in neighbors:
                alternative = self._steer(nodes[neighbor_index], candidate.position, step_length * 1.5, request)
                if alternative is None:
                    continue
                if float(np.linalg.norm(alternative.position - candidate.position)) > step_length * 0.45:
                    continue
                if not self._edge_is_safe(alternative.edge_points, request):
                    continue
                alternative_cost = nodes[neighbor_index].cost + self._edge_length(alternative.edge_points)
                if alternative_cost < best_cost:
                    parent_index = neighbor_index
                    best_candidate = alternative
                    best_cost = alternative_cost

            best_candidate.parent = parent_index
            best_candidate.cost = best_cost
            nodes.append(best_candidate)
            new_index = len(nodes) - 1

            for neighbor_index in neighbors:
                if neighbor_index == parent_index or neighbor_index == 0:
                    continue
                rewired = self._steer(best_candidate, nodes[neighbor_index].position, step_length * 1.5, request)
                if rewired is None:
                    continue
                if float(np.linalg.norm(rewired.position - nodes[neighbor_index].position)) > step_length * 0.45:
                    continue
                new_cost = best_cost + self._edge_length(rewired.edge_points)
                if new_cost + 1.0e-6 < nodes[neighbor_index].cost and self._edge_is_safe(rewired.edge_points, request):
                    nodes[neighbor_index].parent = new_index
                    nodes[neighbor_index].cost = new_cost
                    nodes[neighbor_index].heading_rad = rewired.heading_rad
                    nodes[neighbor_index].edge_points = rewired.edge_points

            distance_to_goal = float(np.linalg.norm(best_candidate.position[:2] - request.goal_neu[:2]))
            if distance_to_goal <= step_length * 1.5:
                goal_candidate = self._steer(best_candidate, request.goal_neu, step_length * 2.0, request)
                if (
                    goal_candidate is not None
                    and float(np.linalg.norm(goal_candidate.position - request.goal_neu)) <= max(150.0, step_length * 0.25)
                    and self._edge_is_safe(goal_candidate.edge_points, request)
                ):
                    goal_candidate.position = request.goal_neu.copy()
                    goal_candidate.parent = new_index
                    goal_candidate.cost = best_cost + self._edge_length(goal_candidate.edge_points)
                    nodes.append(goal_candidate)
                    goal_index = len(nodes) - 1
                    break

        if goal_index is None:
            return AvoidancePlanResult.invalid(self.algorithm_name, "no_safe_path", request.threat_version)

        path = self._reconstruct(nodes, goal_index)
        return self._finalize(
            request,
            path,
            metadata={
                "tree_nodes": len(nodes),
                "step_length_m": step_length,
                "min_turn_radius_m": request.min_turn_radius_m,
            },
        )

    def _steer(
        self,
        source: _Node,
        target: np.ndarray,
        max_length_m: float,
        request: AvoidancePlanRequest,
    ) -> Optional[_Node]:
        target = np.asarray(target, dtype=float)
        delta_ne = target[:2] - source.position[:2]
        distance_ne = float(np.linalg.norm(delta_ne))
        if distance_ne < 1.0:
            return None
        length = min(distance_ne, max(float(max_length_m), 1.0))
        desired_heading = float(np.arctan2(delta_ne[1], delta_ne[0]))
        heading_delta = wrap_pi(desired_heading - source.heading_rad)
        maximum_delta = min(length / max(request.min_turn_radius_m, 1.0), np.deg2rad(65.0))
        applied_delta = float(np.clip(heading_delta, -maximum_delta, maximum_delta))
        final_heading = wrap_pi(source.heading_rad + applied_delta)

        sample_count = max(int(np.ceil(length / 150.0)), 4)
        points: List[np.ndarray] = []
        current = source.position.copy()
        current_heading = float(source.heading_rad)
        horizontal_step = length / sample_count
        duration = length / max(request.cruise_speed_mps, 1.0)
        target_alt = float(target[2])
        desired_vertical_rate = (target_alt - float(source.position[2])) / max(duration, 1.0e-6)
        vertical_rate = float(
            np.clip(
                desired_vertical_rate,
                -request.max_descent_rate_mps,
                request.max_climb_rate_mps,
            )
        )
        dt = duration / sample_count
        for index in range(1, sample_count + 1):
            fraction = index / sample_count
            current_heading = wrap_pi(source.heading_rad + applied_delta * fraction)
            current = current.copy()
            current[0] += np.cos(current_heading) * horizontal_step
            current[1] += np.sin(current_heading) * horizontal_step
            current[2] += vertical_rate * dt
            points.append(current.copy())

        return _Node(
            position=points[-1].copy(),
            heading_rad=final_heading,
            parent=None,
            cost=0.0,
            edge_points=points,
        )

    @staticmethod
    def _sample(
        rng: np.random.Generator,
        minimum: np.ndarray,
        maximum: np.ndarray,
        goal: np.ndarray,
    ) -> np.ndarray:
        if float(rng.random()) < 0.18:
            return goal.copy()
        return rng.uniform(minimum, maximum)

    @staticmethod
    def _nearest(nodes: Sequence[_Node], point: np.ndarray) -> int:
        scores = []
        for index, node in enumerate(nodes):
            distance = float(np.linalg.norm(node.position[:2] - point[:2]))
            desired_heading = float(np.arctan2(point[1] - node.position[1], point[0] - node.position[0]))
            heading_penalty = abs(wrap_pi(desired_heading - node.heading_rad)) * 500.0
            scores.append((distance + heading_penalty, index))
        return min(scores)[1]

    @staticmethod
    def _near(nodes: Sequence[_Node], point: np.ndarray, radius_m: float) -> List[int]:
        return [
            index
            for index, node in enumerate(nodes)
            if float(np.linalg.norm(node.position[:2] - point[:2])) <= radius_m
        ]

    @staticmethod
    def _edge_length(points: Sequence[np.ndarray]) -> float:
        if len(points) < 2:
            return 0.0
        return float(sum(np.linalg.norm(points[i] - points[i - 1]) for i in range(1, len(points))))

    @staticmethod
    def _edge_is_safe(points: Sequence[np.ndarray], request: AvoidancePlanRequest) -> bool:
        if not points:
            return False
        previous = points[0]
        if any(zone.contains(previous, request.effective_margin_m) for zone in request.threat_zones):
            return False
        for point in points[1:]:
            if not segment_is_safe(
                previous,
                point,
                request.threat_zones,
                request.effective_margin_m,
                sample_spacing_m=75.0,
            ):
                return False
            previous = point
        return True

    @staticmethod
    def _reconstruct(nodes: Sequence[_Node], goal_index: int) -> List[np.ndarray]:
        edges: List[List[np.ndarray]] = []
        current: Optional[int] = goal_index
        while current is not None:
            node = nodes[current]
            edges.append([point.copy() for point in node.edge_points])
            current = node.parent
        edges.reverse()
        path: List[np.ndarray] = []
        for edge in edges:
            for point in edge:
                if not path or float(np.linalg.norm(point - path[-1])) > 1.0:
                    path.append(point.copy())
        return path

    @staticmethod
    def _bounds(request: AvoidancePlanRequest) -> tuple[np.ndarray, np.ndarray]:
        points = [request.start_neu.copy(), request.goal_neu.copy()]
        for zone in request.threat_zones:
            extent = zone.radius_m + request.effective_margin_m
            points.append(np.array([zone.center_ne[0] - extent, zone.center_ne[1] - extent, request.start_neu[2]]))
            points.append(np.array([zone.center_ne[0] + extent, zone.center_ne[1] + extent, request.goal_neu[2]]))
        stacked = np.asarray(points, dtype=float)
        padding = max(request.planning_padding_m, request.min_turn_radius_m * 2.0)
        minimum = np.min(stacked, axis=0) - np.array([padding, padding, 1000.0])
        maximum = np.max(stacked, axis=0) + np.array([padding, padding, 1000.0])
        minimum[2] = min(request.start_neu[2], request.goal_neu[2]) - 500.0
        maximum[2] = max(request.start_neu[2], request.goal_neu[2]) + 500.0
        return minimum, maximum
