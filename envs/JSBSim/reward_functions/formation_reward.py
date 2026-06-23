"""Formation keeping reward (minimal, adapted from CAC formation_reward.py)."""

import numpy as np

from ..systems.formation.formation_role import FormationRole
from .reward_function_base import BaseRewardFunction


class FormationKeepingReward(BaseRewardFunction):
    """Reward wingmen for staying near desired formation slot (leaders get 0)."""

    def __init__(self, config):
        super().__init__(config)
        self.max_deviation = float(getattr(config, "formation_max_deviation_m", 2000.0))
        self.keeping_bonus = float(getattr(config, "formation_keeping_bonus", 0.05))
        self.deviation_penalty = float(getattr(config, "formation_deviation_penalty", -0.001))
        self.reward_item_names = ["FormationKeepingReward", "position_reward"]

    def get_reward(self, task, env, agent_id):
        agent = env.agents[agent_id]
        if getattr(agent, "formation_role", FormationRole.FREE) != FormationRole.WINGMAN:
            return self._process(0.0, agent_id, (0.0,))

        formation = getattr(agent, "formation", None)
        leader = getattr(agent, "formation_leader", None)
        if formation is None or leader is None or not leader.is_alive or not agent.is_alive:
            return self._process(0.0, agent_id, (0.0,))

        try:
            desired = formation.get_wingman_desired_world_position(agent)
            deviation = float(np.linalg.norm(agent.get_position() - desired))
        except Exception:
            return self._process(0.0, agent_id, (0.0,))

        tolerance = float(getattr(env.system_configs.get_combat(), "formation_spacing_tolerance_m", 500.0))
        if deviation <= tolerance:
            position_reward = self.keeping_bonus
        elif deviation < self.max_deviation:
            normalized = deviation / max(self.max_deviation, 1.0)
            position_reward = self.deviation_penalty * self.max_deviation * normalized
        else:
            position_reward = self.deviation_penalty * self.max_deviation * 2.0

        return self._process(position_reward, agent_id, (position_reward,))
