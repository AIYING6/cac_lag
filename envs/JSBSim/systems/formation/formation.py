"""Minimal formation structure (adapted from CAC formation.py, slot logic only)."""

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple, TYPE_CHECKING

import numpy as np

from .formation_role import FormationRole, FormationType

if TYPE_CHECKING:
    from ...core.simulatior import AircraftSimulator


@dataclass
class Formation:
    formation_id: str
    leader: Optional["AircraftSimulator"] = None
    wingmen: List["AircraftSimulator"] = field(default_factory=list)
    formation_type: FormationType = FormationType.FINGER_FOUR
    spacing: float = 500.0
    is_active: bool = True

    def __post_init__(self):
        if isinstance(self.formation_type, str):
            self.formation_type = FormationType.from_string(self.formation_type)

    @property
    def members(self) -> List["AircraftSimulator"]:
        if self.leader is None:
            return list(self.wingmen)
        return [self.leader] + list(self.wingmen)

    @property
    def alive_members(self) -> List["AircraftSimulator"]:
        return [member for member in self.members if member.is_alive]

    @property
    def alive_count(self) -> int:
        return len(self.alive_members)

    def get_desired_position(self, wingman_index: int) -> np.ndarray:
        """Relative body-frame offset [forward, right, up] in meters (CAC convention)."""
        spacing = self.spacing
        if self.formation_type == FormationType.LINE_ABREAST:
            side_index = wingman_index // 2 + 1
            offset = side_index * spacing
            if wingman_index % 2 == 0:
                return np.array([0.0, -offset, 0.0])
            return np.array([0.0, offset, 0.0])
        if self.formation_type == FormationType.LINE_ASTERN:
            return np.array([-(wingman_index + 1) * spacing, 0.0, 0.0])
        if self.formation_type == FormationType.ECHELON_LEFT:
            step = wingman_index + 1
            return np.array([-step * spacing * 0.7, -step * spacing * 0.7, 0.0])
        if self.formation_type == FormationType.ECHELON_RIGHT:
            step = wingman_index + 1
            return np.array([-step * spacing * 0.7, step * spacing * 0.7, 0.0])
        if self.formation_type == FormationType.FINGER_FOUR:
            base_positions = [
                np.array([-spacing * 0.5, -spacing, 0.0]),
                np.array([-spacing * 0.5, spacing, 0.0]),
                np.array([-spacing, -spacing * 1.5, 0.0]),
            ]
            if wingman_index < len(base_positions):
                return base_positions[wingman_index]
            layer = (wingman_index - 3) // 4
            pos_in_layer = (wingman_index - 3) % 4
            layer_offset = (layer + 1) * spacing * 1.5
            if pos_in_layer == 0:
                return np.array([-spacing - layer_offset, 0.0, 0.0])
            if pos_in_layer == 1:
                return np.array([-spacing * 1.5 - layer_offset, -spacing, 0.0])
            if pos_in_layer == 2:
                return np.array([-spacing * 1.5 - layer_offset, spacing, 0.0])
            return np.array([-spacing * 2 - layer_offset, -spacing * 1.5, 0.0])
        if self.formation_type == FormationType.WEDGE:
            if wingman_index == 0:
                return np.array([-spacing, -spacing, 0.0])
            if wingman_index == 1:
                return np.array([-spacing, spacing, 0.0])
            step = wingman_index + 1
            return np.array([-step * spacing, 0.0, 0.0])
        step = wingman_index + 1
        return np.array([-step * spacing, 0.0, 0.0])

    def get_wingman_desired_world_position(self, wingman: "AircraftSimulator") -> np.ndarray:
        if self.leader is None or wingman not in self.wingmen:
            return wingman.get_position()
        relative = self.get_desired_position(self.wingmen.index(wingman))
        leader_pos = self.leader.get_position()
        yaw = self.leader.get_rpy()[2]
        cos_h, sin_h = np.cos(yaw), np.sin(yaw)
        world_offset = np.array([
            relative[0] * cos_h - relative[1] * sin_h,
            relative[0] * sin_h + relative[1] * cos_h,
            relative[2],
        ])
        return leader_pos + world_offset

    def check_wingman_position(
        self,
        wingman: "AircraftSimulator",
        tolerance: float = 100.0,
    ) -> Tuple[bool, float]:
        if self.leader is None or wingman not in self.wingmen:
            return False, float("inf")
        desired = self.get_wingman_desired_world_position(wingman)
        deviation = float(np.linalg.norm(wingman.get_position() - desired))
        return deviation <= tolerance, deviation

    def update(self, dt: float = 0.0) -> None:
        if self.leader is not None and not self.leader.is_alive:
            self._promote_new_leader()
        self.wingmen = [wingman for wingman in self.wingmen if wingman.is_alive]
        if self.leader is None or self.alive_count == 0:
            self.is_active = False

    def _promote_new_leader(self) -> None:
        candidates = [wingman for wingman in self.wingmen if wingman.is_alive]
        if not candidates:
            self.leader = None
            self.is_active = False
            return
        new_leader = min(candidates, key=lambda aircraft: aircraft.uid)
        self.wingmen = [wingman for wingman in self.wingmen if wingman.uid != new_leader.uid]
        self.leader = new_leader

    def get_formation_status(self, tolerance: float = 100.0) -> Dict[str, Any]:
        status = {
            "formation_id": self.formation_id,
            "formation_type": self.formation_type.name,
            "is_active": self.is_active,
            "alive_count": self.alive_count,
            "spacing": self.spacing,
            "leader": {
                "uid": self.leader.uid if self.leader else None,
                "alive": bool(self.leader.is_alive) if self.leader else False,
            },
            "wingmen": [],
        }
        for index, wingman in enumerate(self.wingmen):
            in_formation, deviation = self.check_wingman_position(wingman, tolerance=tolerance)
            status["wingmen"].append({
                "uid": wingman.uid,
                "alive": bool(wingman.is_alive),
                "index": index,
                "in_formation": in_formation,
                "deviation_m": deviation,
            })
        return status
