from .base_config import BaseConfig, ConfigField


class AircraftConfig(BaseConfig):
    """Per-aircraft loadout and model parameters."""

    _field_metadata = {
        "uid": ConfigField("uid", str, "A0100"),
        "color": ConfigField("color", str, "Red"),
        "jsbsim_model": ConfigField("jsbsim_model", str, "f16"),
        "missile_count": ConfigField("missile_count", int, 0, min_value=0, max_value=16),
        "missile_model": ConfigField("missile_model", str, "PN"),
        "radar_enabled": ConfigField("radar_enabled", bool, False),
        "radar_model": ConfigField("radar_model", str, "GENERIC"),
    }
