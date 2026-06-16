from .base_config import BaseConfig, ConfigField


class CombatConfig(BaseConfig):
    """Scenario-level combat and simulation parameters."""

    _field_metadata = {
        "sim_freq": ConfigField("sim_freq", int, 60, min_value=1, max_value=1000),
        "agent_interaction_steps": ConfigField("agent_interaction_steps", int, 12, min_value=1, max_value=1000),
        "max_steps": ConfigField("max_steps", int, 1000, min_value=1, max_value=100000),
        "altitude_limit": ConfigField("altitude_limit", float, 2500.0, min_value=0.0),
        "acceleration_limit_x": ConfigField("acceleration_limit_x", float, 10.0, min_value=0.0),
        "acceleration_limit_y": ConfigField("acceleration_limit_y", float, 10.0, min_value=0.0),
        "acceleration_limit_z": ConfigField("acceleration_limit_z", float, 10.0, min_value=0.0),
        "max_attack_angle": ConfigField("max_attack_angle", float, 180.0, min_value=0.0, max_value=180.0),
        "max_attack_distance": ConfigField("max_attack_distance", float, 14000.0, min_value=0.0),
        "min_attack_interval": ConfigField("min_attack_interval", int, 125, min_value=0),
        "enable_sensor_system": ConfigField("enable_sensor_system", bool, False),
        "enable_communication": ConfigField("enable_communication", bool, False),
        "enable_situation_awareness": ConfigField("enable_situation_awareness", bool, False),
        "radar_on_at_start": ConfigField("radar_on_at_start", bool, True),
    }
