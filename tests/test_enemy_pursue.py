import numpy as np
import pytest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from envs.JSBSim.tasks.multiplecombat_task import MultipleCombatTask
from envs.JSBSim.tasks.singlecombat_task import (
    _nearest_alive_enemy,
    _pursue_delta_value,
)


class _MockSim:
    def __init__(self, uid, pos, vel=(200.0, 0.0, 0.0), u_mps=200.0, is_alive=True):
        self.uid = uid
        self._pos = np.asarray(pos, dtype=float)
        self._vel = np.asarray(vel, dtype=float)
        self._u_mps = u_mps
        self.is_alive = is_alive
        self.enemies = []

    def get_position(self):
        return self._pos.copy()

    def get_velocity(self):
        return self._vel.copy()

    def get_property_value(self, prop):
        return self._u_mps


def test_nearest_alive_enemy_skips_dead_and_picks_closest():
    ego = _MockSim("B0100", (0.0, 0.0, 5000.0))
    far = _MockSim("A0100", (10000.0, 0.0, 5000.0))
    near = _MockSim("A0200", (1000.0, 0.0, 5000.0))
    dead_near = _MockSim("A0300", (500.0, 0.0, 5000.0), is_alive=False)
    ego.enemies = [far, near, dead_near]

    target = _nearest_alive_enemy(ego)
    assert target.uid == "A0200"


def test_nearest_pursue_picks_closest_red_delta():
    ego = _MockSim("B0100", (0.0, 0.0, 5000.0))
    first = _MockSim("A0100", (10000.0, 0.0, 5000.0))
    nearest = _MockSim("A0200", (1000.0, 0.0, 5200.0), u_mps=220.0)
    ego.enemies = [first, nearest]

    nearest_target = _nearest_alive_enemy(ego)
    nearest_delta = _pursue_delta_value(ego, nearest_target)
    first_delta = _pursue_delta_value(ego, first)

    assert nearest_target.uid == "A0200"
    assert not np.allclose(nearest_delta, first_delta)
    assert nearest_delta[0] == pytest.approx(200.0)
    assert nearest_delta[2] == pytest.approx(20.0)


def test_pursue_delta_value_geometry():
    ego = _MockSim("B0100", (0.0, 0.0, 5000.0), vel=(200.0, 0.0, 0.0), u_mps=200.0)
    target = _MockSim("A0100", (1000.0, 0.0, 5100.0), u_mps=210.0)
    delta = _pursue_delta_value(ego, target)
    assert delta[0] == pytest.approx(100.0)
    assert delta[2] == pytest.approx(10.0)


class TestMultipleCombatEnemyBehavior:
    def test_enemy_behavior_enabled_from_yaml_key(self):
        task = MultipleCombatTask(SimpleNamespace(enemy_behavior="pursue"))
        assert task.enemy_behavior_enabled() is True
        task_off = MultipleCombatTask(SimpleNamespace(enemy_behavior="none"))
        assert task_off.enemy_behavior_enabled() is False

    def test_enemy_behavior_falls_back_to_use_baseline(self):
        task = MultipleCombatTask.__new__(MultipleCombatTask)
        task.config = SimpleNamespace(use_baseline=True, baseline_type="pursue")
        task.use_baseline = True
        assert task.enemy_behavior_enabled() is True

    @patch("envs.JSBSim.tasks.singlecombat_task.NearestPursueAgent")
    def test_reset_builds_per_enemy_agents(self, mock_agent_cls):
        mock_agent = MagicMock()
        mock_agent.get_action.return_value = np.array([0.1, 0.2, 0.3, 0.5])
        mock_agent_cls.return_value = mock_agent

        config = SimpleNamespace(enemy_behavior="pursue")
        task = MultipleCombatTask(config)
        env = SimpleNamespace(
            enm_ids=["B0100", "B0200"],
            agents={
                "B0100": MagicMock(),
                "B0200": MagicMock(),
            },
        )

        task.reset(env)

        assert mock_agent_cls.call_count == 2
        assert set(task._enemy_agents.keys()) == {"B0100", "B0200"}

    @patch("envs.JSBSim.tasks.singlecombat_task.NearestPursueAgent")
    def test_normalize_action_routes_enemy_through_baseline(self, mock_agent_cls):
        mock_agent = MagicMock()
        expected = np.array([0.0, 0.1, -0.1, 0.6])
        mock_agent.get_action.return_value = expected
        mock_agent_cls.return_value = mock_agent

        config = SimpleNamespace(enemy_behavior="pursue")
        task = MultipleCombatTask(config)
        task.action_space = MagicMock(nvec=[41, 41, 41, 30])
        env = SimpleNamespace(
            enm_ids=["B0100"],
            agents={"B0100": MagicMock()},
        )
        task._enemy_agents = {"B0100": mock_agent}

        action = task.normalize_action(env, "B0100", np.array([10, 10, 10, 10]))
        assert np.allclose(action, expected)
        mock_agent.get_action.assert_called_once()
