from dataclasses import dataclass
from typing import Dict, List, Optional, Set

import numpy as np


@dataclass
class SharedTrack:
    target_uid: str
    contact_type: str
    source_uid: str
    range_m: float = 0.0
    age_s: float = 0.0
    last_updated_step: int = 0


class TeamDatalink:
    """Share local radar contacts with partners within comm range and link quality."""

    def __init__(self, max_range_m: float = 200000.0):
        self.max_range_m = float(max_range_m)
        self._shared_by_agent: Dict[str, List[SharedTrack]] = {}

    def reset(self, max_range_m: float = None) -> None:
        self._shared_by_agent.clear()
        if max_range_m is not None:
            self.max_range_m = float(max_range_m)

    def share(
        self,
        env,
        sensor_systems: Dict[str, object],
        *,
        link_monitor=None,
        mesh_map: Optional[Dict[str, List[str]]] = None,
        enable_mesh: bool = True,
        step_index: int = 0,
        rng=None,
    ) -> None:
        self._shared_by_agent.clear()
        for uid in sensor_systems.keys():
            self._shared_by_agent[uid] = []

        for uid, sensor_system in sensor_systems.items():
            agent = env.agents[uid]
            if not getattr(agent, "is_alive", True):
                continue

            local_contacts = sensor_system.get_local_contacts()
            recipients: Set[str] = set()
            if enable_mesh and mesh_map is not None:
                recipients.update(mesh_map.get(uid, []))
            else:
                for partner in getattr(agent, "partners", []) or []:
                    if partner.uid in sensor_systems:
                        recipients.add(partner.uid)

            for dest_uid in recipients:
                if dest_uid not in sensor_systems or dest_uid == uid:
                    continue
                dest_agent = env.agents[dest_uid]
                can_share = False
                partner_link = None
                if link_monitor is not None:
                    can_share, partner_link = link_monitor.can_share(agent, dest_agent)
                else:
                    can_share = self._in_comm_range(agent, dest_agent)

                if (
                    not can_share
                    and enable_mesh
                    and mesh_map is not None
                    and dest_uid in mesh_map.get(uid, [])
                ):
                    can_share = True
                    partner_link = None

                if not can_share:
                    continue

                for contact in local_contacts:
                    if partner_link is not None and partner_link.link_state == "degraded":
                        loss = float(partner_link.packet_loss)
                        if rng is not None and loss > 0.0 and rng.random() < loss:
                            continue
                    self._shared_by_agent[dest_uid].append(
                        SharedTrack(
                            target_uid=contact["target_uid"],
                            contact_type=contact["contact_type"],
                            source_uid=uid,
                            range_m=contact.get("range_m", 0.0),
                            age_s=0.0,
                            last_updated_step=step_index,
                        )
                    )

    def get_shared_for(self, agent_uid: str) -> List[SharedTrack]:
        return list(self._shared_by_agent.get(agent_uid, []))

    def get_shared_uids(self, agent_uid: str) -> List[str]:
        return [track.target_uid for track in self._shared_by_agent.get(agent_uid, [])]

    def _in_comm_range(self, agent_a, agent_b) -> bool:
        if self.max_range_m <= 0:
            return True
        distance = float(np.linalg.norm(agent_a.get_position() - agent_b.get_position()))
        return distance <= self.max_range_m
