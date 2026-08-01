"""Search patrol route mode generators."""

import numpy as np

from clustercontrol.search_coverage import patrol_route_bbox, search_area_to_bbox
from clustercontrol.search_patrol import (
    SEARCH_ROUTE_MODES,
    generate_expanding_square_route,
    generate_lawnmower_route,
    generate_parallel_route,
    generate_search_route,
    normalize_search_route_mode,
)


class _Cfg:
    battle_field_center = [120.0, 60.05, 0.0]


class _Env:
    config = _Cfg()
    ego_ids = []
    agents = {}


SEARCH_AREA = {
    "type": "rect",
    "center": [120.0, 60.05],
    "width_km": 10.0,
    "height_km": 10.0,
}

MISSION_GEOMETRY = {
    "search_area": SEARCH_AREA,
    "coverage": {
        "azimuth_fov_deg": 75.0,
        "coverage_max_range_m": 3000.0,
    },
    "patrol": {
        "arrival_radius_m": 1200.0,
        "route_sensor_margin_m": 150.0,
    },
}


def test_normalize_search_route_mode_defaults_unknown():
    assert normalize_search_route_mode(None) == "lawnmower"
    assert normalize_search_route_mode("PARALLEL") == "parallel"
    assert normalize_search_route_mode("bogus") == "lawnmower"


def test_all_route_modes_produce_waypoints():
    env = _Env()
    for mode in SEARCH_ROUTE_MODES:
        route = generate_search_route(
            SEARCH_AREA,
            alt_m=2000.0,
            env=env,
            route_mode=mode,
            num_legs=8,
            strip_offset=0,
        )
        assert len(route) >= 8
        for wp in route:
            assert wp.shape == (3,)
            assert np.all(np.isfinite(wp))


def test_parallel_and_lawnmower_differ():
    env = _Env()
    parallel = generate_parallel_route(SEARCH_AREA, alt_m=2000.0, env=env, num_legs=6)
    lawnmower = generate_lawnmower_route(SEARCH_AREA, alt_m=2000.0, env=env, num_legs=6)
    assert len(parallel) == len(lawnmower)
    parallel_xy = np.asarray([wp[:2] for wp in parallel])
    lawnmower_xy = np.asarray([wp[:2] for wp in lawnmower])
    assert not np.allclose(parallel_xy, lawnmower_xy)


def test_expanding_square_rings_outward():
    env = _Env()
    route = generate_expanding_square_route(SEARCH_AREA, alt_m=2000.0, env=env, num_legs=8)
    assert len(route) >= 12
    dists = [float(np.linalg.norm(wp[:2])) for wp in route]
    assert max(dists) > min(dists)


def test_patrol_route_bbox_is_inset_inside_search_area():
    outer = search_area_to_bbox(SEARCH_AREA)
    inset = patrol_route_bbox(SEARCH_AREA, mission_geometry=MISSION_GEOMETRY)
    assert inset["min_lat"] > outer["min_lat"]
    assert inset["max_lat"] < outer["max_lat"]
    assert inset["min_lon"] > outer["min_lon"]
    assert inset["max_lon"] < outer["max_lon"]
