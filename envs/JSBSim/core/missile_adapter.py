from typing import TYPE_CHECKING

from ..core.simulatior import MissileSimulator, AircraftSimulator

if TYPE_CHECKING:
    from ..system_configs.missile_config import MissileConfig


def apply_missile_config(missile: MissileSimulator, config: "MissileConfig") -> None:
    """Apply system_configs missile parameters to a legacy MissileSimulator."""
    # Guaranteed-hit chase owns terminal _Rc/_t_max; do not clobber them each update.
    if bool(getattr(missile, "_guaranteed_hit", False)):
        missile._nyz_max = float(config.max_overload)
        missile.model = config.model
        return
    missile._t_max = float(config.flight_time)
    missile._Rc = float(config.kill_radius)
    missile._nyz_max = float(config.max_overload)
    missile._m0 = float(getattr(config, "mass", missile._m0))
    missile.model = config.model


def create_missile(
    parent: AircraftSimulator,
    target: AircraftSimulator,
    uid: str,
    config: "MissileConfig",
) -> MissileSimulator:
    """Create a missile through the adapter so config is the single source of truth."""
    missile = MissileSimulator.create(
        parent=parent,
        target=target,
        uid=uid,
        missile_model=config.model,
    )
    apply_missile_config(missile, config)
    return missile
