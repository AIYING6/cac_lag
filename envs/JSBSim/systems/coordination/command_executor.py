"""Apply command-decision outputs to agent tasks and optional auto-launch (CAC-style)."""

from typing import Any, Dict, List, Optional

import numpy as np

from ...system_configs.scenario_loader import SystemConfigBundle
from ..command_decision.decision_types import CommandType
from ..formation.formation_role import FormationRole
from .task_assignment import AssignedTask, reset_agent_coordination_state


class CommandExecutor:
    """Map pending commands to waypoints/targets and execute attack orders."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._next_missile_index = 0

    @property
    def auto_execution_enabled(self) -> bool:
        combat = self.system_configs.get_combat()
        return bool(getattr(combat, "enable_auto_command_execution", False))

    @property
    def enabled(self) -> bool:
        combat = self.system_configs.get_combat()
        return self.auto_execution_enabled or bool(getattr(combat, "enable_action_blender", False))

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "CommandExecutor":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._next_missile_index = 0
        for agent in env.agents.values():
            reset_agent_coordination_state(agent)

    def update(self, env, ctx) -> None:
        if not self.enabled:
            return

        commands_info = ctx.info.get("commands", {})
        for uid, agent in env.agents.items():
            if not agent.is_alive:
                reset_agent_coordination_state(agent)
                continue
            pending = commands_info.get(uid, {}).get("pending_commands", [])
            if pending:
                self._apply_pending_commands(agent, pending, env, ctx)

        if self.auto_execution_enabled:
            self._execute_assigned_tasks(env, ctx)

        combat = self.system_configs.get_combat()
        if getattr(combat, "enable_action_blender", False) and getattr(combat, "enable_formation_system", False):
            self._refresh_formation_waypoints(env)

        ctx.info["task_assignment"] = self._build_assignment_snapshot(env)

    def _refresh_formation_waypoints(self, env) -> None:
        for agent in env.agents.values():
            if not agent.is_alive:
                continue
            role = getattr(agent, "formation_role", FormationRole.FREE)
            if role != FormationRole.WINGMAN or getattr(agent, "formation", None) is None:
                continue
            if agent.assigned_task in (AssignedTask.FREE, AssignedTask.PATROL, AssignedTask.FORMATION):
                agent.assigned_task = AssignedTask.FORMATION
                waypoint = self._formation_waypoint(agent)
                if waypoint is not None:
                    agent.mission_waypoint = waypoint

    def _apply_pending_commands(
        self,
        agent,
        pending: List[Dict[str, Any]],
        env,
        ctx,
    ) -> None:
        for command in pending:
            cmd_type = str(command.get("cmd_type", "")).upper()
            if cmd_type == CommandType.ATTACK.name:
                target_id = command.get("target_id") or command.get("payload", {}).get("target_id")
                target = self._resolve_target(env, target_id)
                agent.assigned_task = AssignedTask.ATTACK
                agent.assigned_target_id = target_id
                agent.assigned_target = target
                if target is not None:
                    agent.mission_waypoint = target.get_position().copy()
            elif cmd_type == CommandType.FORMATION.name:
                agent.assigned_task = AssignedTask.FORMATION
                waypoint = self._formation_waypoint(agent)
                if waypoint is not None:
                    agent.mission_waypoint = waypoint
            elif cmd_type == CommandType.RTB.name:
                agent.assigned_task = AssignedTask.RTB
                agent.mission_waypoint = self._rtb_waypoint(agent)
            elif cmd_type == CommandType.BREAK.name:
                agent.assigned_task = AssignedTask.EVADE
                agent.mission_waypoint = self._evade_waypoint(agent, env, ctx)
            elif cmd_type in (CommandType.PATROL.name, CommandType.DEFEND.name):
                agent.assigned_task = AssignedTask.PATROL
                agent.assigned_target_id = None
                agent.assigned_target = None

    def _execute_assigned_tasks(self, env, ctx) -> None:
        combat = self.system_configs.get_combat()
        interval = float(getattr(combat, "command_execution_interval", 1.0))
        dt = float(env.time_interval)

        for agent in env.agents.values():
            if not agent.is_alive:
                continue
            role = getattr(agent, "formation_role", FormationRole.FREE)
            if role.is_leader and not bool(getattr(combat, "command_execute_for_leader", False)):
                if agent.assigned_task == AssignedTask.ATTACK:
                    continue

            agent._command_exec_elapsed = float(getattr(agent, "_command_exec_elapsed", 0.0)) + dt
            if agent._command_exec_elapsed < interval:
                continue
            agent._command_exec_elapsed = 0.0

            if agent.assigned_task == AssignedTask.ATTACK:
                target = agent.assigned_target
                if target is None and agent.assigned_target_id:
                    target = self._resolve_target(env, agent.assigned_target_id)
                    agent.assigned_target = target
                if target is None or not target.is_alive:
                    agent.assigned_task = AssignedTask.PATROL
                    agent.assigned_target = None
                    agent.assigned_target_id = None
                    continue
                agent.mission_waypoint = target.get_position().copy()
                self._try_auto_launch(env, agent, target, ctx.step_index)
            elif agent.assigned_task == AssignedTask.FORMATION:
                waypoint = self._formation_waypoint(agent)
                if waypoint is not None:
                    agent.mission_waypoint = waypoint
            elif agent.assigned_task == AssignedTask.RTB:
                agent.mission_waypoint = self._rtb_waypoint(agent)
            elif agent.assigned_task == AssignedTask.EVADE:
                agent.mission_waypoint = self._evade_waypoint(agent, env, ctx)

    def _try_auto_launch(self, env, agent, target, step_index: int) -> None:
        if getattr(agent, "num_missiles", 0) <= 0:
            return
        uid = f"M{step_index:04d}{self._next_missile_index:03d}"
        self._next_missile_index += 1
        result = env.try_launch_missile(agent, target, uid)
        launches = getattr(agent, "_auto_launch_log", [])
        launches.append(
            {
                "step": step_index,
                "target_id": target.uid,
                "success": result.success,
                "error_code": result.error_code,
            }
        )
        agent._auto_launch_log = launches[-5:]

    @staticmethod
    def _resolve_target(env, target_id: Optional[str]):
        if not target_id:
            return None
        if target_id in env.agents:
            return env.agents[target_id]
        if target_id in env._tempsims:
            return env._tempsims[target_id]
        return None

    @staticmethod
    def _formation_waypoint(agent) -> Optional[np.ndarray]:
        formation = getattr(agent, "formation", None)
        role = getattr(agent, "formation_role", FormationRole.FREE)
        if formation is None:
            return None
        if role == FormationRole.WINGMAN and hasattr(formation, "get_wingman_desired_world_position"):
            return formation.get_wingman_desired_world_position(agent)
        leader = getattr(formation, "leader", None)
        if leader is not None and leader.is_alive:
            return leader.get_position().copy()
        return None

    @staticmethod
    def _rtb_waypoint(agent) -> np.ndarray:
        pos = agent.get_position()
        return np.array([0.0, 0.0, pos[2]], dtype=float)

    @staticmethod
    def _evade_waypoint(agent, env, ctx) -> np.ndarray:
        pos = agent.get_position()
        situation = ctx.info.get("situation", {}).get(agent.uid, {})
        missile_ids = situation.get("known_hostile_missiles", []) or []
        if missile_ids:
            threat_pos = None
            for missile_id in missile_ids:
                if missile_id in env._tempsims:
                    threat_pos = env._tempsims[missile_id].get_position()
                    break
            if threat_pos is not None:
                away = pos - threat_pos
                norm = float(np.linalg.norm(away[:2]))
                if norm > 1e-3:
                    away[:2] = away[:2] / norm * 5000.0
                    away[2] = 0.0
                    return pos + away
        velocity = agent.get_velocity()
        speed = float(np.linalg.norm(velocity[:2]))
        if speed > 1e-3:
            direction = velocity[:2] / speed
            return pos + np.array([direction[0] * 5000.0, direction[1] * 5000.0, 0.0], dtype=float)
        return pos + np.array([5000.0, 0.0, 0.0], dtype=float)

    @staticmethod
    def _build_assignment_snapshot(env) -> Dict[str, dict]:
        snapshot = {}
        for uid, agent in env.agents.items():
            task = getattr(agent, "assigned_task", AssignedTask.FREE)
            snapshot[uid] = {
                "assigned_task": task.value if isinstance(task, AssignedTask) else str(task),
                "assigned_target_id": getattr(agent, "assigned_target_id", None),
                "has_waypoint": getattr(agent, "mission_waypoint", None) is not None,
            }
        return snapshot
