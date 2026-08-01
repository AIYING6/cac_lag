"""RTB complete must sync coord._mission_complete so the session runner can stop."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import numpy as np

from clustercontrol.track_strike_mission.orchestrator import TrackStrikeMissionOrchestrator
from clustercontrol.types import ClusterPhase


class _Agent:
    def __init__(self, uid: str, pos: np.ndarray, alive: bool = True):
        self.uid = uid
        self.is_alive = alive
        self._pos = np.asarray(pos, dtype=float)

    def get_position(self):
        return self._pos.copy()


def test_rtb_complete_sets_coord_mission_complete_and_stops_phase():
    orch = TrackStrikeMissionOrchestrator()
    a1 = _Agent("A0100", np.array([0.0, 0.0, 800.0]))
    a2 = _Agent("A0200", np.array([10.0, 0.0, 800.0]))
    env = SimpleNamespace(
        agents={"A0100": a1, "A0200": a2},
        ego_ids=["A0100", "A0200"],
        enm_ids=["B0100"],
        config=SimpleNamespace(mission_geometry={}),
    )
    orch._departure_points = {
        "A0100": np.array([0.0, 0.0, 800.0]),
        "A0200": np.array([10.0, 0.0, 800.0]),
    }
    orch._targets_identified = 1
    orch._targets_required = 1
    orch._rtb_entered_step = 0
    orch._rtb_arrived = {"A0100", "A0200"}

    coord = SimpleNamespace(
        _phase=ClusterPhase.RTB,
        _phases_seen=set([ClusterPhase.RTB.value]),
        _mission_complete=False,
        _objectives_met=False,
        _targets_identified=0,
        _formation=None,
        command_gate=MagicMock(list_pending=MagicMock(return_value=[])),
    )
    ctx = SimpleNamespace(step_index=100, info={})

    with (
        patch.object(orch, "_prepare_rtb"),
        patch.object(orch, "_record_rtb_arrivals"),
        patch.object(orch, "_publish_progress"),
        patch(
            "clustercontrol.track_strike_mission.orchestrator.mission_complete",
            return_value=True,
        ),
        patch(
            "clustercontrol.track_strike_mission.orchestrator.rtb_progress",
            return_value=1.0,
        ),
        patch(
            "clustercontrol.search_orchestration_viz.build_search_orchestration",
            return_value={},
        ),
    ):
        orch.post_command(env, ctx, MagicMock(), coord)

    assert orch._mission_complete is True
    assert coord._mission_complete is True
    assert coord._phase == ClusterPhase.COMPLETE
    assert ctx.info.get("cluster_mission_complete") is True

    # Subsequent COMPLETE steps must keep the flag sticky for SessionRunner.
    ctx2 = SimpleNamespace(step_index=101, info={})
    with (
        patch.object(orch, "_publish_progress"),
        patch(
            "clustercontrol.search_orchestration_viz.build_search_orchestration",
            return_value={},
        ),
    ):
        orch.post_command(env, ctx2, MagicMock(), coord)
    assert coord._mission_complete is True


def test_post_command_syncs_mission_complete_when_already_complete():
    orch = TrackStrikeMissionOrchestrator()
    orch._mission_complete = True
    orch._targets_identified = 2
    orch._targets_required = 2
    coord = SimpleNamespace(
        _phase=ClusterPhase.COMPLETE,
        _phases_seen=set([ClusterPhase.COMPLETE.value]),
        _mission_complete=False,
        _objectives_met=False,
        _targets_identified=0,
        command_gate=MagicMock(list_pending=MagicMock(return_value=[])),
    )
    env = SimpleNamespace(agents={}, ego_ids=[], enm_ids=[], config=SimpleNamespace(mission_geometry={}))
    ctx = SimpleNamespace(step_index=50, info={})
    with (
        patch.object(orch, "_publish_progress"),
        patch(
            "clustercontrol.search_orchestration_viz.build_search_orchestration",
            return_value={},
        ),
    ):
        orch.post_command(env, ctx, MagicMock(), coord)
    assert coord._mission_complete is True
    assert coord._objectives_met is True
