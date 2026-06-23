import os
import sys

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from envs.JSBSim.termination_conditions.fuel_exhausted import FuelExhausted


class _MockAgent:
    def __init__(self, fuel_norm):
        self._fuel_norm = fuel_norm

    def get_fuel_norm(self):
        return self._fuel_norm


class _MockEnv:
    current_step = 10
    agents = {}


class TestFuelExhausted:

    def test_triggers_below_threshold(self):
        env = _MockEnv()
        env.agents["A0100"] = _MockAgent(0.04)
        term = FuelExhausted(type("Cfg", (), {"fuel_threshold": 0.05})())
        done, success, info = term.get_termination(None, env, "A0100", {})
        assert done is True
        assert success is False
        assert info["termination_reason"] == "fuel_exhausted"

    def test_no_trigger_above_threshold(self):
        env = _MockEnv()
        env.agents["A0100"] = _MockAgent(0.5)
        term = FuelExhausted(type("Cfg", (), {"fuel_threshold": 0.05})())
        done, _, _ = term.get_termination(None, env, "A0100", {})
        assert done is False
