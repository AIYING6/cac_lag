from .base_config import BaseConfig, ConfigField


class RadarConfig(BaseConfig):
    """Per-radar-model detection parameters (simplified scan radar)."""

    _field_metadata = {
        "model": ConfigField("model", str, "GENERIC"),
        "max_range": ConfigField("max_range", float, 80000.0, min_value=0.0),
        "min_range": ConfigField("min_range", float, 500.0, min_value=0.0),
        "azimuth_fov": ConfigField("azimuth_fov", float, 120.0, min_value=1.0, max_value=360.0),
        "elevation_fov": ConfigField("elevation_fov", float, 60.0, min_value=1.0, max_value=180.0),
        "scan_rate": ConfigField("scan_rate", float, 60.0, min_value=1.0),
        "beam_width": ConfigField("beam_width", float, 10.0, min_value=1.0, max_value=90.0),
        "track_timeout_steps": ConfigField("track_timeout_steps", int, 15, min_value=1),
        "max_tracks": ConfigField("max_tracks", int, 10, min_value=1, max_value=100),
    }


RADAR_PRESETS = {
    "GENERIC": {
        "model": "GENERIC",
        "max_range": 80000.0,
        "min_range": 500.0,
        "azimuth_fov": 120.0,
        "elevation_fov": 60.0,
        "scan_rate": 60.0,
        "beam_width": 10.0,
        "track_timeout_steps": 15,
        "max_tracks": 10,
    },
}
