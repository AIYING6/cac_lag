"""Tests for strip partition and FOV row spacing."""

from __future__ import annotations

import pytest

from clustercontrol.patrol_geometry import compute_swath_width_km
from clustercontrol.region_partition import assign_agents_to_strips, partition_search_strips
from clustercontrol.search_patrol import build_patrol_routes_config, normalize_partition_mode
from envs.JSBSim.systems.formation import FormationRole


SEARCH_AREA = {
    "type": "rect",
    "center": [120.0, 60.05],
    "width_km": 10.0,
    "height_km": 10.0,
}


def test_compute_swath_width_km_from_fov():
    spacing = compute_swath_width_km(3000.0, 75.0, overlap_ratio=0.1)
    assert 3.0 < spacing < 4.5


def test_partition_search_strips_count():
    strips = partition_search_strips(SEARCH_AREA, 3, axis="lat")
    assert len(strips) == 3
    heights = [float(s["height_km"]) for s in strips]
    assert all(h > 2.5 for h in heights)
    assert sum(heights) == pytest.approx(10.0, rel=0.05)


def test_assign_agents_to_strips_by_sorted_id():
    class Agent:
        def __init__(self, lat):
            self._lat = lat

        def get_geodetic(self):
            return 120.0, self._lat, 900.0

    env = type("Env", (), {"agents": {"A1": Agent(60.09), "A2": Agent(60.01), "A3": Agent(60.05)}})()
    strips = partition_search_strips(SEARCH_AREA, 3, axis="lat")
    assigned = assign_agents_to_strips(env, ["A1", "A2", "A3"], strips, axis="lat")
    assert len(assigned) == 3
    # Stable index order: A1 -> strip 0 (south), A2 -> strip 1, A3 -> strip 2 (north)
    assert assigned["A1"]["center"][1] < assigned["A2"]["center"][1] < assigned["A3"]["center"][1]


def test_build_patrol_routes_strip_mode_differs_per_agent():
    class Agent:
        def __init__(self, uid, lat):
            self.uid = uid
            self.color = "Red"
            self.formation_id = "red_a"
            self.formation_role = FormationRole.LEADER if uid == "A0100" else FormationRole.WINGMAN
            self._lat = lat

        def get_geodetic(self):
            return 120.0, self._lat, 900.0

        def get_position(self):
            return [0.0, 0.0, 900.0]

        def is_alive(self):
            return True

    mg = {
        "search_area": dict(SEARCH_AREA),
        "coverage": {"azimuth_fov_deg": 75.0, "coverage_max_range_m": 3000.0},
        "patrol": {
            "partition_mode": "strip",
            "strip_axis": "lat",
            "route_mode": "lawnmower",
            "row_overlap_ratio": 0.12,
        },
    }
    env = type(
        "Env",
        (),
        {
            "ego_ids": ["A0100", "A0200", "A0300"],
            "agents": {
                "A0100": Agent("A0100", 60.01),
                "A0200": Agent("A0200", 60.05),
                "A0300": Agent("A0300", 60.09),
            },
            "config": type(
                "Cfg",
                (),
                {
                    "battle_field_center": [120.0, 60.05, 0.0],
                    "formations": {
                        "red_a": {"leader": "A0100", "wingmen": ["A0200", "A0300"]},
                    },
                },
            )(),
        },
    )()
    routes = build_patrol_routes_config(env, mg)
    assert routes["A0100"] != routes["A0200"]
    assert routes["A0200"] != routes["A0300"]
    orch = env.config.search_patrol_orchestration
    assert orch["partition_mode"] == "strip"
    assert orch["row_spacing_km"] > 0
    assert "A0100" in orch["patrol_routes_latlon"]


def test_normalize_partition_mode_defaults_strip():
    assert normalize_partition_mode(None) == "strip"
    assert normalize_partition_mode("offset") == "offset"
