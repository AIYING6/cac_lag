"""Search coverage grid unit tests."""

from clustercontrol.search_coverage import (
    coverage_grid_cells,
    coverage_ratio,
    gap_metrics,
    init_grid_from_mission_geometry,
    mark_coverage_sensor_sector,
    search_area_to_bbox,
)


def test_search_area_bbox_40km():
    bbox = search_area_to_bbox({"center": [120.0, 60.05], "width_km": 40.0, "height_km": 40.0})
    assert bbox["min_lat"] < 60.05 < bbox["max_lat"]
    assert bbox["min_lon"] < 120.0 < bbox["max_lon"]


def test_coverage_sector_marks_cells():
    mg = {
        "search_area": {"type": "rect", "center": [120.0, 60.05], "width_km": 40.0, "height_km": 40.0},
        "coverage": {"threshold": 0.85, "grid_cell_km": 10.0},
    }
    grid = init_grid_from_mission_geometry(mg)
    assert grid is not None
    mark_coverage_sensor_sector(grid, 60.05, 120.0, heading_deg=0.0, range_m=30000.0)
    assert coverage_ratio(grid) > 0.0
    cells = coverage_grid_cells(grid)
    assert len(cells) == int(grid["rows"]) * int(grid["cols"])
    assert any(c["covered"] for c in cells)
