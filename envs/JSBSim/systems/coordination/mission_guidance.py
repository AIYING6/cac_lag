"""Waypoint guidance for action blending (adapted from CAC mission guidance)."""

from typing import Optional

import numpy as np

from ...utils.utils import in_range_rad


class MissionGuidance:
    """Convert a NEU waypoint into a 4-dim normalized control suggestion."""

    def __init__(self, combat):
        self._heading_gain = float(getattr(combat, "mission_guidance_heading_gain", 1.2))
        self._altitude_gain = float(getattr(combat, "mission_guidance_altitude_gain", 0.8))
        self._altitude_scale = float(getattr(combat, "mission_guidance_altitude_scale", 1000.0))
        self._default_throttle = float(getattr(combat, "mission_guidance_throttle", 0.7))

    def compute_guidance_action(self, agent) -> Optional[np.ndarray]:
        waypoint = getattr(agent, "mission_waypoint", None)
        if waypoint is None:
            return None

        pos = agent.get_position()
        if pos is None:
            return None

        delta = np.asarray(waypoint, dtype=float) - np.asarray(pos, dtype=float)
        horizontal = float(np.linalg.norm(delta[:2]))
        if horizontal < 1e-3 and abs(delta[2]) < 5.0:
            return None

        _roll, _pitch, yaw = agent.get_rpy()
        desired_heading = np.arctan2(delta[1], delta[0])
        heading_error = in_range_rad(desired_heading - yaw)
        heading_cmd = np.clip(self._heading_gain * heading_error / np.pi, -1.0, 1.0)
        alt_cmd = np.clip(self._altitude_gain * (delta[2] / self._altitude_scale), -1.0, 1.0)
        return np.array([heading_cmd, alt_cmd, heading_cmd, self._default_throttle], dtype=np.float32)
