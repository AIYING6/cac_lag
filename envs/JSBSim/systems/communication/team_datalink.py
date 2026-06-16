from dataclasses import dataclass
from typing import Dict, List

import numpy as np


@dataclass
class SharedTrack:
    target_uid: str
    contact_type: str
    source_uid: str
    range_m: float = 0.0


class TeamDatalink:
    """Share local radar contacts with partners within comm range."""

    def __init__(self, max_range_m: float = 200000.0):
        self.max_range_m = float(max_range_m)
        self._shared_by_agent: Dict[str, List[SharedTrack]] = {}

    def reset(self, max_range_m: float = None) -> None:
        self._shared_by_agent.clear()
        if max_range_m is not None:
            self.max_range_m = float(max_range_m)

    def share(self, env, sensor_systems: Dict[str, object]) -> None:
        self._shared_by_agent.clear()
        for uid in sensor_systems.keys():
            self._shared_by_agent[uid] = []

        for uid, sensor_system in sensor_systems.items():
            agent = env.agents[uid]
            local_contacts = sensor_system.get_local_contacts()
            for partner in getattr(agent, "partners", []):
                if partner.uid not in self._shared_by_agent:
                    continue
                if not self._in_comm_range(agent, partner):
                    continue
                for contact in local_contacts:
                    self._shared_by_agent[partner.uid].append(
                        SharedTrack(
                            target_uid=contact["target_uid"],
                            contact_type=contact["contact_type"],
                            source_uid=uid,
                            range_m=contact.get("range_m", 0.0),
                        )
                    )

        for uid, sensor_system in sensor_systems.items():
            shared = self._shared_by_agent.get(uid, [])
            sensor_system.apply_shared_tracks(shared)

    def get_shared_uids(self, agent_uid: str) -> List[str]:
        return [track.target_uid for track in self._shared_by_agent.get(agent_uid, [])]

    def _in_comm_range(self, agent_a, agent_b) -> bool:
        if self.max_range_m <= 0:
            return True
        distance = float(np.linalg.norm(agent_a.get_position() - agent_b.get_position()))
        return distance <= self.max_range_m
