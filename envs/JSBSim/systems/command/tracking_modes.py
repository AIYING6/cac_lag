"""Command tracking modes for mission guidance (indicator: ≥2 closed-loop modes)."""

from enum import Enum
from typing import Optional

import numpy as np

from ...utils.utils import in_range_rad


class TrackingMode(str, Enum):
    PRESET_ROUTE = "preset_route"
    PROPORTIONAL_NAV = "proportional_nav"
    PERIODIC_LOOP = "periodic_loop"

    @classmethod
    def from_string(cls, name: Optional[str]) -> "TrackingMode":
        if name is None:
            return cls.PRESET_ROUTE
        key = str(name).lower().replace("-", "_")
        for member in cls:
            if member.value == key or member.name.lower() == key:
                return member
        return cls.PRESET_ROUTE


def resolve_tracking_mode(agent, combat) -> TrackingMode:
    override = getattr(agent, "command_tracking_mode", None)
    if override is not None:
        return TrackingMode.from_string(override)
    return TrackingMode.from_string(getattr(combat, "command_tracking_mode", "preset_route"))


def compute_tracking_guidance(
    agent,
    waypoint: np.ndarray,
    combat,
    *,
    pn_gain: float = 3.0,
) -> Optional[np.ndarray]:
    """Return 4-dim guidance action for the active tracking mode."""
    pos = np.asarray(agent.get_position(), dtype=float)
    target = np.asarray(waypoint, dtype=float)
    delta = target - pos
    horizontal = float(np.linalg.norm(delta[:2]))
    if horizontal < 1e-3 and abs(delta[2]) < 5.0:
        return None

    mode = resolve_tracking_mode(agent, combat)
    _roll, _pitch, yaw = agent.get_rpy()
    heading_gain = float(getattr(combat, "mission_guidance_heading_gain", 1.2))
    altitude_gain = float(getattr(combat, "mission_guidance_altitude_gain", 0.8))
    altitude_scale = float(getattr(combat, "mission_guidance_altitude_scale", 1000.0))
    throttle = float(getattr(combat, "mission_guidance_throttle", 0.7))

    if mode == TrackingMode.PROPORTIONAL_NAV:
        velocity = np.asarray(agent.get_velocity(), dtype=float)
        speed = float(np.linalg.norm(velocity[:2]))
        if speed > 1e-3:
            los_rate = np.cross(
                np.append(velocity[:2] / speed, 0.0),
                np.append(delta[:2] / max(horizontal, 1e-3), 0.0),
            )[2]
            heading_cmd = np.clip(pn_gain * los_rate, -1.0, 1.0)
        else:
            desired_heading = np.arctan2(delta[1], delta[0])
            heading_cmd = np.clip(heading_gain * in_range_rad(desired_heading - yaw) / np.pi, -1.0, 1.0)
    elif mode == TrackingMode.PERIODIC_LOOP:
        loop_index = int(getattr(agent, "_tracking_loop_index", 0))
        phase = (loop_index % 4) * (np.pi / 2.0)
        radius = max(horizontal * 0.15, 500.0)
        offset = np.array([radius * np.cos(phase), radius * np.sin(phase), 0.0], dtype=float)
        loop_target = target + offset
        loop_delta = loop_target - pos
        desired_heading = np.arctan2(loop_delta[1], loop_delta[0])
        heading_cmd = np.clip(heading_gain * in_range_rad(desired_heading - yaw) / np.pi, -1.0, 1.0)
        agent._tracking_loop_index = loop_index + 1
    else:
        desired_heading = np.arctan2(delta[1], delta[0])
        heading_cmd = np.clip(heading_gain * in_range_rad(desired_heading - yaw) / np.pi, -1.0, 1.0)

    alt_cmd = np.clip(altitude_gain * (delta[2] / altitude_scale), -1.0, 1.0)
    return np.array([heading_cmd, alt_cmd, heading_cmd, throttle], dtype=np.float32)
