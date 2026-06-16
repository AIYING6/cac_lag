from typing import Dict, Optional

from ..system_configs.scenario_loader import SystemConfigBundle
from ..utils.spatial_index import SpatialIndex
from .communication import TeamDatalink
from .sensors import SensorSystem
from .situation_awareness import SituationAssessment


class SensorCoordinator:
    """Environment-level sensor, communication, and situation-awareness coordinator."""

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._sensor_systems: Dict[str, SensorSystem] = {}
        self._spatial_index = SpatialIndex()
        self._datalink = TeamDatalink()
        self._situation = SituationAssessment()

    @property
    def enabled(self) -> bool:
        return bool(self.system_configs.get_combat().enable_sensor_system)

    @property
    def communication_enabled(self) -> bool:
        combat = self.system_configs.get_combat()
        if not self.enabled:
            return False
        return bool(getattr(combat, "enable_communication", False))

    @property
    def situation_enabled(self) -> bool:
        combat = self.system_configs.get_combat()
        if not self.enabled:
            return False
        return bool(getattr(combat, "enable_situation_awareness", False))

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "SensorCoordinator":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._sensor_systems.clear()
        combat = self.system_configs.get_combat()
        self._datalink.reset(max_range_m=float(getattr(combat, "comm_max_range_m", 200000.0)))
        if not self.enabled:
            for agent in env.agents.values():
                if hasattr(agent, "sensor_system"):
                    delattr(agent, "sensor_system")
            return

        combat = self.system_configs.get_combat()
        radar_on_at_start = bool(getattr(combat, "radar_on_at_start", True))

        for uid, agent in env.agents.items():
            aircraft_cfg = self.system_configs.get_aircraft(uid)
            if not aircraft_cfg.radar_enabled:
                if hasattr(agent, "sensor_system"):
                    delattr(agent, "sensor_system")
                continue
            radar_config = self.system_configs.get_radar(aircraft_cfg.radar_model)
            sensor_system = SensorSystem(agent, radar_config, radar_on=radar_on_at_start)
            self._sensor_systems[uid] = sensor_system
            agent.sensor_system = sensor_system

    def get_sensor_system(self, agent_uid: str) -> Optional[SensorSystem]:
        return self._sensor_systems.get(agent_uid)

    def update(self, env, ctx, event_bus) -> None:
        if not self.enabled:
            return

        from ..core.event_bus import SimEventType

        self._spatial_index.rebuild(env.agents, env._tempsims)
        dt = env.time_interval
        combat = self.system_configs.get_combat()
        sensor_snapshot = {}
        situation_snapshot = {}

        for uid, sensor_system in self._sensor_systems.items():
            agent = env.agents[uid]
            radar = sensor_system.radar
            max_range = radar.config.max_range if radar is not None else 0.0
            aircraft_candidates = self._spatial_index.query_hostiles(agent, max_range)
            missile_candidates = self._spatial_index.query_hostile_missiles(agent, max_range)
            prev_detected = set(sensor_system.get_detected_target_uids())
            sensor_system.update(dt, aircraft_candidates, missile_candidates, ctx.step_index)
            sensor_snapshot[uid] = sensor_system.get_state_dict()

            for target_uid in sensor_system.get_detected_target_uids():
                if target_uid not in prev_detected:
                    event_bus.emit(
                        SimEventType.TARGET_DETECTED,
                        step=ctx.step_index,
                        observer_uid=uid,
                        target_uid=target_uid,
                        sensor="radar",
                    )

        if self.communication_enabled:
            self._datalink.share(env, self._sensor_systems)
            for uid, sensor_system in self._sensor_systems.items():
                sensor_snapshot[uid] = sensor_system.get_state_dict()

        if self.situation_enabled:
            for uid, sensor_system in self._sensor_systems.items():
                agent = env.agents[uid]
                situation_snapshot[uid] = self._situation.assess(
                    agent,
                    sensor_system,
                    combat,
                    ctx.step_index,
                )

        ctx.info["sensors"] = sensor_snapshot
        if situation_snapshot:
            ctx.info["situation"] = situation_snapshot
