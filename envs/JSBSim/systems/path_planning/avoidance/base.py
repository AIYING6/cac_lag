"""Base class and common result validation for avoidance algorithms."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import List, Sequence

import numpy as np

from .geometry import (
    min_path_clearance_m,
    path_is_safe,
    path_threat_exposure,
    polyline_length,
    validate_vertical_rates,
)
from .models import AvoidancePlanRequest, AvoidancePlanResult


class AvoidancePathPlanner(ABC):
    algorithm_name = "base"

    @abstractmethod
    def plan(self, request: AvoidancePlanRequest) -> AvoidancePlanResult:
        raise NotImplementedError

    def _finalize(
        self,
        request: AvoidancePlanRequest,
        points: Sequence[np.ndarray],
        *,
        metadata: dict | None = None,
    ) -> AvoidancePlanResult:
        normalized: List[np.ndarray] = [np.asarray(point, dtype=float)[:3].copy() for point in points]
        if not normalized:
            return AvoidancePlanResult.invalid(self.algorithm_name, "empty_path", request.threat_version)
        if float(np.linalg.norm(normalized[0] - request.start_neu)) > 1.0:
            normalized.insert(0, request.start_neu.copy())
        else:
            normalized[0] = request.start_neu.copy()
        if float(np.linalg.norm(normalized[-1] - request.goal_neu)) > 1.0:
            normalized.append(request.goal_neu.copy())
        else:
            normalized[-1] = request.goal_neu.copy()

        if not path_is_safe(normalized, request.threat_zones, request.effective_margin_m):
            return AvoidancePlanResult.invalid(self.algorithm_name, "path_intersects_threat", request.threat_version)
        if not validate_vertical_rates(
            normalized,
            request.cruise_speed_mps,
            request.max_climb_rate_mps,
            request.max_descent_rate_mps,
        ):
            return AvoidancePlanResult.invalid(self.algorithm_name, "vertical_rate_limit", request.threat_version)

        distance = polyline_length(normalized)
        return AvoidancePlanResult(
            algorithm=self.algorithm_name,
            waypoints_neu=normalized,
            valid=True,
            total_distance_m=distance,
            estimated_time_s=distance / max(request.cruise_speed_mps, 1.0),
            threat_exposure=path_threat_exposure(
                normalized,
                request.threat_zones,
                request.effective_margin_m,
            ),
            min_threat_clearance_m=min_path_clearance_m(
                normalized,
                request.threat_zones,
                request.effective_margin_m,
            ),
            threat_version=request.threat_version,
            metadata=dict(metadata or {}),
        )
