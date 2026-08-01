"""Static, injected and perception-derived threat management."""

from __future__ import annotations

from hashlib import sha1
from typing import Any, Dict, Iterable, List, Sequence

import numpy as np

from envs.JSBSim.systems.path_planning.avoidance.models import CylindricalThreatZone


class ThreatManager:
    def __init__(self) -> None:
        self._static: List[CylindricalThreatZone] = []
        self._runtime: List[CylindricalThreatZone] = []
        self._perceived: List[CylindricalThreatZone] = []
        self._version = 0
        self._fingerprint = ""

    @property
    def version(self) -> int:
        return self._version

    @property
    def zones(self) -> List[CylindricalThreatZone]:
        return list(self._static + self._runtime + self._perceived)

    def reset(self, env) -> None:
        raw = getattr(getattr(env, "config", None), "threat_zones", None) or []
        self._static = [CylindricalThreatZone.from_mapping(item) for item in raw if isinstance(item, dict)]
        self._runtime = []
        self._perceived = []
        self._commit_if_changed(force=True)

    def replace_runtime(self, items: Iterable[Dict[str, Any] | CylindricalThreatZone]) -> None:
        self._runtime = [
            item if isinstance(item, CylindricalThreatZone) else CylindricalThreatZone.from_mapping(item)
            for item in items
        ]
        self._commit_if_changed()

    def update(self, env, ctx) -> bool:
        perceived: List[CylindricalThreatZone] = []
        combat = env.system_configs.get_combat()
        if bool(getattr(combat, "path_use_situation_threats", True)):
            situation = ctx.info.get("situation") or {}
            seen_ids: set[str] = set()
            for uid in getattr(env, "ego_ids", []) or []:
                block = situation.get(uid) or {}
                for missile_id in block.get("known_hostile_missiles", []) or []:
                    missile_id = str(missile_id)
                    if missile_id in seen_ids:
                        continue
                    missile = getattr(env, "_tempsims", {}).get(missile_id)
                    if missile is None or not getattr(missile, "is_alive", True):
                        continue
                    pos = np.asarray(missile.get_position(), dtype=float)
                    vel = np.asarray(missile.get_velocity(), dtype=float)
                    perceived.append(
                        CylindricalThreatZone(
                            source_id=f"missile:{missile_id}",
                            center_ne=pos[:2],
                            radius_m=float(getattr(combat, "avoidance_missile_threat_radius_m", 3500.0)),
                            min_alt_m=float(pos[2]) - 2500.0,
                            max_alt_m=float(pos[2]) + 2500.0,
                            threat_level=1.0,
                            is_dynamic=True,
                            velocity_neu_mps=vel,
                        )
                    )
                    seen_ids.add(missile_id)
                enemy_uid = block.get("nearest_enemy_uid")
                if enemy_uid and str(enemy_uid) not in seen_ids and enemy_uid in env.agents:
                    enemy = env.agents[enemy_uid]
                    if getattr(enemy, "is_alive", True):
                        pos = np.asarray(enemy.get_position(), dtype=float)
                        vel = np.asarray(enemy.get_velocity(), dtype=float)
                        perceived.append(
                            CylindricalThreatZone(
                                source_id=f"enemy:{enemy_uid}",
                                center_ne=pos[:2],
                                radius_m=float(getattr(combat, "avoidance_air_threat_radius_m", 6000.0)),
                                min_alt_m=float(pos[2]) - 4000.0,
                                max_alt_m=float(pos[2]) + 4000.0,
                                threat_level=0.65,
                                is_dynamic=True,
                                velocity_neu_mps=vel,
                            )
                        )
                        seen_ids.add(str(enemy_uid))
        self._perceived = perceived
        return self._commit_if_changed()

    def predicted_zones(self, horizon_s: float) -> List[CylindricalThreatZone]:
        return [zone.predicted(horizon_s) for zone in self.zones]

    def to_dict(self) -> List[Dict[str, Any]]:
        return [zone.to_dict() for zone in self.zones]

    def _commit_if_changed(self, *, force: bool = False) -> bool:
        fingerprint = self._make_fingerprint(self.zones)
        if force or fingerprint != self._fingerprint:
            self._fingerprint = fingerprint
            self._version += 1
            return True
        return False

    @staticmethod
    def _make_fingerprint(zones: Sequence[CylindricalThreatZone]) -> str:
        parts = []
        for zone in sorted(zones, key=lambda item: item.source_id):
            parts.append(
                (
                    zone.source_id,
                    round(float(zone.center_ne[0]) / 100.0),
                    round(float(zone.center_ne[1]) / 100.0),
                    round(float(zone.radius_m) / 100.0),
                    round(float(zone.min_alt_m) / 100.0),
                    round(float(zone.max_alt_m) / 100.0),
                    round(float(zone.threat_level), 2),
                )
            )
        return sha1(repr(parts).encode("utf-8")).hexdigest()
