from typing import Dict

from .base_config import BaseConfig, ConfigField


class MissileConfig(BaseConfig):
    """Missile model parameters (LAG proportional-guidance baseline)."""

    _field_metadata = {
        "name": ConfigField("name", str, "LAG Proportional Missile"),
        "model": ConfigField("model", str, "PN"),
        "guidance_type": ConfigField("guidance_type", str, "PN", choices=["PN", "IR", "SARH", "ARH"]),
        "max_range": ConfigField("max_range", float, 14000.0, min_value=100.0),
        "kill_radius": ConfigField("kill_radius", float, 10.0, min_value=0.1),
        "mass": ConfigField("mass", float, 84.0, min_value=1.0),
        "max_speed": ConfigField("max_speed", float, 850.0, min_value=100.0),
        "max_overload": ConfigField("max_overload", float, 30.0, min_value=1.0),
        "flight_time": ConfigField("flight_time", float, 60.0, min_value=1.0),
    }


MISSILE_PRESETS: Dict[str, Dict] = {
    "PN": {
        "name": "LAG Proportional Missile",
        "model": "PN",
        "guidance_type": "PN",
        "max_range": 14000.0,
        "kill_radius": 300.0,
        "max_speed": 850.0,
        "max_overload": 30.0,
        "flight_time": 60.0,
        "mass": 84.0,
    },
}
