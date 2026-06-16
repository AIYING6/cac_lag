"""Environment-level command decision coordinator."""

from typing import Dict

from ...system_configs.scenario_loader import SystemConfigBundle
from ..formation.formation_role import FormationRole
from .decision_system import CommandDecisionSystem


class CommandCoordinator:
    """Run rule-based command decisions for formation leaders each step."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._systems: Dict[str, CommandDecisionSystem] = {}

    @property
    def enabled(self) -> bool:
        return bool(getattr(self.system_configs.get_combat(), "enable_command_decision", False))

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "CommandCoordinator":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._systems.clear()
        if not self.enabled:
            return
        for uid, agent in env.agents.items():
            role = getattr(agent, "formation_role", FormationRole.FREE)
            if role.is_leader:
                system = CommandDecisionSystem(self.system_configs)
                system.reset()
                self._systems[uid] = system
                agent._command_decision_system = system

    def update(self, env, ctx, event_bus) -> None:
        if not self.enabled:
            return

        current_time = float(ctx.step_index) * float(env.time_interval)
        leader_snapshot: Dict[str, dict] = {}
        agent_snapshot: Dict[str, dict] = {}

        for leader_uid, system in self._systems.items():
            leader = env.agents.get(leader_uid)
            if leader is None or not leader.is_alive:
                continue
            result = system.decide(leader, env, ctx)
            leader_snapshot[leader_uid] = result.to_dict()
            leader_snapshot[leader_uid]["engagement_rule"] = system._engagement_rule.name

        for uid in env.agents.keys():
            pending = []
            for system in self._systems.values():
                pending.extend(system.get_pending_for(uid, current_time))
            agent_snapshot[uid] = {
                "pending_commands": [command.to_dict() for command in pending],
                "is_leader": uid in self._systems,
            }

        ctx.info["command_decision"] = leader_snapshot
        ctx.info["commands"] = agent_snapshot
