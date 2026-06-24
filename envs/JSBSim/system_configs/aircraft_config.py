from typing import Any, Dict, Optional

from .base_config import BaseConfig, ConfigField


JSBSIM_MODELS = frozenset({"f16", "ah1s", "c172", "f15", "b747"})

AIRCRAFT_PRESETS: Dict[str, Dict[str, Any]] = {
    "fixed_wing": {
        "name": "固定翼飞机",
        "aircraft_type": "fixed_wing",
        "jsbsim_model": "f16",
        "hover_capable": False,
        "max_speed": 544.0,
        "max_altitude": 15240.0,
        "radar_model": "GENERIC",
    },
    "rotary_wing": {
        "name": "旋翼飞机",
        "aircraft_type": "rotary_wing",
        "jsbsim_model": "ah1s",
        "hover_capable": True,
        "max_speed": 80.0,
        "max_altitude": 6400.0,
        "radar_model": "GENERIC",
    },
}

_PRESET_NAME_ALIASES = {
    "fixedwing": "fixed_wing",
    "fixed_wing": "fixed_wing",
    "fighter": "fixed_wing",
    "reconnaissance": "fixed_wing",
    "rotarywing": "rotary_wing",
    "rotary_wing": "rotary_wing",
    "helicopter": "rotary_wing",
}

_JSBSIM_TO_PRESET = {
    "f16": "fixed_wing",
    "f15": "fixed_wing",
    "c172": "fixed_wing",
    "b747": "fixed_wing",
    "ah1s": "rotary_wing",
}


class AircraftConfig(BaseConfig):
    """Per-aircraft loadout and model parameters."""

    _field_metadata = {
        "uid": ConfigField("uid", str, "A0100"),
        "color": ConfigField("color", str, "Red"),
        "name": ConfigField("name", str, "固定翼飞机"),
        "aircraft_type": ConfigField("aircraft_type", str, "fixed_wing"),
        "jsbsim_model": ConfigField("jsbsim_model", str, "f16"),
        "hover_capable": ConfigField("hover_capable", bool, False),
        "max_speed": ConfigField("max_speed", float, 544.0, min_value=0.0),
        "max_altitude": ConfigField("max_altitude", float, 15240.0, min_value=0.0),
        "missile_count": ConfigField("missile_count", int, 0, min_value=0, max_value=16),
        "missile_model": ConfigField("missile_model", str, "PN"),
        "radar_enabled": ConfigField("radar_enabled", bool, False),
        "radar_model": ConfigField("radar_model", str, "GENERIC"),
        "eo_enabled": ConfigField("eo_enabled", bool, False),
    }


def normalize_aircraft_type(name: Optional[str]) -> str:
    if name is None:
        return "fixed_wing"
    key = str(name).strip().lower().replace("-", "_").replace(" ", "_")
    if key in _PRESET_NAME_ALIASES:
        return _PRESET_NAME_ALIASES[key]
    for alias, preset_key in _PRESET_NAME_ALIASES.items():
        if key == alias.replace("_", ""):
            return preset_key
    if key in AIRCRAFT_PRESETS:
        return key
    return "fixed_wing"


def resolve_aircraft_config(uid: str, raw: Optional[Dict[str, Any]]) -> AircraftConfig:
    """Merge scenario aircraft yaml with fixed-wing / rotary-wing presets."""
    raw = dict(raw or {})
    preset_key = "fixed_wing"
    model_field = raw.get("model")

    if raw.get("aircraft_type") is not None:
        preset_key = normalize_aircraft_type(raw.get("aircraft_type"))
    elif model_field is not None:
        model_key = str(model_field).strip()
        model_lower = model_key.lower()
        if model_lower in AIRCRAFT_PRESETS:
            preset_key = model_lower
        elif model_key in AIRCRAFT_PRESETS:
            preset_key = model_key
        elif model_lower in _PRESET_NAME_ALIASES:
            preset_key = _PRESET_NAME_ALIASES[model_lower]
        elif model_lower in _JSBSIM_TO_PRESET:
            preset_key = _JSBSIM_TO_PRESET[model_lower]

    preset = dict(AIRCRAFT_PRESETS[preset_key])
    jsbsim_model = str(raw.get("jsbsim_model") or preset["jsbsim_model"])
    if model_field is not None:
        model_lower = str(model_field).strip().lower()
        if model_lower in JSBSIM_MODELS:
            jsbsim_model = model_lower

    return AircraftConfig(
        uid=uid,
        color=str(raw.get("color", "Red")),
        name=str(raw.get("name", preset["name"])),
        aircraft_type=preset_key,
        jsbsim_model=jsbsim_model,
        hover_capable=bool(raw.get("hover_capable", preset["hover_capable"])),
        max_speed=float(raw.get("max_speed", preset["max_speed"])),
        max_altitude=float(raw.get("max_altitude", preset["max_altitude"])),
        missile_count=int(raw.get("missile", 0)),
        missile_model=str(raw.get("missile_model", "PN")),
        radar_enabled=bool(raw.get("radar_enabled", False)),
        radar_model=str(raw.get("radar_model", preset["radar_model"])),
        eo_enabled=bool(raw.get("eo_enabled", False)),
    )


def list_aircraft_presets() -> Dict[str, Dict[str, Any]]:
    return {key: dict(values) for key, values in AIRCRAFT_PRESETS.items()}
