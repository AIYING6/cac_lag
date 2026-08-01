"""Cluster phase transitions (stub — full logic in Phase 1)."""

from __future__ import annotations

from .types import ClusterPhase, ClusterPreset


def initial_phase(preset: ClusterPreset) -> ClusterPhase:
    if preset == ClusterPreset.TRACK_STRIKE:
        return ClusterPhase.PATROL
    return ClusterPhase.TAKEOFF


def next_phase(current: ClusterPhase, preset: ClusterPreset) -> ClusterPhase:
    order = {
        ClusterPhase.IDLE: ClusterPhase.TAKEOFF,
        ClusterPhase.TAKEOFF: ClusterPhase.PATROL,
        ClusterPhase.PATROL: ClusterPhase.DETECT if preset != ClusterPreset.CLUSTER_AVOIDANCE else ClusterPhase.RTB,
        ClusterPhase.DETECT: ClusterPhase.ENGAGE if preset == ClusterPreset.TRACK_STRIKE else ClusterPhase.RTB,
        ClusterPhase.ENGAGE: ClusterPhase.RTB,
        ClusterPhase.RTB: ClusterPhase.COMPLETE,
        ClusterPhase.COMPLETE: ClusterPhase.COMPLETE,
    }
    return order.get(current, ClusterPhase.IDLE)
