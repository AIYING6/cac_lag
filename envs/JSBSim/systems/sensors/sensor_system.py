from typing import Dict, List, Optional

from ...system_configs.radar_config import RadarConfig
from ..communication.team_datalink import SharedTrack
from .radar import Radar, RadarMode


class SensorSystem:
    """Per-aircraft sensors: scan radar + shared team tracks."""

    def __init__(self, owner, radar_config: Optional[RadarConfig] = None, *, radar_on: bool = True):
        self.owner = owner
        self._radar: Optional[Radar] = None
        self._shared_tracks: List[SharedTrack] = []
        if radar_config is not None:
            self._radar = Radar(radar_config, owner)
            if radar_on:
                self._radar.turn_on()

    @property
    def radar(self) -> Optional[Radar]:
        return self._radar

    @property
    def has_radar(self) -> bool:
        return self._radar is not None

    def radar_on(self) -> None:
        if self._radar is None:
            raise RuntimeError("Radar not equipped")
        self._radar.turn_on()

    def radar_off(self) -> None:
        if self._radar is None:
            raise RuntimeError("Radar not equipped")
        self._radar.turn_off()

    def update(
        self,
        dt: float,
        aircraft_candidates: List,
        missile_candidates: List,
        step_index: int,
    ) -> None:
        if self._radar is None:
            return
        candidates = [
            (target, distance, "aircraft") for target, distance in aircraft_candidates
        ] + [
            (missile, distance, "missile") for missile, distance in missile_candidates
        ]
        self._radar.update(dt, candidates, step_index)

    def apply_shared_tracks(self, shared_tracks: List[SharedTrack]) -> None:
        self._shared_tracks = list(shared_tracks)

    def get_local_contacts(self) -> List[dict]:
        if self._radar is None:
            return []
        return [
            {
                "target_uid": contact.target_uid,
                "contact_type": contact.contact_type,
                "range_m": contact.range_m,
            }
            for contact in self._radar.get_contacts()
        ]

    def get_detected_aircraft_uids(self) -> List[str]:
        if self._radar is None:
            return []
        return [contact.target_uid for contact in self._radar.get_contacts_by_type("aircraft")]

    def get_detected_missile_uids(self) -> List[str]:
        if self._radar is None:
            return []
        return [contact.target_uid for contact in self._radar.get_contacts_by_type("missile")]

    def get_shared_aircraft_uids(self) -> List[str]:
        return [track.target_uid for track in self._shared_tracks if track.contact_type == "aircraft"]

    def get_shared_missile_uids(self) -> List[str]:
        return [track.target_uid for track in self._shared_tracks if track.contact_type == "missile"]

    def get_detected_target_uids(self) -> List[str]:
        local = self.get_detected_aircraft_uids() + self.get_detected_missile_uids()
        shared = self.get_shared_aircraft_uids() + self.get_shared_missile_uids()
        return sorted(set(local) | set(shared))

    def is_target_detected(self, target) -> bool:
        uid = target.uid if hasattr(target, "uid") else str(target)
        if uid in self.get_detected_aircraft_uids() or uid in self.get_shared_aircraft_uids():
            return True
        if self._radar is not None:
            return self._radar.is_contact_detected(uid)
        return False

    def is_missile_detected(self, missile) -> bool:
        uid = missile.uid if hasattr(missile, "uid") else str(missile)
        if uid in self.get_detected_missile_uids() or uid in self.get_shared_missile_uids():
            return True
        if self._radar is not None:
            return self._radar.is_contact_detected(uid)
        return False

    def get_state_dict(self) -> dict:
        state = {
            "has_radar": self.has_radar,
            "detected_aircraft_uids": self.get_detected_aircraft_uids(),
            "detected_missile_uids": self.get_detected_missile_uids(),
            "shared_aircraft_uids": self.get_shared_aircraft_uids(),
            "shared_missile_uids": self.get_shared_missile_uids(),
            "detected_uids": self.get_detected_target_uids(),
        }
        if self._radar is not None:
            state["radar"] = self._radar.get_state_dict()
        return state

    def reset(self, *, radar_on: bool = True) -> None:
        self._shared_tracks.clear()
        if self._radar is not None:
            self._radar.reset()
            if radar_on:
                self._radar.turn_on()
