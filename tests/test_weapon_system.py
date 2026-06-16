import sys
import os

import numpy as np
import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from envs.JSBSim.core.event_bus import SimEventType
from envs.JSBSim.core.missile_adapter import apply_missile_config, create_missile
from envs.JSBSim.core.simulatior import MissileSimulator
from envs.JSBSim.system_configs import MissileConfig
from envs.JSBSim.systems.weapon_system import LaunchResult, WeaponSystem
from envs.JSBSim.utils.utils import parse_config
from envs.JSBSim.envs.singlecombat_env import SingleCombatEnv


class TestMissileAdapter:

    def test_apply_missile_config_updates_legacy_fields(self):
        missile = MissileSimulator("M0001", "Red", "PN", dt=1 / 12)
        config = MissileConfig(
            flight_time=45.0,
            kill_radius=250.0,
            max_overload=25.0,
            mass=80.0,
            model="PN",
        )
        apply_missile_config(missile, config)
        assert missile._t_max == 45.0
        assert missile._Rc == 250.0
        assert missile._nyz_max == 25.0
        assert missile._m0 == 80.0


class TestWeaponSystem:

    def test_env_has_weapon_system(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        assert isinstance(env._weapon_system, WeaponSystem)

    def test_launch_missile_via_env(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        missile = env.launch_missile(parent, target, "M0001")
        assert missile.uid == "M0001"
        assert "M0001" in env._tempsims
        assert missile._Rc == env.system_configs.get_missile("PN").kill_radius

    def test_try_launch_missile_success(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        result = env.try_launch_missile(
            parent, target, "M0001",
            check_distance=False,
            check_angle=False,
            check_cooldown=False,
        )
        assert result.success
        assert result.missile is not None
        assert "M0001" in env._tempsims
        assert env._weapon_system.get_remaining_count(parent.uid) == parent.num_missiles - 1

    def test_try_launch_no_missiles(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        env._weapon_system._remaining_missiles[parent.uid] = 0
        result = env.try_launch_missile(
            parent, target, "M0001",
            check_distance=False,
            check_angle=False,
            check_cooldown=False,
        )
        assert not result.success
        assert result.error_code == "NO_MISSILES"

    def test_try_launch_cooldown(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        env._weapon_system._last_shoot_step[parent.uid] = env.current_step
        result = env.try_launch_missile(
            parent, target, "M0001",
            check_distance=False,
            check_angle=False,
            check_cooldown=True,
        )
        assert not result.success
        assert result.error_code == "COOLDOWN"

    def test_try_launch_friendly_target(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        partner = env.agents[env.ego_ids[1]] if len(env.ego_ids) > 1 else parent
        result = env.try_launch_missile(
            parent, partner, "M0001",
            check_distance=False,
            check_angle=False,
            check_cooldown=False,
        )
        assert not result.success
        assert result.error_code == "FRIENDLY_TARGET"

    def test_try_launch_weapons_hold(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        combat = env.system_configs.get_combat()
        combat.engagement_rule = "WEAPONS_HOLD"
        result = env.try_launch_missile(
            parent, target, "M0001",
            check_distance=False,
            check_angle=False,
            check_cooldown=False,
        )
        assert not result.success
        assert result.error_code == "WEAPONS_HOLD"

    def test_try_launch_out_of_range(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()
        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        combat = env.system_configs.get_combat()
        combat.max_attack_distance = 1.0
        result = env.try_launch_missile(parent, target, "M0001", check_angle=False, check_cooldown=False)
        assert not result.success
        assert result.error_code == "OUT_OF_RANGE"

    def test_missile_events_emitted_after_launch(self):
        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        env.seed(0)
        env.reset()

        parent = env.agents[env.ego_ids[0]]
        target = parent.enemies[0]
        env.launch_missile(parent, target, "M0001")

        actions = np.array([env.action_space.sample() for _ in range(env.num_agents)])
        env.step(actions)

        event_types = [event["type"] for event in env._scheduler.event_bus.events]
        assert SimEventType.MISSILE_LAUNCHED.value in event_types

    def test_weapon_system_create_matches_legacy_defaults(self):
        scenario = parse_config("1v1/DodgeMissile/Selfplay")
        from envs.JSBSim.system_configs import load_system_configs

        bundle = load_system_configs(scenario)
        weapon_system = WeaponSystem.from_system_configs(bundle)

        class _Parent:
            uid = "A0100"
            dt = 1 / 12
            color = "Red"
            lon0 = lat0 = alt0 = 0.0

            def get_geodetic(self):
                return np.zeros(3)

            def get_position(self):
                return np.zeros(3)

            def get_velocity(self):
                return np.array([200.0, 0.0, 0.0])

            def get_rpy(self):
                return np.zeros(3)

        class _Target(_Parent):
            uid = "B0100"

        parent = _Parent()
        target = _Target()
        parent.launch_missiles = []
        target.under_missiles = []

        config = bundle.get_missile("PN")
        adapted = create_missile(parent, target, "M0001", config)
        legacy = MissileSimulator.create(parent, target, "M0002", missile_model="PN")

        assert adapted._t_max == legacy._t_max
        assert adapted._Rc == legacy._Rc
        assert adapted._nyz_max == legacy._nyz_max
