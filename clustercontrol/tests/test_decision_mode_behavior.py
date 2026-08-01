"""Decision mode behavior helpers."""

from clustercontrol.decision_mode import (
    allows_auto_gap_response,
    allows_runtime_sensor_boundary,
    requires_gap_approval,
    uses_fixed_target_strike,
)
from clustercontrol.types import ClusterDecisionMode


def test_open_loop_disables_runtime_adaptation():
    assert not allows_auto_gap_response(ClusterDecisionMode.OPEN_LOOP)
    assert not allows_runtime_sensor_boundary(ClusterDecisionMode.OPEN_LOOP)
    assert not requires_gap_approval(ClusterDecisionMode.OPEN_LOOP)
    assert uses_fixed_target_strike(ClusterDecisionMode.OPEN_LOOP)


def test_closed_loop_enables_auto_gap_response():
    assert allows_auto_gap_response(ClusterDecisionMode.SOFTWARE_CLOSED)
    assert allows_runtime_sensor_boundary(ClusterDecisionMode.SOFTWARE_CLOSED)
    assert not requires_gap_approval(ClusterDecisionMode.SOFTWARE_CLOSED)
    assert not uses_fixed_target_strike(ClusterDecisionMode.SOFTWARE_CLOSED)


def test_human_in_loop_requires_gap_approval():
    assert not allows_auto_gap_response(ClusterDecisionMode.HUMAN_IN_LOOP)
    assert allows_runtime_sensor_boundary(ClusterDecisionMode.HUMAN_IN_LOOP)
    assert requires_gap_approval(ClusterDecisionMode.HUMAN_IN_LOOP)
    assert not uses_fixed_target_strike(ClusterDecisionMode.HUMAN_IN_LOOP)
