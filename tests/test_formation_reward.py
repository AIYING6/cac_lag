import os
import sys

import numpy as np
import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from envs.JSBSim.reward_functions.formation_reward import FormationKeepingReward
from envs.JSBSim.systems.formation import FormationRole
from envs.JSBSim.systems.formation import FormationManager
from envs.JSBSim.system_configs import CombatConfig, load_system_configs


class _MockAircraft:
    def __init__(self, uid, position=None, formation_role=FormationRole.FREE):
        self.uid = uid
        self._position = np.asarray(position if position is not None else [0.0, 0.0, 0.0], dtype=float)
        self.is_alive = True
        self.formation_role = formation_role
        self.formation_id = "red_a"
        self.formation_leader = None
        self.formation = None

    def get_position(self):
        return self._position

    def get_rpy(self):
        return np.zeros(3)

    def get_velocity(self):
        return np.array([200.0, 0.0, 0.0], dtype=float)


class _MockEnv:
    def __init__(self, agents):
        self.agents = agents
        self.config = type("Cfg", (), {"formations": {
            "red_a": {"leader": "A0100", "wingmen": ["A0200"], "formation_type": "line_astern", "spacing": 900.0}
        }})()
        self.time_interval = 0.2
        self.system_configs = None


class TestFormationKeepingReward:

    def test_wingman_in_slot_gets_bonus(self):
        leader = _MockAircraft("A0100", position=[0, 0, 0], formation_role=FormationRole.LEADER)
        wingman = _MockAircraft("A0200", position=[-900, 0, 0], formation_role=FormationRole.WINGMAN)
        env = _MockEnv({"A0100": leader, "A0200": wingman})
        combat = CombatConfig(enable_formation_system=True, formation_spacing_tolerance_m=400.0)
        bundle = load_system_configs(type("Cfg", (), {"aircraft_configs": {}})(), overrides={"combat": combat.to_dict()})
        manager = FormationManager(bundle)
        manager.reset(env)

        cfg = type("Cfg", (), {
            "FormationKeepingReward_scale": 1.0,
            "formation_max_deviation_m": 2000.0,
            "formation_keeping_bonus": 0.05,
            "formation_deviation_penalty": -0.001,
        })()
        env.system_configs = bundle
        reward_fn = FormationKeepingReward(cfg)
        reward = reward_fn.get_reward(None, env, "A0200")
        assert reward > 0.0

    def test_aligned_heading_adds_reward(self):
        leader = _MockAircraft("A0100", position=[0, 0, 0], formation_role=FormationRole.LEADER)
        wingman = _MockAircraft("A0200", position=[-900, 0, 0], formation_role=FormationRole.WINGMAN)
        env = _MockEnv({"A0100": leader, "A0200": wingman})
        combat = CombatConfig(enable_formation_system=True, formation_spacing_tolerance_m=400.0)
        bundle = load_system_configs(type("Cfg", (), {"aircraft_configs": {}})(), overrides={"combat": combat.to_dict()})
        FormationManager(bundle).reset(env)

        cfg = type("Cfg", (), {
            "FormationKeepingReward_scale": 1.0,
            "formation_max_deviation_m": 2000.0,
            "formation_keeping_bonus": 0.05,
            "formation_deviation_penalty": -0.001,
        })()
        env.system_configs = bundle
        reward_fn = FormationKeepingReward(cfg)
        aligned = reward_fn.get_reward(None, env, "A0200")

        wingman.get_velocity = lambda: np.array([-200.0, 0.0, 0.0])
        misaligned = reward_fn.get_reward(None, env, "A0200")
        assert aligned > misaligned

    def test_leader_gets_zero(self):
        leader = _MockAircraft("A0100", position=[0, 0, 0], formation_role=FormationRole.LEADER)
        env = _MockEnv({"A0100": leader})
        cfg = type("Cfg", (), {"FormationKeepingReward_scale": 1.0})()
        reward_fn = FormationKeepingReward(cfg)
        assert reward_fn.get_reward(None, env, "A0100") == 0.0
