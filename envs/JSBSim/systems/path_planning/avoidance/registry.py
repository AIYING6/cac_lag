"""Planner registry for the cluster avoidance mission."""

from __future__ import annotations

from .base import AvoidancePathPlanner
from .dstar_lite import DStarLitePlanner
from .kinodynamic_rrt_star import KinodynamicRRTStarPlanner
from .models import AvoidanceAlgorithm
from .weighted_astar import WeightedAStarPlanner


def create_avoidance_planner(name: str) -> AvoidancePathPlanner:
    algorithm = AvoidanceAlgorithm.from_string(name)
    if algorithm == AvoidanceAlgorithm.DSTAR_LITE:
        return DStarLitePlanner()
    if algorithm == AvoidanceAlgorithm.KINODYNAMIC_RRT_STAR:
        return KinodynamicRRTStarPlanner()
    return WeightedAStarPlanner()
