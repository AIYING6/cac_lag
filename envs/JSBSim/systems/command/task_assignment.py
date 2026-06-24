"""Runtime task assignment state on aircraft (CAC-aligned, minimal)."""

from enum import Enum

from .decision_types import EngagementRule


class AssignedTask(str, Enum):
    FREE = "free"
    PATROL = "patrol"
    ATTACK = "attack"
    FORMATION = "formation"
    RTB = "rtb"
    EVADE = "evade"


def reset_agent_coordination_state(agent, combat=None) -> None:
    agent.assigned_task = AssignedTask.FREE
    agent.assigned_target_id = None
    agent.assigned_target = None
    agent.mission_waypoint = None
    agent.path_goal = None
    agent._command_exec_elapsed = 0.0
    agent._comm_link_down_elapsed = 0.0
    if combat is not None:
        agent.engagement_rule = EngagementRule.from_string(
            getattr(combat, "engagement_rule", "WEAPONS_FREE")
        )
    else:
        agent.engagement_rule = EngagementRule.WEAPONS_FREE
