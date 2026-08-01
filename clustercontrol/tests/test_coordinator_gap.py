"""Coordinator gap replan — coverage high but identify incomplete must still replan."""

from types import SimpleNamespace

from clustercontrol.coordinator import ClusterCoordinator
from clustercontrol.types import ClusterDecisionMode


def test_gap_replan_runs_when_coverage_met_but_objectives_not():
    coord = ClusterCoordinator()
    coord._formation = SimpleNamespace(
        is_locked=lambda: False,
        events=[],
        maybe_merge_transient=lambda **kwargs: None,
        split=lambda *args, **kwargs: SimpleNamespace(ok=True),
    )
    coord._coverage = 0.9
    coord._objectives_met = False
    coord._targets_identified = 1
    coord._search_tracker = SimpleNamespace(threshold=0.85)
    coord._last_gap_split_step = -999

    called = False

    def _split_small(env, formation, formation_id, members, lat, lon, step, gap=None):
        nonlocal called
        called = True

    coord._split_small_gap = _split_small
    class _Member:
        def __init__(self, uid):
            self.uid = uid
            self.formation_role = None

    coord._pick_red_formation = lambda env: ("red_a", [_Member("A0100"), _Member("A0200")])

    env = SimpleNamespace(config=SimpleNamespace(mission_geometry={"gap_replan": {"large_gap_ratio": 0.15}}))
    ctx = SimpleNamespace(step_index=100, info={})
    gap = {
        "uncovered_ratio": 0.1,
        "gap_center_lat": 60.05,
        "gap_center_lon": 120.0,
    }

    coord._maybe_r3_gap_response(env, ctx, gap)
    assert called
