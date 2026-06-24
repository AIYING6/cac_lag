"""Build unified ClusterSnapshot JSON from per-step env info (Phase 1 data plane)."""

from __future__ import annotations

from typing import Any, Dict, List, Mapping, MutableMapping, Optional

CLUSTER_SNAPSHOT_SCHEMA_VERSION = 1

SNAPSHOT_INFO_KEYS = (
    "aircraft_catalog",
    "sensors",
    "situation",
    "unified_picture",
    "comm_network",
    "comm_messages",
    "comm_events",
    "formation",
    "formations",
    "formation_store",
    "formation_datalink",
    "formation_events",
    "command_decision",
    "command_plans",
    "commands",
    "task_assignment",
    "command_tracking",
    "command_reposition",
    "path_planning",
    "battlefield",
    "effectiveness",
)


def _aggregate_execution_metrics(info: Mapping[str, Any]) -> Dict[str, Any]:
    command_decision = info.get("command_decision") or {}
    if not isinstance(command_decision, dict):
        return {}
    by_leader: Dict[str, Any] = {}
    for leader_uid, entry in command_decision.items():
        if not isinstance(entry, dict):
            continue
        metrics = entry.get("execution_metrics")
        if isinstance(metrics, dict) and metrics:
            by_leader[str(leader_uid)] = metrics
    if not by_leader:
        return {}
    return {"by_leader": by_leader}


def _build_agents_array(env, info: Mapping[str, Any]) -> List[Dict[str, Any]]:
    task_assignment = info.get("task_assignment") or {}
    catalog_agents = ((info.get("aircraft_catalog") or {}).get("agents") or {})
    rows: List[Dict[str, Any]] = []
    for uid in sorted(env.agents.keys()):
        agent = env.agents[uid]
        assign = task_assignment.get(uid) if isinstance(task_assignment, dict) else {}
        if not isinstance(assign, dict):
            assign = {}
        catalog_entry = catalog_agents.get(uid) if isinstance(catalog_agents, dict) else {}
        if not isinstance(catalog_entry, dict):
            catalog_entry = {}
        rows.append(
            {
                "uid": uid,
                "color": str(getattr(agent, "color", "")),
                "alive": bool(getattr(agent, "is_alive", True)),
                "aircraft_type": catalog_entry.get("aircraft_type") or getattr(agent, "aircraft_type", ""),
                "formation_id": getattr(agent, "formation_id", None),
                "formation_role": str(getattr(agent, "formation_role", "free")),
                "position": [float(v) for v in agent.get_position()],
                "velocity": [float(v) for v in agent.get_velocity()],
                "assigned_task": assign.get("assigned_task"),
                "assigned_target_id": assign.get("assigned_target_id"),
                "assigned_waypoint": assign.get("assigned_waypoint"),
            }
        )
    return rows


def build_cluster_snapshot(env, info: Optional[Mapping[str, Any]] = None) -> Dict[str, Any]:
    """Aggregate ctx.info subsystems into one exportable JSON document."""
    payload = dict(info or {})
    combat = env.system_configs.get_combat()
    step = int(payload.get("current_step", getattr(env, "current_step", 0)))
    sim_time = round(step * float(getattr(env, "time_interval", 0.0)), 4)

    snapshot: Dict[str, Any] = {
        "schema_version": CLUSTER_SNAPSHOT_SCHEMA_VERSION,
        "step": step,
        "step_index": step,
        "sim_time": sim_time,
        "scenario": getattr(env, "config_name", ""),
        "features_enabled": env.get_system_status().get("features_enabled", {}),
        "cluster": {
            "preset": getattr(combat, "cluster_preset", None),
            "decision_mode": getattr(combat, "cluster_decision_mode", "software_closed"),
            "phase": "idle",
            "flight_mode": getattr(combat, "flight_mode", "rule_only"),
        },
        "agents": _build_agents_array(env, payload),
        "execution_metrics": _aggregate_execution_metrics(payload),
        "cluster_metrics": {},
        "engagement_rule": getattr(combat, "engagement_rule", "WEAPONS_FREE"),
        "comm_max_range_m": float(getattr(combat, "comm_max_range_m", 200000.0)),
    }

    for key in SNAPSHOT_INFO_KEYS:
        value = payload.get(key)
        if value is not None:
            snapshot[key] = value

    if hasattr(env, "_weapon_system"):
        snapshot["remaining_missiles"] = env._weapon_system.get_remaining_missiles()

    return snapshot


def count_snapshot_entries(snapshot: Mapping[str, Any]) -> int:
    """Count top-level snapshot fields (acceptance: >20 information entries)."""
    return len(snapshot)
