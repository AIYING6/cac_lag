"""SearchMissionTask — obs/action shell; no combat victory."""

from __future__ import annotations

from typing import Optional

from ..reward_functions import AltitudeReward
from ..tasks.multiplecombat_task import MultipleCombatTask
from ..systems.command.tracking_modes import agent_is_rotary_wing
from ..termination_conditions import ExtremeState, LowAltitude, Overload, Timeout
from .blue_actuator import SearchManeuverAgent
from .baseline_red_backend import BaselineRedBackend
from .blue_patrol import (
    assign_blue_patrol_waypoints,
    advance_blue_patrol_waypoint,
    blue_fixed_wing_action,
    ensure_blue_rtb_altitude,
)
from .red_actuator import GuidanceRedBackend
from .termination import SearchAgentLoss, SearchMissionComplete

SEARCH_TASK_NAMES = frozenset({"cluster_search", "search"})


class SearchMissionTask(MultipleCombatTask):
    IS_SEARCH_TASK = True

    def __init__(self, config):
        super(MultipleCombatTask, self).__init__(config)
        self.reward_functions = [AltitudeReward(self.config)]
        self.termination_conditions = self._build_search_termination_conditions()
        self._blue_guidance = GuidanceRedBackend()
        self._blue_baseline: Optional[BaselineRedBackend] = None

    def normalize_action(self, env, agent_id, action):
        if agent_id in getattr(env, "enm_ids", []):
            agent = env.agents[agent_id]
            phase = str(getattr(env, "_cluster_phase", "")).lower()
            # Blue (enemy) keeps maneuvering during red RTB; freeze only after mission complete.
            if phase == "complete":
                from .red_actuator import _level_hold_action

                hold = _level_hold_action(agent)
                if hold is not None:
                    return hold
            if not agent_is_rotary_wing(agent):
                if phase == "rtb":
                    ensure_blue_rtb_altitude(env, agent)
                    if getattr(agent, "mission_waypoint", None) is None:
                        advance_blue_patrol_waypoint(env, agent)
                guided = blue_fixed_wing_action(
                    env,
                    agent,
                    allow_maneuver=(phase != "rtb"),
                )
                if guided is not None:
                    return guided
            if not agent_is_rotary_wing(agent):
                advance_blue_patrol_waypoint(env, agent)
                agent_impl = self._enemy_agents.get(agent_id)
                if agent_impl is not None:
                    agent_impl._env = env
                    return agent_impl.get_action(agent)
                guided = self._blue_guidance.compute(env, agent)
                if guided is not None:
                    return guided
        return super().normalize_action(env, agent_id, action)

    def _build_search_termination_conditions(self):
        """CAC-style toggles — search patrol disables low-alt / overload crash by default."""
        conditions = [
            SearchMissionComplete(self.config),
            SearchAgentLoss(self.config),
        ]
        if bool(getattr(self.config, "use_extreme_state_termination", False)):
            conditions.append(ExtremeState(self.config))
        if bool(getattr(self.config, "use_overload_termination", False)):
            conditions.append(Overload(self.config))
        if bool(getattr(self.config, "use_low_altitude_termination", False)):
            conditions.append(LowAltitude(self.config))
        conditions.append(Timeout(self.config))
        return conditions

    def get_reward(self, env, agent_id, info=None):
        if not env.agents[agent_id].is_alive:
            return 0.0, info or {}
        return 0.0, info or {}

    def reset(self, env):
        result = super().reset(env)
        assign_blue_patrol_waypoints(env)
        self._blue_baseline = BaselineRedBackend(env)
        for enm_id in getattr(env, "enm_ids", []) or []:
            agent_impl = self._enemy_agents.get(enm_id)
            if agent_impl is not None:
                agent_impl.reset()
                agent_impl._env = env
        return result

    def _create_enemy_agent(self, baseline_type: str, env=None, agent_id=None):
        if baseline_type == "maneuver":
            rotary = False
            if env is not None and agent_id and agent_id in env.agents:
                rotary = agent_is_rotary_wing(env.agents[agent_id])
            return SearchManeuverAgent(rotary=rotary)
        return super()._create_enemy_agent(baseline_type, env=env, agent_id=agent_id)
