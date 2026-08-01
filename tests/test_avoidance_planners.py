import numpy as np
import pytest

from envs.JSBSim.systems.path_planning.avoidance.geometry import path_is_safe
from envs.JSBSim.systems.path_planning.avoidance.models import (
    AvoidancePlanRequest,
    CylindricalThreatZone,
)
from envs.JSBSim.systems.path_planning.avoidance.registry import create_avoidance_planner


def build_request() -> AvoidancePlanRequest:
    return AvoidancePlanRequest(
        start_neu=np.array([0.0, 0.0, 1000.0]),
        goal_neu=np.array([12000.0, 0.0, 1000.0]),
        start_velocity_neu_mps=np.array([150.0, 0.0, 0.0]),
        start_heading_rad=0.0,
        threat_zones=[
            CylindricalThreatZone(
                source_id="sam-1",
                center_ne=np.array([6000.0, 0.0]),
                radius_m=1800.0,
                min_alt_m=0.0,
                max_alt_m=3000.0,
            )
        ],
        formation_radius_m=200.0,
        safety_margin_m=400.0,
        tracking_error_margin_m=100.0,
        grid_resolution_m=800.0,
        max_iterations=20000,
        min_turn_radius_m=1000.0,
        random_seed=1,
    )


@pytest.mark.parametrize(
    "algorithm",
    ["weighted_astar", "dstar_lite", "kinodynamic_rrt_star"],
)
def test_each_algorithm_returns_safe_goal_reaching_path(algorithm: str):
    request = build_request()
    result = create_avoidance_planner(algorithm).plan(request)

    assert result.valid, result.reason
    assert np.allclose(result.waypoints_neu[0], request.start_neu)
    assert np.allclose(result.waypoints_neu[-1], request.goal_neu)
    assert path_is_safe(
        result.waypoints_neu,
        request.threat_zones,
        request.effective_margin_m,
    )


def test_dstar_lite_replans_after_threat_change():
    request = build_request()
    planner = create_avoidance_planner("dstar_lite")
    first = planner.plan(request)
    assert first.valid

    request.threat_zones = tuple(request.threat_zones) + (
        CylindricalThreatZone(
            source_id="sam-2",
            center_ne=np.array([7000.0, -3000.0]),
            radius_m=1300.0,
            min_alt_m=0.0,
            max_alt_m=3000.0,
        ),
    )
    request.threat_version += 1
    second = planner.plan(request)

    assert second.valid
    assert second.threat_version == 1
    assert path_is_safe(second.waypoints_neu, request.threat_zones, request.effective_margin_m)
