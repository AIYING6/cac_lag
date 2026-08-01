"""Decision mode branches: open_loop / software_closed / human_in_loop."""

from __future__ import annotations

from .types import ClusterDecisionMode


def allows_situational_adaptation(mode: ClusterDecisionMode) -> bool:
    return mode in (ClusterDecisionMode.SOFTWARE_CLOSED, ClusterDecisionMode.HUMAN_IN_LOOP)


def allows_auto_gap_response(mode: ClusterDecisionMode) -> bool:
    """Only full closed-loop may split/merge without operator approval."""
    return mode == ClusterDecisionMode.SOFTWARE_CLOSED


def allows_runtime_sensor_boundary(mode: ClusterDecisionMode) -> bool:
    """Open-loop patrol keeps pre-planned waypoints; no per-step boundary clamp."""
    return mode != ClusterDecisionMode.OPEN_LOOP


def requires_gap_approval(mode: ClusterDecisionMode) -> bool:
    """Human-in-loop queues focus_recon before aircraft deviate to fill gaps."""
    return mode == ClusterDecisionMode.HUMAN_IN_LOOP


def requires_human_approval(mode: ClusterDecisionMode) -> bool:
    return mode == ClusterDecisionMode.HUMAN_IN_LOOP


def uses_fixed_target_strike(mode: ClusterDecisionMode) -> bool:
    """Open-loop strike uses coordinates captured at detection, not live tracking."""
    return mode == ClusterDecisionMode.OPEN_LOOP
