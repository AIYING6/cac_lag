"""Runtime task assignment state on aircraft (CAC-aligned, minimal)."""

from enum import Enum
from typing import Optional

import numpy as np


class AssignedTask(str, Enum):
    FREE = "free"
    PATROL = "patrol"
    ATTACK = "attack"
    FORMATION = "formation"
    RTB = "rtb"
    EVADE = "evade"


def reset_agent_coordination_state(agent) -> None:
    agent.assigned_task = AssignedTask.FREE
    agent.assigned_target_id = None
    agent.assigned_target = None
    agent.mission_waypoint = None
    agent._command_exec_elapsed = 0.0
