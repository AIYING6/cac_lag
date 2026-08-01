"""Weighted A* baseline for static or slowly changing cylindrical threats."""

from __future__ import annotations

import heapq
from typing import Dict, List, Optional, Tuple

import numpy as np

from .base import AvoidancePathPlanner
from .geometry import interpolate_altitude, segment_is_safe, shortcut_smooth, wrap_pi
from .models import AvoidancePlanRequest, AvoidancePlanResult

GridCell = Tuple[int, int]


class WeightedAStarPlanner(AvoidancePathPlanner):
    algorithm_name = "weighted_astar"

    def __init__(self, heuristic_weight: float = 1.25) -> None:
        self.heuristic_weight = max(float(heuristic_weight), 1.0)

    def plan(self, request: AvoidancePlanRequest) -> AvoidancePlanResult:
        if any(zone.contains(request.start_neu, request.effective_margin_m) for zone in request.threat_zones):
            return AvoidancePlanResult.invalid(self.algorithm_name, "start_inside_threat", request.threat_version)
        if any(zone.contains(request.goal_neu, request.effective_margin_m) for zone in request.threat_zones):
            return AvoidancePlanResult.invalid(self.algorithm_name, "goal_inside_threat", request.threat_version)
        if segment_is_safe(
            request.start_neu,
            request.goal_neu,
            request.threat_zones,
            request.effective_margin_m,
        ):
            return self._finalize(request, [request.start_neu, request.goal_neu], metadata={"iterations": 0})

        resolution = request.grid_resolution_m
        min_ne, max_ne = self._bounds(request)
        start = self._to_grid(request.start_neu[:2], min_ne, resolution)
        goal = self._to_grid(request.goal_neu[:2], min_ne, resolution)

        open_heap: List[Tuple[float, int, GridCell]] = []
        counter = 0
        g_score: Dict[GridCell, float] = {start: 0.0}
        came_from: Dict[GridCell, GridCell] = {}
        incoming_heading: Dict[GridCell, float] = {start: float(request.start_heading_rad)}
        heapq.heappush(open_heap, (0.0, counter, start))
        closed: set[GridCell] = set()
        iterations = 0

        directions = [
            (-1, -1), (-1, 0), (-1, 1),
            (0, -1),             (0, 1),
            (1, -1),  (1, 0),   (1, 1),
        ]

        while open_heap and iterations < request.max_iterations:
            iterations += 1
            _, _, current = heapq.heappop(open_heap)
            if current in closed:
                continue
            closed.add(current)
            if current == goal:
                points_2d = self._reconstruct(came_from, current, min_ne, resolution)
                points_3d = interpolate_altitude(points_2d, request.start_neu[2], request.goal_neu[2])
                points_3d[0] = request.start_neu.copy()
                points_3d[-1] = request.goal_neu.copy()
                smoothed = shortcut_smooth(points_3d, request.threat_zones, request.effective_margin_m)
                return self._finalize(
                    request,
                    smoothed,
                    metadata={"iterations": iterations, "expanded_nodes": len(closed)},
                )

            current_world_2d = self._to_world(current, min_ne, resolution)
            current_alt = self._altitude_at(current_world_2d, request)
            current_point = np.array([current_world_2d[0], current_world_2d[1], current_alt], dtype=float)
            previous_heading = incoming_heading.get(current, request.start_heading_rad)

            for dx, dy in directions:
                neighbor = (current[0] + dx, current[1] + dy)
                neighbor_world_2d = self._to_world(neighbor, min_ne, resolution)
                if not self._within(neighbor_world_2d, min_ne, max_ne):
                    continue
                neighbor_alt = self._altitude_at(neighbor_world_2d, request)
                neighbor_point = np.array([neighbor_world_2d[0], neighbor_world_2d[1], neighbor_alt], dtype=float)
                if any(zone.contains(neighbor_point, request.effective_margin_m) for zone in request.threat_zones):
                    continue
                if not segment_is_safe(
                    current_point,
                    neighbor_point,
                    request.threat_zones,
                    request.effective_margin_m,
                    sample_spacing_m=max(resolution / 5.0, 100.0),
                ):
                    continue

                move_distance = float(np.linalg.norm(neighbor_point - current_point))
                new_heading = float(np.arctan2(dy, dx))
                heading_change = abs(wrap_pi(new_heading - previous_heading))
                proximity_cost = self._proximity_cost(neighbor_point, request)
                tentative = (
                    g_score[current]
                    + move_distance
                    + request.min_turn_radius_m * 0.20 * heading_change
                    + proximity_cost
                )
                if tentative >= g_score.get(neighbor, float("inf")):
                    continue
                came_from[neighbor] = current
                incoming_heading[neighbor] = new_heading
                g_score[neighbor] = tentative
                heuristic = float(np.linalg.norm(neighbor_world_2d - request.goal_neu[:2]))
                counter += 1
                heapq.heappush(
                    open_heap,
                    (tentative + self.heuristic_weight * heuristic, counter, neighbor),
                )

        return AvoidancePlanResult.invalid(self.algorithm_name, "no_safe_path", request.threat_version)

    def _bounds(self, request: AvoidancePlanRequest) -> tuple[np.ndarray, np.ndarray]:
        points = [request.start_neu[:2], request.goal_neu[:2]]
        for zone in request.threat_zones:
            extent = zone.radius_m + request.effective_margin_m + request.planning_padding_m * 0.25
            points.extend([zone.center_ne - extent, zone.center_ne + extent])
        stacked = np.asarray(points, dtype=float)
        padding = max(request.planning_padding_m, request.grid_resolution_m * 4.0)
        return np.min(stacked, axis=0) - padding, np.max(stacked, axis=0) + padding

    @staticmethod
    def _to_grid(point_ne: np.ndarray, minimum_ne: np.ndarray, resolution: float) -> GridCell:
        raw = np.rint((np.asarray(point_ne, dtype=float) - minimum_ne) / resolution).astype(int)
        return int(raw[0]), int(raw[1])

    @staticmethod
    def _to_world(cell: GridCell, minimum_ne: np.ndarray, resolution: float) -> np.ndarray:
        return minimum_ne + np.asarray(cell, dtype=float) * resolution

    @staticmethod
    def _within(point_ne: np.ndarray, minimum_ne: np.ndarray, maximum_ne: np.ndarray) -> bool:
        return bool(np.all(point_ne >= minimum_ne) and np.all(point_ne <= maximum_ne))

    @staticmethod
    def _reconstruct(
        came_from: Dict[GridCell, GridCell],
        current: GridCell,
        minimum_ne: np.ndarray,
        resolution: float,
    ) -> List[np.ndarray]:
        cells = [current]
        while current in came_from:
            current = came_from[current]
            cells.append(current)
        cells.reverse()
        return [WeightedAStarPlanner._to_world(cell, minimum_ne, resolution) for cell in cells]

    @staticmethod
    def _altitude_at(point_ne: np.ndarray, request: AvoidancePlanRequest) -> float:
        total = float(np.linalg.norm(request.goal_neu[:2] - request.start_neu[:2]))
        if total <= 1.0:
            return float(request.goal_neu[2])
        progress = float(np.linalg.norm(point_ne - request.start_neu[:2]) / total)
        progress = float(np.clip(progress, 0.0, 1.0))
        return float((1.0 - progress) * request.start_neu[2] + progress * request.goal_neu[2])

    @staticmethod
    def _proximity_cost(point: np.ndarray, request: AvoidancePlanRequest) -> float:
        cost = 0.0
        influence = max(request.grid_resolution_m * 4.0, 2000.0)
        for zone in request.threat_zones:
            clearance = zone.clearance_m(point, request.effective_margin_m)
            if clearance <= 0.0:
                return 1.0e12
            if clearance < influence:
                cost += zone.threat_level * (influence - clearance) / influence * request.grid_resolution_m * 5.0
        return float(cost)
