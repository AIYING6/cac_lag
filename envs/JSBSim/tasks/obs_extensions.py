"""Optional observation extensions (situation / formation), aligned with CAC yaml flags."""

from typing import Dict, Optional

import numpy as np

from ..systems.formation.formation_role import FormationRole
from ..systems.situation_awareness.assessment import SituationAssessment

SITUATION_OBS_DIM = 4
FORMATION_OBS_DIM = 5

THREAT_TO_NORM = {
    "none": 0.0,
    "low": 0.25,
    "medium": 0.5,
    "high": 0.75,
    "critical": 1.0,
}


def extra_obs_dims(use_situation_obs: bool, use_formation_obs: bool) -> int:
    size = 0
    if use_situation_obs:
        size += SITUATION_OBS_DIM
    if use_formation_obs:
        size += FORMATION_OBS_DIM
    return size


def _get_situation(env, agent_id: str) -> Dict:
    step_info = getattr(env, "_step_info", None) or {}
    situation = step_info.get("situation", {}).get(agent_id)
    if situation is not None:
        return situation
    agent = env.agents[agent_id]
    sensor_system = getattr(agent, "sensor_system", None)
    if sensor_system is None:
        return {}
    return SituationAssessment().assess(
        agent,
        sensor_system,
        env.system_configs.get_combat(),
        getattr(env, "current_step", 0),
    )


def _get_formation(env, agent_id: str) -> Dict:
    step_info = getattr(env, "_step_info", None) or {}
    return step_info.get("formation", {}).get(agent_id, {})


def fill_situation_obs(env, agent_id: str, norm_obs: np.ndarray, offset: int) -> int:
    """Write +4 situation dims starting at offset+1 (CAC-style summary)."""
    situation = _get_situation(env, agent_id)
    threat_level = str(situation.get("threat_level", "none"))
    nearest_range = situation.get("nearest_enemy_range_m")
    known_missiles = situation.get("known_hostile_missiles", []) or []
    max_enemies = max(len(env.agents[agent_id].enemies), 1)

    norm_obs[offset + 1] = THREAT_TO_NORM.get(threat_level, 0.0)
    norm_obs[offset + 2] = float(nearest_range) / 50000.0 if nearest_range is not None else 0.0
    norm_obs[offset + 3] = 1.0 if situation.get("attack_window_open", False) else 0.0
    norm_obs[offset + 4] = len(known_missiles) / float(max_enemies)
    return offset + SITUATION_OBS_DIM


def fill_formation_obs(env, agent_id: str, norm_obs: np.ndarray, offset: int) -> int:
    """Write +5 formation dims starting at offset+1."""
    agent = env.agents[agent_id]
    formation_info = _get_formation(env, agent_id)
    role_name = formation_info.get("role")
    if role_name is None and hasattr(agent, "formation_role"):
        role = agent.formation_role
        role_name = role.name if isinstance(role, FormationRole) else str(role)

    if role_name == "LEADER":
        norm_obs[offset + 1] = 1.0
    elif role_name == "WINGMAN":
        norm_obs[offset + 1] = 0.5
    else:
        norm_obs[offset + 1] = 0.0

    norm_obs[offset + 2] = 1.0 if formation_info.get("in_formation", False) else 0.0
    deviation = formation_info.get("deviation_m")
    norm_obs[offset + 3] = float(deviation) / 2000.0 if deviation is not None else 0.0

    spacing = float(getattr(env.system_configs.get_combat(), "formation_target_spacing_m", 1000.0))
    formation = getattr(agent, "formation", None)
    leader = getattr(agent, "formation_leader", None)
    if formation is not None and leader is not None and hasattr(formation, "get_wingman_desired_world_position"):
        try:
            desired = formation.get_wingman_desired_world_position(agent)
            actual = agent.get_position()
            delta = actual - desired
            norm_obs[offset + 4] = float(np.linalg.norm(delta[:2])) / max(spacing, 1.0)
        except Exception:
            norm_obs[offset + 4] = 0.0
    else:
        norm_obs[offset + 4] = 0.0

    norm_obs[offset + 5] = 1.0 if formation_info.get("leader_uid") or role_name == "LEADER" else 0.0
    return offset + FORMATION_OBS_DIM
