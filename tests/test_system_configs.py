import json
import sys
import os

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.realpath(__file__))))

from envs.JSBSim.system_configs import (
    CombatConfig,
    MissileConfig,
    SystemConfigBundle,
    load_system_configs,
)
from envs.JSBSim.utils.utils import parse_config


class TestSystemConfigBundle:

    def test_load_from_dodge_missile_scenario(self):
        scenario = parse_config("1v1/DodgeMissile/HierarchySelfplay")
        bundle = load_system_configs(scenario)

        combat = bundle.get_combat()
        assert combat.sim_freq == 60
        assert combat.max_attack_angle == 45
        assert combat.max_attack_distance == 14000
        assert combat.min_attack_interval == 125

        aircraft = bundle.get_aircraft("A0100")
        assert aircraft.jsbsim_model == "f16"
        assert aircraft.missile_count == 1

        missile = bundle.get_missile("PN")
        assert missile.guidance_type == "PN"
        assert missile.max_range == 14000.0
        assert missile.kill_radius == 300.0

    def test_invalid_combat_value_raises(self):
        with pytest.raises(ValueError, match="max_attack_angle"):
            CombatConfig(max_attack_angle=200)

    def test_parallel_bundles_are_isolated(self):
        scenario_a = parse_config("1v1/DodgeMissile/HierarchySelfplay")
        scenario_b = parse_config("1/heading")
        bundle_a = load_system_configs(scenario_a)
        bundle_b = load_system_configs(scenario_b)

        bundle_a.get_combat().max_attack_distance = 9999
        assert bundle_b.get_combat().max_attack_distance != 9999

    def test_export_import_roundtrip(self, tmp_path):
        scenario = parse_config("1v1/DodgeMissile/Selfplay")
        bundle = load_system_configs(scenario)
        bundle.get_combat().max_attack_distance = 15000

        export_path = tmp_path / "system_configs.json"
        bundle.manager.save_to_file(str(export_path))

        reloaded = SystemConfigBundle.from_scenario(scenario)
        errors = reloaded.manager.load_from_file(str(export_path), merge=True)
        assert errors == []
        assert reloaded.get_combat().max_attack_distance == 15000

    def test_env_exposes_system_configs(self):
        from envs.JSBSim.envs.singlecombat_env import SingleCombatEnv

        env = SingleCombatEnv("1v1/DodgeMissile/Selfplay")
        assert env.system_configs.get_combat().max_attack_distance == 14000
        assert "A0100" in env.system_configs.manager.get_all("aircraft")

    def test_override_file_merge(self, tmp_path):
        scenario = parse_config("1v1/DodgeMissile/Selfplay")
        payload = {
            "combat": {
                "scenario": {
                    "max_attack_distance": 16000,
                }
            }
        }
        override_path = tmp_path / "overrides.json"
        override_path.write_text(json.dumps(payload), encoding="utf-8")

        bundle = SystemConfigBundle.from_scenario(scenario, overrides_file=str(override_path))
        assert bundle.get_combat().max_attack_distance == 16000

    def test_aircraft_presets_registered(self):
        scenario = parse_config("1v1/DodgeMissile/HierarchySelfplay")
        bundle = load_system_configs(scenario)
        fixed = bundle.get_aircraft_preset("fixed_wing")
        rotary = bundle.get_aircraft_preset("rotary_wing")
        assert fixed.jsbsim_model == "f16"
        assert fixed.aircraft_type == "fixed_wing"
        assert rotary.jsbsim_model == "ah1s"
        assert rotary.aircraft_type == "rotary_wing"
        assert set(bundle.list_aircraft_presets()) == {"fixed_wing", "rotary_wing"}

    def test_resolve_rotary_wing_from_aircraft_type(self):
        from envs.JSBSim.system_configs.aircraft_config import resolve_aircraft_config

        cfg = resolve_aircraft_config(
            "B0100",
            {
                "color": "Blue",
                "aircraft_type": "rotary_wing",
                "missile": 0,
            },
        )
        assert cfg.aircraft_type == "rotary_wing"
        assert cfg.jsbsim_model == "ah1s"
        assert cfg.hover_capable is True

    def test_resolve_jsbsim_model_override(self):
        from envs.JSBSim.system_configs.aircraft_config import resolve_aircraft_config

        cfg = resolve_aircraft_config(
            "A0100",
            {
                "color": "Red",
                "aircraft_type": "fixed_wing",
                "model": "ah1s",
                "missile": 1,
            },
        )
        assert cfg.aircraft_type == "fixed_wing"
        assert cfg.jsbsim_model == "ah1s"
