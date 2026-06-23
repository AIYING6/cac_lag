import os
from typing import Any, Dict, Iterable, Optional

from .aircraft_config import AircraftConfig
from .combat_config import CombatConfig
from .config_manager import ConfigManager
from .missile_config import MISSILE_PRESETS, MissileConfig
from .radar_config import RADAR_PRESETS, RadarConfig


COMBAT_SCENARIO_KEYS = (
    "sim_freq",
    "agent_interaction_steps",
    "max_steps",
    "altitude_limit",
    "acceleration_limit_x",
    "acceleration_limit_y",
    "acceleration_limit_z",
    "max_attack_angle",
    "max_attack_distance",
    "min_attack_interval",
    "enable_sensor_system",
    "enable_communication",
    "enable_situation_awareness",
    "radar_on_at_start",
    "enable_formation_system",
    "formation_target_spacing_m",
    "formation_spacing_tolerance_m",
    "formation_heading_tolerance_deg",
    "enable_command_decision",
    "command_decision_interval",
    "command_min_threat_engage",
    "command_critical_threat",
    "command_low_health_threshold",
    "engagement_rule",
    "comm_max_range_m",
    "enable_auto_command_execution",
    "enable_action_blender",
    "command_execution_interval",
    "command_execute_for_leader",
    "action_high_level_weight",
    "mission_guidance_heading_gain",
    "mission_guidance_altitude_gain",
    "mission_guidance_altitude_scale",
    "mission_guidance_throttle",
    "enable_fuel_termination",
    "fuel_threshold",
    "max_fuel_lbs",
    "fuel_burn_lbs_per_sec",
)


def _object_to_dict(config: Any) -> Dict[str, Any]:
    if isinstance(config, dict):
        return config
    return {key: getattr(config, key) for key in dir(config) if not key.startswith("_")}


def _pick_scenario_values(config: Any, keys: Iterable[str]) -> Dict[str, Any]:
    values = {}
    for key in keys:
        if hasattr(config, key):
            values[key] = getattr(config, key)
    return values


class SystemConfigBundle:
    """Resolved system configs for one scenario instance."""

    def __init__(self, manager: ConfigManager):
        self.manager = manager

    @classmethod
    def from_scenario(
        cls,
        scenario_config: Any,
        overrides: Optional[Dict[str, Any]] = None,
        overrides_file: Optional[str] = None,
    ) -> "SystemConfigBundle":
        manager = ConfigManager()
        manager.register_config_class("combat", CombatConfig)
        manager.register_config_class("missile", MissileConfig)
        manager.register_config_class("radar", RadarConfig)
        manager.register_config_class("aircraft", AircraftConfig)

        combat_values = _pick_scenario_values(scenario_config, COMBAT_SCENARIO_KEYS)
        if overrides:
            combat_values.update(overrides.get("combat", overrides))

        combat = CombatConfig(**combat_values)
        manager.register("combat", "scenario", combat)

        for model, preset in MISSILE_PRESETS.items():
            manager.register("missile", model, MissileConfig(**preset))

        for model, preset in RADAR_PRESETS.items():
            manager.register("radar", model, RadarConfig(**preset))

        aircraft_configs = getattr(scenario_config, "aircraft_configs", {}) or {}
        for uid, aircraft_cfg in aircraft_configs.items():
            aircraft_dict = _object_to_dict(aircraft_cfg)
            manager.register(
                "aircraft",
                uid,
                AircraftConfig(
                    uid=uid,
                    color=aircraft_dict.get("color", "Red"),
                    jsbsim_model=aircraft_dict.get("model", "f16"),
                    missile_count=int(aircraft_dict.get("missile", 0)),
                    missile_model=aircraft_dict.get("missile_model", "PN"),
                    radar_enabled=bool(aircraft_dict.get("radar_enabled", False)),
                    radar_model=aircraft_dict.get("radar_model", "GENERIC"),
                ),
            )

        bundle = cls(manager)
        if overrides_file:
            bundle.load_overrides_file(overrides_file)
        return bundle

    def load_overrides_file(self, filepath: str) -> None:
        if not os.path.isabs(filepath):
            from ..utils.utils import get_root_dir
            filepath = os.path.join(get_root_dir(), filepath)
        errors = self.manager.load_from_file(filepath, merge=True)
        if errors:
            raise ValueError(f"Failed to load system config overrides: {errors[0]}")

    def get_combat(self) -> CombatConfig:
        config = self.manager.get("combat", "scenario")
        if config is None:
            raise KeyError("Combat config missing")
        return config

    def get_missile(self, model: str = "PN") -> MissileConfig:
        config = self.manager.get("missile", model)
        if config is None:
            raise KeyError(f"Missile config missing: {model}")
        return config

    def get_radar(self, model: str = "GENERIC") -> RadarConfig:
        config = self.manager.get("radar", model)
        if config is None:
            raise KeyError(f"Radar config missing: {model}")
        return config

    def get_aircraft(self, uid: str) -> AircraftConfig:
        config = self.manager.get("aircraft", uid)
        if config is None:
            raise KeyError(f"Aircraft config missing: {uid}")
        return config

    def export_json(self) -> Dict[str, Any]:
        return self.manager.export_all()


def load_system_configs(
    scenario_config: Any,
    overrides: Optional[Dict[str, Any]] = None,
    overrides_file: Optional[str] = None,
) -> SystemConfigBundle:
    raw_overrides_file = overrides_file
    if raw_overrides_file is None:
        raw_overrides_file = getattr(scenario_config, "system_configs_file", None)
    return SystemConfigBundle.from_scenario(
        scenario_config,
        overrides=overrides,
        overrides_file=raw_overrides_file,
    )
