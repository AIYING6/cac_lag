import time
import gymnasium
from gymnasium.utils import seeding
import numpy as np
from typing import Dict, Any, Tuple, Optional
from ..core.simulatior import AircraftSimulator, BaseSimulator
from ..core.scheduler import SimulationScheduler
from ..core.step_context import StepContext
from ..system_configs import load_system_configs
from ..system_configs.aircraft_config import list_aircraft_presets
from ..systems.weapon import LaunchResult, WeaponSystem
from ..systems.perception import PerceptionCoordinator
from ..systems.formation import FormationManager, FormationRole
from ..systems.command import CommandCoordinator, reset_agent_coordination_state
from ..systems.path_planning import PathPlanningCoordinator
from ..systems.assessment import AssessmentCoordinator
from ..systems.effectiveness import CombatEffectivenessTracker
from ..tasks.task_base import BaseTask
from ..utils.utils import parse_config


class BaseEnv(gymnasium.Env):
    """
    A class wrapping the JSBSim flight dynamics module (FDM) for simulating
    aircraft as an RL environment conforming to the OpenAI Gym Env
    interface.

    An BaseEnv is instantiated with a Task that implements a specific
    aircraft control task with its own specific observation/action space and
    variables and agent_reward calculation.
    """
    metadata = {"render.modes": ["human", "txt"]}

    def __init__(self, config_name: str):
        # basic args
        self.config_name = config_name
        self.config = parse_config(config_name)
        self.max_steps = getattr(self.config, 'max_steps', 100)  # type: int
        self.sim_freq = getattr(self.config, 'sim_freq', 60)  # type: int
        self.agent_interaction_steps = getattr(self.config, 'agent_interaction_steps', 12)  # type: int
        self.center_lon, self.center_lat, self.center_alt = \
            getattr(self.config, 'battle_field_center', (120.0, 60.0, 0.0))
        self._create_records = False
        self.load()

    @property
    def num_agents(self) -> int:
        return self.task.num_agents

    @property
    def observation_space(self) -> gymnasium.Space:
        return self.task.observation_space

    @property
    def action_space(self) -> gymnasium.Space:
        return self.task.action_space

    @property
    def agents(self) -> Dict[str, AircraftSimulator]:
        return self._jsbsims

    @property
    def time_interval(self) -> int:
        return self.agent_interaction_steps / self.sim_freq

    def load(self):
        self.system_configs = load_system_configs(self.config)
        self.load_task()
        self.load_simulator()
        self.seed()
        self._scheduler = SimulationScheduler()
        self._weapon_system = WeaponSystem.from_system_configs(self.system_configs)
        self._perception_coordinator = PerceptionCoordinator.from_system_configs(self.system_configs)
        self._formation_manager = FormationManager.from_system_configs(self.system_configs)
        self._command_coordinator = CommandCoordinator.from_system_configs(self.system_configs)
        self._path_planning_coordinator = PathPlanningCoordinator.from_system_configs(self.system_configs)
        self._assessment_coordinator = AssessmentCoordinator.from_system_configs(self.system_configs)
        combat = self.system_configs.get_combat()
        self._effectiveness_tracker = (
            CombatEffectivenessTracker.from_system_configs(self.system_configs)
            if bool(getattr(combat, "enable_effectiveness_eval", False))
            else None
        )

    def uses_coordinated_pipeline(self) -> bool:
        combat = self.system_configs.get_combat()
        return bool(
            getattr(combat, "enable_action_blender", False)
            or getattr(combat, "enable_auto_command_execution", False)
            or getattr(combat, "enable_path_planning", False)
        )

    def blend_agent_action(self, agent, rl_action):
        return self._command_coordinator.blend_agent_action(agent, rl_action)

    def _on_episode_reset(self):
        if hasattr(self, "_scheduler"):
            self._scheduler.reset(self)
        if hasattr(self, "_weapon_system"):
            self._weapon_system.reset(self)
        if hasattr(self, "_perception_coordinator"):
            self._perception_coordinator.reset(self)
        if hasattr(self, "_formation_manager"):
            self._formation_manager.reset(self)
        if hasattr(self, "_command_coordinator"):
            self._command_coordinator.reset(self)
        if hasattr(self, "_path_planning_coordinator"):
            self._path_planning_coordinator.reset(self)
        if hasattr(self, "_assessment_coordinator"):
            self._assessment_coordinator.reset(self)
        if self._effectiveness_tracker is not None:
            self._effectiveness_tracker.reset(self)
        combat = self.system_configs.get_combat()
        for sim in getattr(self, "_jsbsims", {}).values():
            reset_agent_coordination_state(sim, combat)
        self._init_fuel_tracking()
        self._aircraft_catalog = self._build_aircraft_catalog()

    def _build_aircraft_catalog(self) -> Dict[str, Any]:
        """Preset catalog + per-agent resolved types (≥2 aircraft types for acceptance)."""
        agents = {}
        for uid in self._jsbsims.keys():
            cfg = self.system_configs.get_aircraft(uid)
            agents[uid] = {
                "aircraft_type": cfg.aircraft_type,
                "jsbsim_model": cfg.jsbsim_model,
                "name": cfg.name,
                "hover_capable": bool(cfg.hover_capable),
                "max_speed": float(cfg.max_speed),
                "max_altitude": float(cfg.max_altitude),
            }
        types_in_scenario = sorted({entry["aircraft_type"] for entry in agents.values()})
        return {
            "schema_version": 1,
            "presets": list_aircraft_presets(),
            "agents": agents,
            "types_in_scenario": types_in_scenario,
        }

    def _init_fuel_tracking(self) -> None:
        combat = self.system_configs.get_combat()
        if not getattr(combat, "enable_fuel_termination", False):
            return
        max_fuel = float(getattr(combat, "max_fuel_lbs", 6000.0))
        burn_rate = float(getattr(combat, "fuel_burn_lbs_per_sec", 2.0))
        for sim in self._jsbsims.values():
            sim.reset_fuel_tracking(max_fuel, burn_rate)

    def load_task(self):
        self.task = BaseTask(self.config)

    def load_simulator(self):
        self._jsbsims = {}     # type: Dict[str, AircraftSimulator]
        for uid, config in self.config.aircraft_configs.items():
            aircraft_cfg = self.system_configs.get_aircraft(uid)
            self._jsbsims[uid] = AircraftSimulator(
                uid=uid,
                color=config.get("color", aircraft_cfg.color),
                model=aircraft_cfg.jsbsim_model,
                init_state=config.get("init_state"),
                origin=getattr(self.config, 'battle_field_center', (120.0, 60.0, 0.0)),
                sim_freq=self.sim_freq,
                num_missiles=config.get("missile", aircraft_cfg.missile_count))
            sim = self._jsbsims[uid]
            sim.aircraft_type = aircraft_cfg.aircraft_type
            sim.formation_id = config.get("formation_id")
            sim.formation_role = FormationRole.from_string(config.get("formation_role", "free"))
            sim.formation_leader = None
            sim.formation_wingmen = []
            reset_agent_coordination_state(sim, self.system_configs.get_combat())
        # Different teams have different uid[0]
        _default_team_uid = list(self._jsbsims.keys())[0][0]
        self.ego_ids = [uid for uid in self._jsbsims.keys() if uid[0] == _default_team_uid]
        self.enm_ids = [uid for uid in self._jsbsims.keys() if uid[0] != _default_team_uid]

        # Link jsbsims
        for key, sim in self._jsbsims.items():
            for k, s in self._jsbsims.items():
                if k == key:
                    pass
                elif k[0] == key[0]:
                    sim.partners.append(s)
                else:
                    sim.enemies.append(s)

        self._tempsims = {}    # type: Dict[str, BaseSimulator]

    def add_temp_simulator(self, sim: BaseSimulator):
        self._tempsims[sim.uid] = sim

    def try_launch_missile(
        self,
        parent: AircraftSimulator,
        target: AircraftSimulator,
        uid: str,
        *,
        check_distance: bool = True,
        check_angle: bool = True,
        check_cooldown: bool = True,
    ) -> LaunchResult:
        result = self._weapon_system.try_launch(
            self,
            parent,
            target,
            uid,
            self.current_step,
            check_distance=check_distance,
            check_angle=check_angle,
            check_cooldown=check_cooldown,
        )
        if result.success and result.missile is not None:
            self.add_temp_simulator(result.missile)
        return result

    def launch_missile(self, parent: AircraftSimulator, target: AircraftSimulator, uid: str) -> BaseSimulator:
        """Force launch without validation (tests / scripted scenarios)."""
        missile = self._weapon_system.create_missile(parent, target, uid)
        self.add_temp_simulator(missile)
        return missile

    def reset(self) -> np.ndarray:
        """Resets the state of the environment and returns an initial observation.

        Returns:
            obs (np.ndarray): initial observation
        """
        # reset sim
        self.current_step = 0
        self._on_episode_reset()
        for sim in self._jsbsims.values():
            sim.reload()
        self._tempsims.clear()
        # reset task
        self.task.reset(self)
        self._step_info = {}
        obs = self.get_obs()
        return self._pack(obs)

    def step(self, action: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray, dict]:
        """Run one timestep of the environment's dynamics. When end of
        episode is reached, you are responsible for calling `reset()`
        to reset this environment's observation. Accepts an action and
        returns a tuple (observation, reward_visualize, done, info).

        Args:
            action (np.ndarray): the agents' actions, allow opponent's action input

        Returns:
            (tuple):
                obs: agents' observation of the current environment
                rewards: amount of rewards returned after previous actions
                dones: whether the episode has ended, in which case further step() calls are undefined
                info: auxiliary information
        """
        self.current_step += 1
        info = {"current_step": self.current_step}
        if hasattr(self, "_aircraft_catalog"):
            info["aircraft_catalog"] = self._aircraft_catalog
        unpacked_action = self._unpack(action)
        ctx = StepContext.from_env(self, unpacked_action, info)
        self._scheduler.run_physics_pipeline(self, ctx)
        info = ctx.info
        if hasattr(self, "_aircraft_catalog"):
            info["aircraft_catalog"] = self._aircraft_catalog
        self._step_info = info

        obs = self.get_obs()

        dones = {}
        for agent_id in self.agents.keys():
            done, info = self.task.get_termination(self, agent_id, info)
            dones[agent_id] = [done]

        rewards = {}
        for agent_id in self.agents.keys():
            reward, info = self.task.get_reward(self, agent_id, info)
            rewards[agent_id] = [reward]

        info = self._apply_effectiveness_tracking(ctx, dones, info)
        info = self._publish_cluster_snapshot(info)

        return self._pack(obs), self._pack(rewards), self._pack(dones), info

    def get_cluster_snapshot(self, info: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        """Unified data-plane JSON for visualization / UDP / acceptance demos."""
        from ..systems.cluster.snapshot import build_cluster_snapshot

        source = info if info is not None else getattr(self, "_step_info", None)
        return build_cluster_snapshot(self, source or {})

    def _publish_cluster_snapshot(self, info: Dict[str, Any]) -> Dict[str, Any]:
        combat = self.system_configs.get_combat()
        snapshot = self.get_cluster_snapshot(info)
        if bool(getattr(combat, "enable_cluster_snapshot", False)):
            info["cluster_snapshot"] = snapshot
        if bool(getattr(combat, "comm_udp_enabled", False)) and hasattr(self, "_perception_coordinator"):
            bridge = self._perception_coordinator._communication.get_udp_bridge()
            bridge.send_snapshot(
                step_index=int(snapshot.get("step", self.current_step)),
                comm_network=snapshot.get("comm_network") or {},
                comm_messages=snapshot.get("comm_messages"),
                cluster_snapshot=snapshot,
            )
        return info

    def _apply_effectiveness_tracking(self, ctx: StepContext, dones: Dict[str, Any], info: Dict[str, Any]) -> Dict[str, Any]:
        if self._effectiveness_tracker is None:
            return info
        events = self._scheduler.event_bus.drain()
        self._effectiveness_tracker.process_events(events)
        self._effectiveness_tracker.update_step(self, ctx)
        episode_done = any(dones[agent_id][0] for agent_id in dones)
        if not episode_done and self.current_step >= int(getattr(self, "max_steps", 0)):
            episode_done = True
        combat = self.system_configs.get_combat()
        report_interval = int(getattr(combat, "effectiveness_report_interval", 0))
        if episode_done or (report_interval > 0 and self.current_step % report_interval == 0):
            info["effectiveness"] = self._effectiveness_tracker.get_summary(
                self,
                episode_done=episode_done,
            )
        return info

    def get_system_status(self) -> Dict[str, Any]:
        """Compact snapshot of enabled subsystems (CAC-style debug API)."""
        combat = self.system_configs.get_combat()
        status: Dict[str, Any] = {
            "step": self.current_step,
            "scenario": self.config_name,
            "num_agents": len(self.agents),
            "features_enabled": {
                "sensor_system": bool(getattr(combat, "enable_sensor_system", False)),
                "sensor_fusion": bool(getattr(combat, "enable_sensor_fusion", True)),
                "communication": bool(getattr(combat, "enable_communication", False)),
                "comm_mesh": bool(getattr(combat, "enable_comm_mesh", True)),
                "comm_udp": bool(getattr(combat, "comm_udp_enabled", False)),
                "situation_awareness": bool(getattr(combat, "enable_situation_awareness", False)),
                "measurement_noise": bool(getattr(combat, "enable_measurement_noise", False)),
                "formation_system": bool(getattr(combat, "enable_formation_system", False)),
                "command_decision": bool(getattr(combat, "enable_command_decision", False)),
                "task_plan_output": bool(getattr(combat, "enable_task_plan_output", True)),
                "auto_command_execution": bool(getattr(combat, "enable_auto_command_execution", False)),
                "action_blender": bool(getattr(combat, "enable_action_blender", False)),
                "path_planning": bool(getattr(combat, "enable_path_planning", False)),
                "threat_assessment": bool(getattr(combat, "enable_threat_assessment", False)),
                "battlefield_assessment": bool(getattr(combat, "enable_battlefield_assessment", False)),
                "command_use_battlefield": bool(getattr(combat, "command_use_battlefield_assessment", False)),
                "effectiveness_eval": bool(getattr(combat, "enable_effectiveness_eval", False)),
                "cluster_snapshot": bool(getattr(combat, "enable_cluster_snapshot", False)),
                "fuel_termination": bool(getattr(combat, "enable_fuel_termination", False)),
            },
            "engagement_rule": getattr(combat, "engagement_rule", "WEAPONS_FREE"),
            "comm_max_range_m": float(getattr(combat, "comm_max_range_m", 200000.0)),
            "agents": {},
        }
        if hasattr(self, "_weapon_system"):
            status["remaining_missiles"] = self._weapon_system.get_remaining_missiles()
        for uid, agent in self.agents.items():
            agent_status: Dict[str, Any] = {"alive": bool(getattr(agent, "is_alive", True))}
            sensor_system = getattr(agent, "sensor_system", None)
            if sensor_system is not None:
                agent_status["radar_on"] = sensor_system.radar.is_on
            status["agents"][uid] = agent_status
        return status

    def get_obs(self):
        """Returns all agent observations in a list.

        NOTE: Agents should have access only to their local observations
        during decentralised execution.
        """
        return dict([(agent_id, self.task.get_obs(self, agent_id)) for agent_id in self.agents.keys()])

    def get_state(self):
        """Returns the global state.

        NOTE: This functon should not be used during decentralised execution.
        """
        state = np.hstack([self.task.get_obs(self, agent_id) for agent_id in self.agents.keys()])
        return dict([(agent_id, state.copy()) for agent_id in self.agents.keys()])

    def close(self):
        """Cleans up this environment's objects

        NOTE: Environments automatically close() when garbage collected or when the
        program exits.
        """
        for sim in self._jsbsims.values():
            sim.close()
        for sim in self._tempsims.values():
            sim.close()
        self._jsbsims.clear()
        self._tempsims.clear()

    def render(self, mode="txt", filepath='./JSBSimRecording.txt.acmi', tacview=None):
        """Renders the environment.

        The set of supported modes varies per environment. (And some

        environments do not support rendering at all.) By convention,

        if mode is:

        - human: print on the terminal
        - txt: output to txt.acmi files
        - real_time: realtime render with tacview by socket comm

        Note:

            Make sure that your class's metadata 'render.modes' key includes
              the list of supported modes. It's recommended to call super()
              in implementations to use the functionality of this method.
        :param mode: str, the mode to render with
        """
        if mode == "txt":
            if not self._create_records:
                with open(filepath, mode='w', encoding='utf-8-sig') as f:
                    f.write("FileType=text/acmi/tacview\n")
                    f.write("FileVersion=2.1\n")
                    f.write("0,ReferenceTime=2020-04-01T00:00:00Z\n")
                self._create_records = True
            with open(filepath, mode='a', encoding='utf-8-sig') as f:
                timestamp = self.current_step * self.time_interval
                f.write(f"#{timestamp:.2f}\n")
                for sim in self._jsbsims.values():
                    log_msg = sim.log()
                    if log_msg is not None:
                        f.write(log_msg + "\n")
                for sim in self._tempsims.values():
                    log_msg = sim.log()
                    if log_msg is not None:
                        f.write(log_msg + "\n")
        elif mode == "real_time":
            timestamp = self.current_step * self.time_interval
            data = [f"#{timestamp:.2f}\n"]
            for sim in self._jsbsims.values():
                log_msg = sim.log()
                if log_msg is not None:
                    data.append(log_msg + "\n")
        
            for sim in self._tempsims.values():
                log_msg = sim.log()
                if log_msg is not None:
                    data.append(log_msg + "\n")

            data_str = "".join(data)
            # send data to tacview
            tacview.send_data_to_client(data_str)
                

        else:
            raise NotImplementedError

    def seed(self, seed=None):
        """
        Sets the seed for this env's random number generator(s).
        Note:
            Some environments use multiple pseudorandom number generators.
            We want to capture all such seeds used in order to ensure that
            there aren't accidental correlations between multiple generators.
        Returns:
            list<bigint>: Returns the list of seeds used in this env's random
              number generators. The first value in the list should be the
              "main" seed, or the value which a reproducer should pass to
              'seed'. Often, the main seed equals the provided 'seed', but
              this won't be true if seed=None, for example.
        """
        self.np_random, seed = seeding.np_random(seed)
        return [seed]

    def _pack(self, data: Dict[str, Any]) -> np.ndarray:
        """Pack seperated key-value dict into grouped np.ndarray"""
        ego_data = np.array([data[uid] for uid in self.ego_ids])
        enm_data = np.array([data[uid] for uid in self.enm_ids])
        if enm_data.shape[0] > 0:
            data = np.concatenate((ego_data, enm_data))  # type: np.ndarray
        else:
            data = ego_data  # type: np.ndarray
        try:
            assert np.isnan(data).sum() == 0
        except AssertionError:
            import pdb
            pdb.set_trace()
        # only return data that belongs to RL agents
        return data[:self.num_agents, ...]

    def _unpack(self, data: np.ndarray) -> Dict[str, Any]:
        """Unpack grouped np.ndarray into seperated key-value dict"""
        assert isinstance(data, (np.ndarray, list, tuple)) and len(data) == self.num_agents
        # unpack data in the same order to packing process
        unpack_data = dict(zip((self.ego_ids + self.enm_ids)[:self.num_agents], data))
        # fill in None for other not-RL agents
        for agent_id in (self.ego_ids + self.enm_ids)[self.num_agents:]:
            unpack_data[agent_id] = None
        return unpack_data
