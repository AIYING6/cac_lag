"""Nine-grid cluster matrix acceptance tests (T-MTX-01 ~ T-MTX-09).

Matrix dimensions: cluster_preset × cluster_decision_mode (task setting).
Scenario yaml (aircraft count, formations) is independent — override via CLUSTER_MATRIX_BASE.

Fast offline gates (no JSBSim): clustercontrol/tests/test_search_acceptance_offline.py
Run: scripts/fast_acceptance.ps1  or  pytest
Full simulation: scripts/slow_integration.ps1  (PowerShell: do not use bare -m slow)
"""

from __future__ import annotations

import hashlib
import json
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from clustercontrol.clustercontrol.overlay import default_search_overlay
from clustercontrol.clustercontrol.session import SessionRunner
from envs.JSBSim.systems.cluster.snapshot import count_snapshot_entries

BASE_SCENARIO = os.environ.get("CLUSTER_MATRIX_BASE", "3v3/NoWeapon/ClusterSearchUAV")

MATRIX_CASES = [
    pytest.param("search", "open_loop", id="F-03-01"),
    pytest.param("search", "software_closed", id="F-03-02"),
    pytest.param("search", "human_in_loop", id="F-03-03"),
    pytest.param("cluster_avoidance", "open_loop", id="F-03-04"),
    pytest.param("cluster_avoidance", "software_closed", id="F-03-05"),
    pytest.param("cluster_avoidance", "human_in_loop", id="F-03-06"),
    pytest.param("track_strike", "open_loop", id="F-03-07"),
    pytest.param("track_strike", "software_closed", id="F-03-08"),
    pytest.param("track_strike", "human_in_loop", id="F-03-09"),
]

STEPS = 120
SEARCH_OVERLAY = default_search_overlay(red_count=3, blue_count=2)


def _search_overlay_for_mode(mode: str) -> dict:
    overlay = dict(SEARCH_OVERLAY)
    overlay["cluster_decision_mode"] = mode
    overlay["formation_locked"] = mode == "open_loop"
    return overlay


def _run_episode(
    preset: str,
    mode: str,
    steps: int = STEPS,
    scenario: str = BASE_SCENARIO,
    *,
    session_overlay=None,
) -> dict:
    overlay = session_overlay
    if preset == "search" and overlay is None:
        overlay = _search_overlay_for_mode(mode)
    runner = SessionRunner(scenario, preset, mode, seed=0, session_overlay=overlay)
    runner.start()
    last = {}
    phases = set()
    try:
        remaining = steps
        while remaining > 0:
            chunk = min(10, remaining)
            snaps = runner.step(chunk)
            last = snaps[-1]
            cluster = last.get("cluster") or {}
            if cluster.get("phase"):
                phases.add(cluster["phase"])
            remaining -= chunk
    finally:
        runner.close()
    metrics = last.get("cluster_metrics") or {}
    cluster = last.get("cluster") or {}
    return {
        "snapshot": last,
        "phases": phases,
        "adaptation_events": int(metrics.get("adaptation_events", 0)),
        "preset": cluster.get("preset"),
        "decision_mode": cluster.get("decision_mode"),
        "field_count": count_snapshot_entries(last),
        "pending": last.get("cluster_pending_commands") or [],
        "agent_count": len(last.get("agents") or []),
        "scenario": scenario,
        "metrics": metrics,
        "cluster": cluster,
    }


def _red_formation_store_json(store: dict | None) -> str:
    if not store:
        return "{}"
    red_only = {k: v for k, v in store.items() if str(k).startswith("red")}
    return json.dumps(red_only, sort_keys=True)


def _red_formation_ids_from_snap(snap: dict) -> list[str]:
    store = snap.get("formation_store") or snap.get("formations") or {}
    red_ids = [fid for fid in store if str(fid).startswith("red")]
    if red_ids:
        return sorted(red_ids)
    from_agents = {
        str(a.get("formation_id"))
        for a in (snap.get("agents") or [])
        if str(a.get("color", "")).lower() == "red" and a.get("formation_id")
    }
    return sorted(fid for fid in from_agents if str(fid).startswith("red"))


def _run_search_trace(mode: str, steps: int) -> dict:
    """Step search episode and record coverage / phase timeline."""
    overlay = _search_overlay_for_mode(mode)
    runner = SessionRunner(BASE_SCENARIO, "search", mode, seed=0, session_overlay=overlay)
    runner.start()
    coverage_series: list[float] = []
    formation_events: list[dict] = []
    formation_store_initial = None
    formation_store_final = None
    patrol_routes_hash_initial = None
    patrol_routes_hash_final = None
    objectives_step = None
    rtb_step = None
    last = {}
    env = runner._env
    try:
        remaining = steps
        while remaining > 0:
            chunk = min(10, remaining)
            snaps = runner.step(chunk)
            for snap in snaps:
                step_idx = int(snap.get("step") or snap.get("step_index") or 0)
                metrics = snap.get("cluster_metrics") or {}
                cov = float(metrics.get("coverage", 0.0))
                coverage_series.append(cov)
                cluster = snap.get("cluster") or {}
                if metrics.get("objectives_met") and objectives_step is None:
                    objectives_step = step_idx
                if cluster.get("phase") == "rtb" and rtb_step is None:
                    rtb_step = step_idx
                events = snap.get("formation_events") or []
                if events:
                    formation_events.extend(events)
                store = snap.get("formation_store")
                if (
                    formation_store_initial is None
                    and step_idx >= 50
                    and store
                    and "red_a" in store
                ):
                    formation_store_initial = _red_formation_store_json(store)
                if patrol_routes_hash_initial is None and env is not None:
                    patrol_routes_hash_initial = hashlib.sha256(
                        json.dumps(getattr(env.config, "patrol_routes", {}), sort_keys=True).encode()
                    ).hexdigest()
                last = snap
            remaining -= chunk
        formation_store_final = _red_formation_store_json(last.get("formation_store"))
        if formation_store_final == "{}":
            formation_store_final = _red_formation_store_json(last.get("formations"))
        if env is not None:
            patrol_routes_hash_final = hashlib.sha256(
                json.dumps(getattr(env.config, "patrol_routes", {}), sort_keys=True).encode()
            ).hexdigest()
    finally:
        runner.close()
    return {
        "snapshot": last,
        "coverage_series": coverage_series,
        "formation_events": formation_events,
        "formation_store_initial": formation_store_initial,
        "formation_store_final": formation_store_final,
        "patrol_routes_hash_initial": patrol_routes_hash_initial,
        "patrol_routes_hash_final": patrol_routes_hash_final,
        "objectives_step": objectives_step,
        "rtb_step": rtb_step,
        "metrics": last.get("cluster_metrics") or {},
        "cluster": last.get("cluster") or {},
    }


@pytest.mark.parametrize("preset,mode", MATRIX_CASES)
def test_matrix_runs_without_crash(preset, mode):
    result = _run_episode(preset, mode, steps=80)
    assert result["preset"] == preset
    assert result["decision_mode"] == mode
    assert result["field_count"] >= 15
    assert len(result["phases"]) >= 1
    assert result["agent_count"] >= 2


@pytest.mark.parametrize("preset", ["search", "cluster_avoidance", "track_strike"])
def test_closed_more_adaptive_than_open(preset):
    open_result = _run_episode(preset, "open_loop", steps=STEPS)
    closed_result = _run_episode(preset, "software_closed", steps=STEPS)
    assert closed_result["adaptation_events"] > open_result["adaptation_events"]


@pytest.mark.slow
def test_matrix_search_open():
    """F-03-01: open_loop invariance — no split, fixed patrol routes."""
    trace = _run_search_trace("open_loop", steps=200)
    assert not trace["formation_events"]
    assert trace["patrol_routes_hash_initial"] == trace["patrol_routes_hash_final"]
    red_formations = _red_formation_ids_from_snap(trace["snapshot"])
    assert len(red_formations) == 1, "open_loop must not split red formations"


@pytest.mark.slow
def test_matrix_search_closed():
    """F-03-02: software_closed — coverage rises, identify, objectives_met → rtb."""
    trace = _run_search_trace("software_closed", steps=650)
    series = trace["coverage_series"]
    assert series, "expected coverage samples"
    for prev, cur in zip(series, series[1:]):
        assert cur >= prev - 1e-9, "coverage must be monotonic non-decreasing"
    metrics = trace["metrics"]
    required = int(metrics.get("targets_required", 0)) or 2
    assert int(metrics.get("targets_identified", 0)) >= required
    assert float(metrics.get("coverage", 0.0)) >= 0.85
    assert metrics.get("objectives_met") is True
    assert trace["objectives_step"] is not None
    assert trace["objectives_step"] >= 200, (
        f"expected min_patrol_steps patrol before objectives, got step {trace['objectives_step']}"
    )
    assert trace["rtb_step"] is not None
    assert trace["rtb_step"] - trace["objectives_step"] <= 3
    assert trace["cluster"].get("phase") in ("rtb", "complete")
    split_events = [e for e in trace["formation_events"] if e.get("type") == "split"]
    assert split_events, "expected R3 split when gaps exist"


@pytest.mark.slow
def test_matrix_search_human():
    """F-03-03: human_in_loop queues focus_recon; split only after approval."""
    trace = _run_search_trace("human_in_loop", steps=200)
    split_events = [e for e in trace["formation_events"] if e.get("type") == "split"]
    assert not split_events, "human_in_loop must not auto-split before approval"

    overlay = _search_overlay_for_mode("human_in_loop")
    runner = SessionRunner(BASE_SCENARIO, "search", "human_in_loop", seed=0, session_overlay=overlay)
    runner.start()
    try:
        approved = 0
        for _ in range(650):
            snaps = runner.step(1)
            pending = snaps[-1].get("cluster_pending_commands") or []
            for cmd in pending:
                if cmd.get("action") == "focus_recon" and cmd.get("status", "pending") == "pending":
                    if runner.approve_command(str(cmd["command_id"])):
                        approved += 1
        metrics = runner.get_snapshot().get("cluster_metrics") or {}
        assert approved >= 1, "expected at least one focus_recon approval during search"
        assert int(metrics.get("targets_identified", 0)) >= int(metrics.get("targets_required", 0) or 2)
        assert metrics.get("objectives_met") is True
    finally:
        runner.close()


def test_human_mode_no_auto_split():
    """Human-in-loop keeps formations intact until operator approves gap response."""
    human = _run_episode("search", "human_in_loop", steps=200)
    closed = _run_episode("search", "software_closed", steps=200)
    assert int(human["metrics"].get("formation_splits", 0) or 0) == 0
    assert closed["adaptation_events"] > human["adaptation_events"]


def test_search_matrix_uses_search_env():
    """Search preset must load SearchEnv + SearchMissionTask."""
    from envs.JSBSim.search_mission.env import SearchEnv
    from envs.JSBSim.search_mission.task import SearchMissionTask

    overlay = _search_overlay_for_mode("software_closed")
    runner = SessionRunner(BASE_SCENARIO, "search", "software_closed", seed=0, session_overlay=overlay)
    runner.start()
    try:
        assert isinstance(runner._env, SearchEnv)
        assert isinstance(runner._env.task, SearchMissionTask)
    finally:
        runner.close()


def test_5v5_cluster_search_yaml_resolves_search_env():
    from envs.JSBSim.search_mission.env import SearchEnv

    runner = SessionRunner(
        "5v5/NoWeapon/ClusterSearch_Closed",
        "search",
        "software_closed",
        seed=0,
    )
    runner.start()
    try:
        assert isinstance(runner._env, SearchEnv)
        assert len(runner._env.agents) >= 10
    finally:
        runner.close()


@pytest.mark.slow
def test_matrix_search_closed_mission_complete():
    """F-03-02 lifecycle: objectives_met -> rtb -> mission_complete."""
    trace = _run_search_trace("software_closed", steps=3000)
    metrics = trace["metrics"]
    assert metrics.get("objectives_met") is True
    assert trace["rtb_step"] is not None
    assert trace["cluster"].get("phase") == "complete", (
        f"expected complete, got {trace['cluster'].get('phase')!r}; "
        f"rtb_progress={metrics.get('rtb_progress')}"
    )
    assert metrics.get("mission_complete") is True


@pytest.mark.slow
def test_matrix_search_human_h1_override():
    """F-03-03: H1 set_search_area applies on next step."""
    overlay = _search_overlay_for_mode("human_in_loop")
    runner = SessionRunner(BASE_SCENARIO, "search", "human_in_loop", seed=0, session_overlay=overlay)
    runner.start()
    try:
        runner.step(30)
        result = runner.apply_override(
            "set_search_area",
            {"center": [120.1, 60.08], "width_km": 25.0, "height_km": 25.0},
        )
        assert result.get("ok") is True
        snap = runner.step(1)[-1]
        mg = snap.get("mission_geometry") or {}
        search = mg.get("search_area") or {}
        assert search.get("center") == [120.1, 60.08]
        assert float(search.get("width_km", 0)) == 25.0
    finally:
        runner.close()


@pytest.mark.parametrize(
    "scenario",
    [
        "3v3/NoWeapon/CommandSelfplay",
        "5v5/NoWeapon/CommandAcceptance",
    ],
)
def test_same_preset_mode_on_different_fleet_sizes(scenario):
    result = _run_episode("search", "software_closed", steps=40, scenario=scenario)
    assert result["preset"] == "search"
    assert result["decision_mode"] == "software_closed"
    assert result["agent_count"] >= 2
