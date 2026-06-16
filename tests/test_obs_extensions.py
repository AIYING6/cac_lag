import os
import sys

import numpy as np
import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from envs.JSBSim.envs.multiplecombat_env import MultipleCombatEnv
from envs.JSBSim.tasks.obs_extensions import (
    FORMATION_OBS_DIM,
    SITUATION_OBS_DIM,
    extra_obs_dims,
    fill_formation_obs,
    fill_situation_obs,
)


class TestObsExtensions:

    def test_extra_obs_dims(self):
        assert extra_obs_dims(False, False) == 0
        assert extra_obs_dims(True, False) == SITUATION_OBS_DIM
        assert extra_obs_dims(False, True) == FORMATION_OBS_DIM
        assert extra_obs_dims(True, True) == SITUATION_OBS_DIM + FORMATION_OBS_DIM

    def test_formation_obs_from_env(self):
        env = MultipleCombatEnv("3v3/NoWeapon/FormationSelfplay")
        env.seed(0)
        env.reset()
        base_len = 9 + (env.num_agents - 1) * 6
        assert env.observation_space.shape[0] == base_len + FORMATION_OBS_DIM
        actions = np.array([env.action_space.sample() for _ in range(env.num_agents)])
        _, _, _, _, info = env.step(actions)
        env._step_info = info
        obs = env.get_obs()
        role_idx = base_len
        assert obs["A0100"][role_idx] == 1.0
        assert obs["A0200"][role_idx] == 0.5

    def test_fill_helpers_use_step_info(self):
        env = MultipleCombatEnv("3v3/NoWeapon/SensorSelfplay")
        env.seed(0)
        env.reset()
        norm_obs = np.zeros(20)
        env._step_info = {
            "situation": {
                "A0100": {
                    "threat_level": "high",
                    "nearest_enemy_range_m": 10000.0,
                    "attack_window_open": True,
                    "known_hostile_missiles": ["M0001"],
                }
            },
            "formation": {
                "A0100": {"role": "LEADER", "in_formation": True, "deviation_m": 100.0},
            },
        }
        offset = fill_situation_obs(env, "A0100", norm_obs, 10)
        assert offset == 10 + SITUATION_OBS_DIM
        assert norm_obs[11] == 0.75
        assert norm_obs[12] == pytest.approx(0.2)
        assert norm_obs[13] == 1.0

        offset = fill_formation_obs(env, "A0100", norm_obs, offset)
        assert offset == 10 + SITUATION_OBS_DIM + FORMATION_OBS_DIM
        assert norm_obs[15] == 1.0
        assert norm_obs[16] == 1.0
