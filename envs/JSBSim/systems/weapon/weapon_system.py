from dataclasses import dataclass
from typing import Dict, Optional

import numpy as np

from ...core.missile_adapter import apply_missile_config, create_missile
from ...core.simulatior import MissileSimulator
from ...system_configs.scenario_loader import SystemConfigBundle
from ..command.engagement import init_agent_engagement, validate_launch_engagement


@dataclass
class LaunchResult:
    success: bool
    missile: Optional[MissileSimulator] = None
    error_code: str = ""
    error_message: str = ""

    @classmethod
    def ok(cls, missile: MissileSimulator) -> "LaunchResult":
        return cls(success=True, missile=missile)

    @classmethod
    def fail(cls, code: str, message: str) -> "LaunchResult":
        return cls(success=False, error_code=code, error_message=message)


class WeaponSystem:
    """Missile-only weapon subsystem: launch validation, ammo/cooldown, and lifecycle events.

    Scope: LAG legacy MissileSimulator (PN) only. No cannon/gun.
    """

    def __init__(self, system_configs: SystemConfigBundle):
        self.system_configs = system_configs
        self._missile_status: Dict[str, int] = {}
        self._remaining_missiles: Dict[str, int] = {}
        self._last_shoot_step: Dict[str, int] = {}
        self.last_launch_result: Optional[LaunchResult] = None

    @classmethod
    def from_system_configs(cls, system_configs: SystemConfigBundle) -> "WeaponSystem":
        return cls(system_configs)

    def reset(self, env) -> None:
        self._missile_status.clear()
        combat = self.system_configs.get_combat()
        for agent_id, agent in env.agents.items():
            init_agent_engagement(agent, combat)
        self._remaining_missiles = {
            agent_id: agent.num_missiles for agent_id, agent in env.agents.items()
        }
        self._last_shoot_step = {
            agent_id: -combat.min_attack_interval for agent_id in env.agents.keys()
        }
        self.last_launch_result = None

    def get_remaining_missiles(self) -> Dict[str, int]:
        return dict(self._remaining_missiles)

    def get_remaining_count(self, agent_uid: str) -> int:
        return self._remaining_missiles.get(agent_uid, 0)

    def get_missile_config(self, model: str = "PN"):
        return self.system_configs.get_missile(model)

    def create_missile(self, parent, target, uid: str, model: Optional[str] = None):
        missile_model = model or self.system_configs.get_aircraft(parent.uid).missile_model
        config = self.system_configs.get_missile(missile_model)
        return create_missile(parent, target, uid, config)

    def try_launch(
        self,
        env,
        parent,
        target,
        uid: str,
        current_step: int,
        *,
        check_distance: bool = True,
        check_angle: bool = True,
        check_cooldown: bool = True,
    ) -> LaunchResult:
        combat = self.system_configs.get_combat()
        parent_uid = parent.uid

        def _fail(code: str, message: str) -> LaunchResult:
            result = LaunchResult.fail(code, message)
            self.last_launch_result = result
            return result

        if not getattr(parent, "is_alive", True):
            return _fail("PARENT_DEAD", "Launch aircraft is not alive")
        if target is None:
            return _fail("NO_TARGET", "No target specified")
        if not getattr(target, "is_alive", True):
            return _fail("TARGET_DEAD", "Target is not alive")
        if self._is_friendly_target(parent, target):
            return _fail("FRIENDLY_TARGET", "Cannot launch missile at friendly target")

        engagement_error = validate_launch_engagement(parent, combat, target)
        if engagement_error is not None:
            code, message = engagement_error
            return _fail(code, message)

        remaining = self._remaining_missiles.get(parent_uid, 0)
        if remaining <= 0:
            return _fail("NO_MISSILES", "No missiles available")

        if check_cooldown:
            shoot_interval = current_step - self._last_shoot_step.get(parent_uid, -combat.min_attack_interval)
            if shoot_interval < combat.min_attack_interval:
                return _fail(
                    "COOLDOWN",
                    f"Launch cooldown active, wait {combat.min_attack_interval - shoot_interval} steps",
                )

        if check_distance or check_angle:
            distance, attack_angle = self._engagement_geometry(parent, target)
            if check_distance and distance > combat.max_attack_distance:
                return _fail(
                    "OUT_OF_RANGE",
                    f"Target distance {distance:.1f}m exceeds max {combat.max_attack_distance:.1f}m",
                )
            if check_angle and attack_angle > combat.max_attack_angle:
                return _fail(
                    "BAD_ANGLE",
                    f"Attack angle {attack_angle:.1f}deg exceeds max {combat.max_attack_angle:.1f}deg",
                )

        try:
            missile = self.create_missile(parent, target, uid)
        except Exception as exc:
            return _fail("LAUNCH_EXCEPTION", f"Launch exception: {exc}")

        self._remaining_missiles[parent_uid] = remaining - 1
        self._last_shoot_step[parent_uid] = current_step
        result = LaunchResult.ok(missile)
        self.last_launch_result = result
        return result

    def update(self, env, ctx, event_bus) -> None:
        from ...core.event_bus import SimEventType

        for uid, sim in env._tempsims.items():
            if not isinstance(sim, MissileSimulator):
                continue

            aircraft_cfg = self.system_configs.get_aircraft(sim.parent_aircraft.uid)
            config = self.system_configs.get_missile(aircraft_cfg.missile_model)
            apply_missile_config(sim, config)

            prev_status = self._missile_status.get(uid)
            current_status = self._status_value(sim)
            if prev_status is None:
                if sim.is_alive or sim.is_done:
                    event_bus.emit(
                        SimEventType.MISSILE_LAUNCHED,
                        step=ctx.step_index,
                        missile_uid=uid,
                        parent_uid=sim.parent_aircraft.uid,
                        model=config.model,
                    )
            elif prev_status != current_status:
                if sim.is_success:
                    event_bus.emit(
                        SimEventType.MISSILE_HIT,
                        step=ctx.step_index,
                        missile_uid=uid,
                        parent_uid=sim.parent_aircraft.uid,
                        target_uid=sim.target_aircraft.uid,
                    )
                elif sim.is_done:
                    event_bus.emit(
                        SimEventType.MISSILE_MISS,
                        step=ctx.step_index,
                        missile_uid=uid,
                        parent_uid=sim.parent_aircraft.uid,
                        target_uid=sim.target_aircraft.uid,
                    )
            self._missile_status[uid] = current_status

        stale = set(self._missile_status.keys()) - set(env._tempsims.keys())
        for uid in stale:
            del self._missile_status[uid]

    @staticmethod
    def _is_friendly_target(parent, target) -> bool:
        parent_color = getattr(parent, "color", None)
        target_color = getattr(target, "color", None)
        return parent_color is not None and target_color is not None and parent_color == target_color

    @staticmethod
    def _engagement_geometry(parent, target):
        offset = target.get_position() - parent.get_position()
        distance = float(np.linalg.norm(offset))
        heading = parent.get_velocity()
        heading_norm = float(np.linalg.norm(heading))
        if distance < 1e-8 or heading_norm < 1e-8:
            return distance, 180.0
        cos_angle = np.clip(np.dot(offset, heading) / (distance * heading_norm), -1.0, 1.0)
        attack_angle = float(np.rad2deg(np.arccos(cos_angle)))
        return distance, attack_angle

    @staticmethod
    def _status_value(missile: MissileSimulator) -> int:
        if missile.is_success:
            return MissileSimulator.HIT
        if missile.is_done:
            return MissileSimulator.MISS
        if missile.is_alive:
            return MissileSimulator.LAUNCHED
        return MissileSimulator.INACTIVE
