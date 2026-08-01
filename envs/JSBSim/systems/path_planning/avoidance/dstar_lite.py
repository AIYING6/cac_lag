"""Incremental D* Lite planner for dynamic threat-map changes."""

from __future__ import annotations

import heapq
from typing import Dict, Iterable, List, Optional, Set, Tuple

import numpy as np

from .base import AvoidancePathPlanner
from .geometry import interpolate_altitude, shortcut_smooth
from .models import AvoidancePlanRequest, AvoidancePlanResult

GridCell = Tuple[int, int]
Key = Tuple[float, float]


class DStarLitePlanner(AvoidancePathPlanner):
    algorithm_name = "dstar_lite"

    def __init__(self) -> None:
        self._g: Dict[GridCell, float] = {}
        self._rhs: Dict[GridCell, float] = {}
        self._open: List[Tuple[float, float, int, GridCell]] = []
        self._queue_counter = 0
        self._km = 0.0
        self._minimum_ne: Optional[np.ndarray] = None
        self._maximum_ne: Optional[np.ndarray] = None
        self._resolution = 1000.0
        self._start: Optional[GridCell] = None
        self._last_start: Optional[GridCell] = None
        self._goal: Optional[GridCell] = None
        self._blocked: Set[GridCell] = set()
        self._request: Optional[AvoidancePlanRequest] = None
        self._signature: Optional[Tuple] = None

    def plan(self, request: AvoidancePlanRequest) -> AvoidancePlanResult:
        minimum_ne, maximum_ne = self._bounds(request)
        start = self._to_grid(request.start_neu[:2], minimum_ne, request.grid_resolution_m)
        goal = self._to_grid(request.goal_neu[:2], minimum_ne, request.grid_resolution_m)
        signature = (
            tuple(np.rint(minimum_ne).astype(int)),
            tuple(np.rint(maximum_ne).astype(int)),
            round(request.grid_resolution_m, 3),
            goal,
        )

        if signature != self._signature:
            self._initialize(request, minimum_ne, maximum_ne, start, goal, signature)
        else:
            assert self._last_start is not None
            self._km += self._heuristic(self._last_start, start)
            self._start = start
            self._last_start = start
            self._request = request
            new_blocked = self._build_blocked(request)
            changed = self._blocked.symmetric_difference(new_blocked)
            self._blocked = new_blocked
            for cell in changed:
                self._update_vertex(cell)
                for neighbor in self._neighbors(cell):
                    self._update_vertex(neighbor)

        if start in self._blocked:
            return AvoidancePlanResult.invalid(self.algorithm_name, "start_inside_threat", request.threat_version)
        if goal in self._blocked:
            return AvoidancePlanResult.invalid(self.algorithm_name, "goal_inside_threat", request.threat_version)

        iterations = self._compute_shortest_path(request.max_iterations)
        if self._g_value(start) == float("inf"):
            return AvoidancePlanResult.invalid(self.algorithm_name, "no_safe_path", request.threat_version)

        cells = self._extract_path(max_steps=request.max_iterations)
        if not cells or cells[-1] != goal:
            return AvoidancePlanResult.invalid(self.algorithm_name, "path_extraction_failed", request.threat_version)
        points_2d = [self._to_world(cell) for cell in cells]
        points_3d = interpolate_altitude(points_2d, request.start_neu[2], request.goal_neu[2])
        points_3d[0] = request.start_neu.copy()
        points_3d[-1] = request.goal_neu.copy()
        smoothed = shortcut_smooth(points_3d, request.threat_zones, request.effective_margin_m)
        return self._finalize(
            request,
            smoothed,
            metadata={
                "iterations": iterations,
                "changed_cells": len(self._blocked),
                "incremental": True,
            },
        )

    def _initialize(
        self,
        request: AvoidancePlanRequest,
        minimum_ne: np.ndarray,
        maximum_ne: np.ndarray,
        start: GridCell,
        goal: GridCell,
        signature: Tuple,
    ) -> None:
        self._g.clear()
        self._rhs.clear()
        self._open.clear()
        self._queue_counter = 0
        self._km = 0.0
        self._minimum_ne = minimum_ne.copy()
        self._maximum_ne = maximum_ne.copy()
        self._resolution = request.grid_resolution_m
        self._start = start
        self._last_start = start
        self._goal = goal
        self._request = request
        self._signature = signature
        self._blocked = self._build_blocked(request)
        self._rhs[goal] = 0.0
        self._push(goal, self._calculate_key(goal))

    def _compute_shortest_path(self, max_iterations: int) -> int:
        assert self._start is not None
        iterations = 0
        while iterations < max_iterations:
            top = self._peek_key()
            start_key = self._calculate_key(self._start)
            if not (top < start_key or self._rhs_value(self._start) != self._g_value(self._start)):
                break
            popped = self._pop_valid()
            if popped is None:
                break
            old_key, cell = popped
            new_key = self._calculate_key(cell)
            if old_key < new_key:
                self._push(cell, new_key)
            elif self._g_value(cell) > self._rhs_value(cell):
                self._g[cell] = self._rhs_value(cell)
                for predecessor in self._neighbors(cell):
                    self._update_vertex(predecessor)
            else:
                self._g[cell] = float("inf")
                self._update_vertex(cell)
                for predecessor in self._neighbors(cell):
                    self._update_vertex(predecessor)
            iterations += 1
        return iterations

    def _update_vertex(self, cell: GridCell) -> None:
        if self._goal is None:
            return
        if cell != self._goal:
            best = float("inf")
            for neighbor in self._neighbors(cell):
                best = min(best, self._edge_cost(cell, neighbor) + self._g_value(neighbor))
            self._rhs[cell] = best
        if self._g_value(cell) != self._rhs_value(cell):
            self._push(cell, self._calculate_key(cell))

    def _extract_path(self, max_steps: int) -> List[GridCell]:
        assert self._start is not None and self._goal is not None
        current = self._start
        path = [current]
        visited = {current}
        for _ in range(max_steps):
            if current == self._goal:
                return path
            candidates = []
            for neighbor in self._neighbors(current):
                cost = self._edge_cost(current, neighbor) + self._g_value(neighbor)
                candidates.append((cost, self._heuristic(neighbor, self._goal), neighbor))
            if not candidates:
                return []
            _, _, next_cell = min(candidates)
            if next_cell in visited or self._edge_cost(current, next_cell) == float("inf"):
                return []
            current = next_cell
            visited.add(current)
            path.append(current)
        return []

    def _calculate_key(self, cell: GridCell) -> Key:
        assert self._start is not None
        value = min(self._g_value(cell), self._rhs_value(cell))
        return value + self._heuristic(self._start, cell) + self._km, value

    def _push(self, cell: GridCell, key: Key) -> None:
        self._queue_counter += 1
        heapq.heappush(self._open, (key[0], key[1], self._queue_counter, cell))

    def _peek_key(self) -> Key:
        while self._open:
            k1, k2, _, cell = self._open[0]
            if (k1, k2) == self._calculate_key(cell) and self._g_value(cell) != self._rhs_value(cell):
                return k1, k2
            heapq.heappop(self._open)
        return float("inf"), float("inf")

    def _pop_valid(self) -> Optional[Tuple[Key, GridCell]]:
        while self._open:
            k1, k2, _, cell = heapq.heappop(self._open)
            key = (k1, k2)
            if self._g_value(cell) != self._rhs_value(cell):
                return key, cell
        return None

    def _g_value(self, cell: GridCell) -> float:
        return self._g.get(cell, float("inf"))

    def _rhs_value(self, cell: GridCell) -> float:
        return self._rhs.get(cell, float("inf"))

    def _edge_cost(self, source: GridCell, target: GridCell) -> float:
        if source in self._blocked or target in self._blocked:
            return float("inf")
        delta = np.asarray(target, dtype=float) - np.asarray(source, dtype=float)
        return float(np.linalg.norm(delta) * self._resolution)

    def _neighbors(self, cell: GridCell) -> Iterable[GridCell]:
        assert self._minimum_ne is not None and self._maximum_ne is not None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                neighbor = (cell[0] + dx, cell[1] + dy)
                point = self._to_world(neighbor)
                if np.all(point >= self._minimum_ne) and np.all(point <= self._maximum_ne):
                    yield neighbor

    def _build_blocked(self, request: AvoidancePlanRequest) -> Set[GridCell]:
        assert self._minimum_ne is not None and self._maximum_ne is not None
        width = int(np.ceil((self._maximum_ne[0] - self._minimum_ne[0]) / self._resolution))
        height = int(np.ceil((self._maximum_ne[1] - self._minimum_ne[1]) / self._resolution))
        blocked: Set[GridCell] = set()
        for x in range(width + 1):
            for y in range(height + 1):
                cell = (x, y)
                point_ne = self._to_world(cell)
                altitude = self._altitude_at(point_ne, request)
                point = np.array([point_ne[0], point_ne[1], altitude], dtype=float)
                if any(zone.contains(point, request.effective_margin_m) for zone in request.threat_zones):
                    blocked.add(cell)
        return blocked

    @staticmethod
    def _bounds(request: AvoidancePlanRequest) -> tuple[np.ndarray, np.ndarray]:
        points = [request.start_neu[:2], request.goal_neu[:2]]
        for zone in request.threat_zones:
            extent = zone.radius_m + request.effective_margin_m
            points.extend([zone.center_ne - extent, zone.center_ne + extent])
        stacked = np.asarray(points, dtype=float)
        padding = max(request.planning_padding_m, request.grid_resolution_m * 4.0)
        return np.min(stacked, axis=0) - padding, np.max(stacked, axis=0) + padding

    def _to_grid(self, point: np.ndarray, minimum: np.ndarray, resolution: float) -> GridCell:
        raw = np.rint((np.asarray(point, dtype=float) - minimum) / resolution).astype(int)
        return int(raw[0]), int(raw[1])

    def _to_world(self, cell: GridCell) -> np.ndarray:
        assert self._minimum_ne is not None
        return self._minimum_ne + np.asarray(cell, dtype=float) * self._resolution

    def _heuristic(self, a: GridCell, b: GridCell) -> float:
        return float(np.linalg.norm(np.asarray(a, dtype=float) - np.asarray(b, dtype=float)) * self._resolution)

    @staticmethod
    def _altitude_at(point_ne: np.ndarray, request: AvoidancePlanRequest) -> float:
        direction = request.goal_neu[:2] - request.start_neu[:2]
        denom = float(np.dot(direction, direction))
        if denom <= 1.0:
            return float(request.goal_neu[2])
        progress = float(np.dot(point_ne - request.start_neu[:2], direction) / denom)
        progress = float(np.clip(progress, 0.0, 1.0))
        return float((1.0 - progress) * request.start_neu[2] + progress * request.goal_neu[2])
