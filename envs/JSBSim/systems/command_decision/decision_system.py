"""Rule-based command decision (adapted from CAC CommandDecisionSystem, reduced scope)."""

from typing import Dict, List, Optional

import numpy as np

from ...system_configs.scenario_loader import SystemConfigBundle
from ..formation.formation_role import FormationRole
from .decision_types import (
    Command,
    CommandType,
    DecisionContext,
    DecisionLevel,
    DecisionResult,
    EngagementRule,
)

THREAT_LEVEL_MAP = {
    "none": 0,
    "low": 1,
    "medium": 2,
    "high": 3,
    "critical": 4,
}


class CommandDecisionSystem:
    """Generate tactical commands for formation leaders from situation + formation info."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        combat = system_configs.get_combat()
        self._decision_interval = float(getattr(combat, "command_decision_interval", 1.0))
        self._min_threat_for_engage = float(getattr(combat, "command_min_threat_engage", 0.3))
        self._critical_threat_level = int(getattr(combat, "command_critical_threat", 4))
        self._low_health_threshold = float(getattr(combat, "command_low_health_threshold", 0.3))
        self._engagement_rule = EngagementRule.from_string(
            getattr(combat, "engagement_rule", "WEAPONS_FREE")
        )
        self._last_decision_time = 0.0
        self._pending_commands: List[Command] = []
        self._assigned_targets: Dict[str, str] = {}

    def reset(self) -> None:
        self._last_decision_time = 0.0
        self._pending_commands.clear()
        self._assigned_targets.clear()

    def decide(self, leader, env, ctx) -> DecisionResult:
        result = DecisionResult()
        if leader is None or not leader.is_alive:
            return result

        role = getattr(leader, "formation_role", FormationRole.FREE)
        if not role.is_leader:
            return result

        current_time = float(ctx.step_index) * float(env.time_interval)
        if current_time - self._last_decision_time < self._decision_interval:
            result.commands = [cmd for cmd in self._pending_commands if not cmd.is_expired_at(current_time)]
            result.recommended_action = getattr(self, "_last_recommended_action", "patrol")
            return result

        context = self._build_context(leader, env, ctx)
        result.context = context
        strategic_action = self._strategic_decision(context)
        tactical_commands = self._tactical_decision(leader, context, strategic_action, current_time)
        result.commands = tactical_commands
        result.recommended_action = strategic_action
        result.confidence = self._calculate_confidence(context)
        result.reasoning = self._generate_reasoning(context, strategic_action)

        self._pending_commands = [cmd for cmd in tactical_commands if not cmd.is_expired_at(current_time)]
        self._last_decision_time = current_time
        self._last_recommended_action = strategic_action
        return result

    def get_pending_for(self, receiver_id: str, current_time: float) -> List[Command]:
        commands = []
        for command in self._pending_commands:
            if command.is_expired_at(current_time):
                continue
            if command.receiver_id is None or command.receiver_id == receiver_id:
                commands.append(command)
        return commands

    def _build_context(self, leader, env, ctx) -> DecisionContext:
        context = DecisionContext()
        situation = ctx.info.get("situation", {}).get(leader.uid, {})
        formation = ctx.info.get("formation", {}).get(leader.uid, {})

        threat_name = str(situation.get("threat_level", "none"))
        context.threat_level = THREAT_LEVEL_MAP.get(threat_name, 0)
        known_enemies = list(situation.get("known_enemy_aircraft", []) or [])
        context.threat_count = len(known_enemies)
        context.top_threat_id = situation.get("nearest_enemy_uid")
        context.has_missile_warning = len(situation.get("known_hostile_missiles", []) or []) > 0
        context.attack_window_open = bool(situation.get("attack_window_open", False))
        context.min_enemy_distance = situation.get("nearest_enemy_range_m")

        context.formation_id = formation.get("formation_id")
        formation_detail = ctx.info.get("formations", {}).get(context.formation_id or "", {})
        wingmen = formation_detail.get("wingmen", []) if formation_detail else []
        context.wingmen_count = len(wingmen)
        context.wingmen_alive = sum(1 for item in wingmen if item.get("alive", False))

        context.missiles_remaining = int(getattr(leader, "num_left_missiles", 0))
        max_bloods = float(getattr(leader, "bloods", 100) or 100)
        context.health_norm = float(getattr(leader, "bloods", 100)) / max(max_bloods, 1.0)

        enemies = [enemy for enemy in leader.enemies if enemy.is_alive]
        context.enemy_count = len(enemies)
        if enemies:
            distances = [float(np.linalg.norm(enemy.get_position() - leader.get_position())) for enemy in enemies]
            context.min_enemy_distance = min(distances)
        return context

    def _strategic_decision(self, context: DecisionContext) -> str:
        if context.has_missile_warning:
            return "evade"
        if context.health_norm < self._low_health_threshold:
            return "rtb"
        if self._engagement_rule == EngagementRule.WEAPONS_HOLD:
            return "patrol"
        if context.threat_level >= self._critical_threat_level:
            return "engage" if context.missiles_remaining > 0 else "defend"
        if context.threat_level >= 2 and context.attack_window_open:
            return "engage"
        if context.threat_count > 0:
            return "monitor"
        return "patrol"

    def _tactical_decision(
        self,
        leader,
        context: DecisionContext,
        strategic_action: str,
        current_time: float,
    ) -> List[Command]:
        commands: List[Command] = []
        formation = getattr(leader, "formation", None)
        wingmen = []
        if formation is not None:
            wingmen = [wingman for wingman in formation.wingmen if wingman.is_alive]

        if strategic_action in ("engage", "attack") and wingmen and context.top_threat_id:
            if self._engagement_rule != EngagementRule.WEAPONS_HOLD:
                for wingman in wingmen:
                    commands.append(
                        Command(
                            cmd_type=CommandType.ATTACK,
                            payload={"target_id": context.top_threat_id, "method": "primary"},
                            level=DecisionLevel.TACTICAL,
                            target_id=context.top_threat_id,
                            receiver_id=wingman.uid,
                            priority=context.threat_level,
                            timestamp=current_time,
                        )
                    )
                    self._assigned_targets[wingman.uid] = context.top_threat_id
                commands.append(
                    Command(
                        cmd_type=CommandType.WEAPONS_FREE,
                        payload={"scope": "team"},
                        level=DecisionLevel.EXECUTION,
                        receiver_id=None,
                        priority=context.threat_level,
                        timestamp=current_time,
                    )
                )
        elif strategic_action == "evade":
            commands.append(
                Command(
                    cmd_type=CommandType.BREAK,
                    payload={"direction": "free"},
                    level=DecisionLevel.TACTICAL,
                    priority=10,
                    timestamp=current_time,
                )
            )
        elif strategic_action == "patrol":
            commands.append(
                Command(
                    cmd_type=CommandType.FORMATION,
                    payload={"mode": "hold"},
                    level=DecisionLevel.TACTICAL,
                    receiver_id=None,
                    priority=1,
                    timestamp=current_time,
                )
            )
        elif strategic_action == "rtb":
            commands.append(
                Command(
                    cmd_type=CommandType.RTB,
                    payload={"reason": "low_health"},
                    level=DecisionLevel.STRATEGIC,
                    priority=8,
                    timestamp=current_time,
                )
            )
        return commands

    def _calculate_confidence(self, context: DecisionContext) -> float:
        score = 0.35
        if context.threat_count > 0:
            score += 0.2
        if context.formation_id:
            score += 0.15
        if context.wingmen_alive > 0:
            score += 0.15
        if context.attack_window_open:
            score += 0.15
        return min(score, 1.0)

    def _generate_reasoning(self, context: DecisionContext, strategic_action: str) -> str:
        return (
            f"action={strategic_action}; threat={context.threat_level}; "
            f"enemies={context.threat_count}; missiles={context.missiles_remaining}"
        )
