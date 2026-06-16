from dataclasses import dataclass, field
from typing import Dict, List, Set


@dataclass
class SharedTrack:
    target_uid: str
    contact_type: str
    source_uid: str
    range_m: float = 0.0


class TeamDatalink:
    """Simplified team communication: share local radar contacts with partners."""

    def __init__(self):
        self._shared_by_agent: Dict[str, List[SharedTrack]] = {}

    def reset(self) -> None:
        self._shared_by_agent.clear()

    def share(self, env, sensor_systems: Dict[str, object]) -> None:
        self._shared_by_agent.clear()
        for uid, sensor_system in sensor_systems.items():
            self._shared_by_agent[uid] = []

        for uid, sensor_system in sensor_systems.items():
            agent = env.agents[uid]
            local_contacts = sensor_system.get_local_contacts()
            for partner in getattr(agent, "partners", []):
                if partner.uid not in self._shared_by_agent:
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
