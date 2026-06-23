"""Formation manager (structure aligned with CAC formation_manager.py, reduced scope)."""

from typing import Any, Dict, List, Optional, TYPE_CHECKING

from ...system_configs.scenario_loader import SystemConfigBundle
from .formation import Formation
from .formation_role import FormationRole, FormationType

if TYPE_CHECKING:
    from ...core.simulatior import AircraftSimulator


class FormationManager:
    """Manage formations from yaml config and export per-step metrics."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._formations: Dict[str, Formation] = {}
        self._aircraft_to_formation: Dict[str, str] = {}

    @property
    def enabled(self) -> bool:
        return bool(getattr(self.system_configs.get_combat(), "enable_formation_system", False))

    @property
    def formations(self) -> Dict[str, Formation]:
        return self._formations

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "FormationManager":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._formations.clear()
        self._aircraft_to_formation.clear()
        if not self.enabled:
            return
        formations_config = getattr(env.config, "formations", None)
        self.init_from_config(env.agents, formations_config)
        if not self._formations:
            self._init_default_team_formations(env.agents)
        self._update_all_references()

    def init_from_config(
        self,
        aircraft_dict: Dict[str, "AircraftSimulator"],
        formations_config: Optional[Dict[str, Any]] = None,
    ) -> None:
        if formations_config:
            self._init_from_explicit_config(aircraft_dict, formations_config)
        self._init_from_aircraft_attributes(aircraft_dict)

    def update(self, env, ctx, event_bus) -> None:
        if not self.enabled:
            return

        combat = self.system_configs.get_combat()
        tolerance = float(getattr(combat, "formation_spacing_tolerance_m", 500.0))
        dt = env.time_interval

        prev_leaders = {
            formation_id: formation.leader.uid if formation.leader is not None else None
            for formation_id, formation in self._formations.items()
        }

        dissolved = []
        for formation_id, formation in self._formations.items():
            formation.update(dt)
            if not formation.is_active or formation.alive_count == 0:
                dissolved.append(formation_id)
        for formation_id in dissolved:
            self._dissolve_formation(formation_id)

        self._update_all_references()

        formation_events = []
        for formation_id, formation in self._formations.items():
            old_leader_uid = prev_leaders.get(formation_id)
            new_leader_uid = formation.leader.uid if formation.leader is not None else None
            if (
                old_leader_uid is not None
                and new_leader_uid is not None
                and old_leader_uid != new_leader_uid
            ):
                formation_events.append({
                    "formation_id": formation_id,
                    "type": "leader_changed",
                    "old_leader": old_leader_uid,
                    "new_leader": new_leader_uid,
                })

        agent_snapshot: Dict[str, dict] = {}
        for uid, agent in env.agents.items():
            formation_id = self._aircraft_to_formation.get(uid)
            formation = self._formations.get(formation_id) if formation_id else None
            role = getattr(agent, "formation_role", FormationRole.FREE)
            leader = getattr(agent, "formation_leader", None)
            agent_snapshot[uid] = {
                "role": role.name if isinstance(role, FormationRole) else str(role),
                "formation_id": formation_id,
                "leader": leader.uid if leader is not None else (agent.uid if role.is_leader else None),
                "alive": bool(agent.is_alive),
            }
            if formation is not None and role == FormationRole.WINGMAN and agent.is_alive:
                in_formation, deviation = formation.check_wingman_position(agent, tolerance=tolerance)
                agent_snapshot[uid]["in_formation"] = in_formation
                agent_snapshot[uid]["deviation_m"] = deviation
            elif role.is_leader:
                agent_snapshot[uid]["in_formation"] = True
                agent_snapshot[uid]["deviation_m"] = 0.0

        ctx.info["formation"] = agent_snapshot
        ctx.info["formations"] = {
            formation_id: formation.get_formation_status(tolerance=tolerance)
            for formation_id, formation in self._formations.items()
        }
        if formation_events:
            ctx.info["formation_events"] = formation_events

    def _init_from_explicit_config(
        self,
        aircraft_dict: Dict[str, "AircraftSimulator"],
        formations_config: Dict[str, Any],
    ) -> None:
        for formation_id, config in formations_config.items():
            leader_uid = config.get("leader")
            wingmen_uids = config.get("wingmen", []) or []
            formation_type = config.get("formation_type", "finger_four")
            spacing = float(config.get("spacing", 500.0))

            leader = aircraft_dict.get(leader_uid)
            wingmen = [aircraft_dict[uid] for uid in wingmen_uids if uid in aircraft_dict]
            if leader is None and not wingmen:
                continue

            formation = Formation(
                formation_id=formation_id,
                leader=leader,
                wingmen=wingmen,
                formation_type=FormationType.from_string(formation_type),
                spacing=spacing,
            )
            self._formations[formation_id] = formation
            if leader is not None:
                self._aircraft_to_formation[leader.uid] = formation_id
            for wingman in wingmen:
                self._aircraft_to_formation[wingman.uid] = formation_id

    def _init_from_aircraft_attributes(self, aircraft_dict: Dict[str, "AircraftSimulator"]) -> None:
        groups: Dict[str, List["AircraftSimulator"]] = {}
        for uid, aircraft in aircraft_dict.items():
            if uid in self._aircraft_to_formation:
                continue
            formation_id = getattr(aircraft, "formation_id", None)
            if formation_id is None:
                continue
            groups.setdefault(str(formation_id), []).append(aircraft)

        for formation_id, members in groups.items():
            if formation_id in self._formations:
                formation = self._formations[formation_id]
                for member in members:
                    role = getattr(member, "formation_role", FormationRole.FREE)
                    if role.is_leader and formation.leader is None:
                        formation.leader = member
                    elif member not in formation.wingmen and member != formation.leader:
                        formation.wingmen.append(member)
                    self._aircraft_to_formation[member.uid] = formation_id
            else:
                self._create_formation_from_members(formation_id, members)

    def _create_formation_from_members(
        self,
        formation_id: str,
        members: List["AircraftSimulator"],
    ) -> None:
        if not members:
            return

        leader = None
        wingmen: List["AircraftSimulator"] = []
        for member in members:
            role = getattr(member, "formation_role", FormationRole.FREE)
            if role.is_leader and leader is None:
                leader = member
            else:
                wingmen.append(member)

        if leader is None:
            leader = wingmen.pop(0) if wingmen else members[0]
            if leader in wingmen:
                wingmen.remove(leader)

        combat = self.system_configs.get_combat()
        spacing = float(getattr(combat, "formation_target_spacing_m", 500.0))
        formation = Formation(
            formation_id=formation_id,
            leader=leader,
            wingmen=wingmen,
            formation_type=FormationType.FINGER_FOUR,
            spacing=spacing,
        )
        self._formations[formation_id] = formation
        if leader is not None:
            self._aircraft_to_formation[leader.uid] = formation_id
        for wingman in wingmen:
            self._aircraft_to_formation[wingman.uid] = formation_id

    def _init_default_team_formations(self, aircraft_dict: Dict[str, "AircraftSimulator"]) -> None:
        teams: Dict[str, List["AircraftSimulator"]] = {}
        for uid, aircraft in aircraft_dict.items():
            teams.setdefault(uid[0], []).append(aircraft)
        combat = self.system_configs.get_combat()
        spacing = float(getattr(combat, "formation_target_spacing_m", 500.0))
        for team_key, members in teams.items():
            if len(members) < 2:
                continue
            alive = [member for member in members if member.is_alive]
            if not alive:
                continue
            leader = min(alive, key=lambda aircraft: aircraft.uid)
            wingmen = [member for member in members if member.uid != leader.uid]
            formation_id = f"team_{team_key}"
            self._formations[formation_id] = Formation(
                formation_id=formation_id,
                leader=leader,
                wingmen=wingmen,
                formation_type=FormationType.LINE_ASTERN,
                spacing=spacing,
            )
            self._aircraft_to_formation[leader.uid] = formation_id
            for wingman in wingmen:
                self._aircraft_to_formation[wingman.uid] = formation_id

    def _update_all_references(self) -> None:
        for formation in self._formations.values():
            if formation.leader is not None:
                self._set_aircraft_formation_attrs(formation.leader, formation, FormationRole.LEADER)
            for wingman in formation.wingmen:
                self._set_aircraft_formation_attrs(wingman, formation, FormationRole.WINGMAN)

    def _set_aircraft_formation_attrs(
        self,
        aircraft: "AircraftSimulator",
        formation: Formation,
        role: FormationRole,
    ) -> None:
        aircraft.formation = formation
        aircraft.formation_role = role
        aircraft.formation_id = formation.formation_id
        aircraft.formation_leader = formation.leader if role == FormationRole.WINGMAN else None
        aircraft.formation_wingmen = formation.wingmen if role == FormationRole.LEADER else []

    def _dissolve_formation(self, formation_id: str) -> None:
        formation = self._formations.pop(formation_id, None)
        if formation is None:
            return
        for member in formation.members:
            self._aircraft_to_formation.pop(member.uid, None)
            member.formation_role = FormationRole.FREE
            member.formation_id = None
            member.formation_leader = None
            member.formation_wingmen = []
