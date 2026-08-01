"""Track-strike L1 orchestration — patrol, identify, engage, RTB (red ego vs blue)."""

from __future__ import annotations

from typing import Any, Dict, Optional, Set, TYPE_CHECKING

import numpy as np

from ..decision_mode import requires_human_approval, uses_fixed_target_strike
from ..mission_lifecycle import (
    agent_rtb_sticky_capture,
    apply_rtb,
    mark_agent_rtb_home,
    capture_departure_points,
    mission_complete,
    rtb_progress,
)
from ..search_identify import SearchIdentifyTracker, blue_target_count, targets_required
from ..search_mission.orchestrator import SearchMissionOrchestrator
from ..search_patrol import PatrolGuidance
from ..types import ClusterDecisionMode, ClusterPhase

if TYPE_CHECKING:
    from ..coordinator import ClusterCoordinator


class TrackStrikeMissionOrchestrator:
    """Red-friendly track/strike lifecycle on SearchEnv + clustercontrol stack."""

    def __init__(self) -> None:
        self._patrol = PatrolGuidance()
        self._identify_tracker = SearchIdentifyTracker()
        self._search_bootstrap = SearchMissionOrchestrator()
        self._departure_points: Dict[str, Any] = {}
        self._targets_identified = 0
        self._targets_required = 1
        self._targets_tracked = 0
        self._engage_approved = False
        self._engage_pending_submitted = False
        self._mission_complete = False
        self._rtb_arrived: Set[str] = set()
        self._rtb_entered_step: Optional[int] = None
        self._track_assignments: Dict[str, str] = {}
        self._strike_assignments: Dict[str, str] = {}
        self._strike_applied = False
        self._detect_entered_step: Optional[int] = None
        self._frozen_target_positions: Dict[str, Dict[str, float]] = {}
        self._blue_roster: list[str] = []

    def approve_engage(self) -> None:
        self._engage_approved = True
        self._engage_pending_submitted = False

    def reset(self, env, coord: "ClusterCoordinator") -> None:
        self._departure_points = capture_departure_points(env)
        coord._departure_points = self._departure_points
        coord._departure_headings = dict(getattr(env, "_departure_headings", {}) or {})
        self._identify_tracker.reset(env)
        env._search_identify_tracker = self._identify_tracker
        self._search_bootstrap._ensure_patrol_routes(env)
        self._patrol.reset(env)
        self._blue_roster = [str(uid) for uid in (getattr(env, "enm_ids", []) or [])]
        self._targets_required = max(1, len(self._blue_roster) or blue_target_count(env))
        self._targets_identified = 0
        self._targets_tracked = 0
        self._engage_approved = False
        self._engage_pending_submitted = False
        self._mission_complete = False
        self._rtb_arrived.clear()
        self._rtb_entered_step = None
        self._track_assignments.clear()
        self._strike_assignments.clear()
        self._strike_applied = False
        self._detect_entered_step = None
        self._frozen_target_positions.clear()
        coord._phase = ClusterPhase.PATROL
        coord._phases_seen.add(ClusterPhase.PATROL.value)

    def _refresh_identify_state(self, env, ctx) -> None:
        self._targets_identified = self._identify_tracker.update(ctx.info, env)
        self._targets_tracked = self._identify_tracker.targets_tracked
        self._targets_required = targets_required(env)

    def _rtb_relaxed(self, ctx) -> bool:
        if self._rtb_entered_step is None:
            return False
        return (ctx.step_index - self._rtb_entered_step) >= 30

    def _rtb_prolonged(self, ctx) -> bool:
        if self._rtb_entered_step is None:
            return False
        return (ctx.step_index - self._rtb_entered_step) >= 90

    def pre_command(self, env, ctx, coord: "ClusterCoordinator", mode: ClusterDecisionMode) -> None:
        self._refresh_identify_state(env, ctx)

        if coord._phase == ClusterPhase.RTB:
            if self._rtb_entered_step is None:
                self._rtb_entered_step = ctx.step_index
            relaxed = self._rtb_relaxed(ctx)
            prolonged = self._rtb_prolonged(ctx)
            self._record_rtb_arrivals(env, relaxed=relaxed, prolonged=prolonged)
            self._prepare_rtb(env, coord)
            return

        if coord._phase in (ClusterPhase.PATROL, ClusterPhase.TAKEOFF):
            self._patrol.apply(env)
            from ..search_sensor_boundary import apply_search_sensor_boundary_to_ego

            apply_search_sensor_boundary_to_ego(env)
        elif coord._phase == ClusterPhase.DETECT:
            self._capture_open_loop_targets(env, mode)
            self._apply_track_guidance(env, mode)
        elif coord._phase == ClusterPhase.ENGAGE and self._engage_allowed(mode):
            self.apply_pre_strike(env, coord, mode)

    def post_command(self, env, ctx, mode: ClusterDecisionMode, coord: "ClusterCoordinator") -> None:
        self._refresh_identify_state(env, ctx)
        self._advance_phases(env, ctx, mode, coord)
        # Sync lifecycle flags even when _advance_phases returns early (RTB/COMPLETE).
        # SessionRunner stops only on cluster_mission_complete ← coord._mission_complete.
        coord._targets_identified = self._targets_identified
        coord._objectives_met = bool(
            self._targets_identified >= min(1, self._targets_required) or self._mission_complete
        )
        coord._mission_complete = self._mission_complete
        self._publish_progress(env, ctx, coord)
        from ..search_orchestration_viz import build_search_orchestration

        ctx.info["cluster_orchestration"] = build_search_orchestration(
            env,
            self._patrol,
            departure_points=self._departure_points,
        )
        dep_snapshot = {}
        for uid, pt in self._departure_points.items():
            arr = pt.tolist() if hasattr(pt, "tolist") else list(pt)
            dep_snapshot[str(uid)] = arr
        if dep_snapshot:
            ctx.info["departure_points"] = dep_snapshot
        pending = coord.command_gate.list_pending()
        if pending:
            ctx.info["cluster_pending_commands"] = pending

    def apply_pre_strike(self, env, coord: "ClusterCoordinator", mode: ClusterDecisionMode) -> None:
        if coord._phase == ClusterPhase.ENGAGE and self._engage_allowed(mode):
            self._apply_strike_assignments(env, coord, mode)

    def _capture_open_loop_targets(self, env, mode: ClusterDecisionMode) -> None:
        if not uses_fixed_target_strike(mode):
            return
        for uid in self._identify_tracker.identified_uids:
            target = env.agents.get(uid)
            if target is None or not target.is_alive or uid in self._frozen_target_positions:
                continue
            try:
                lon, lat, alt = [float(v) for v in target.get_geodetic()]
            except Exception:
                pos = target.get_position()
                if pos is None or len(pos) < 3:
                    continue
                lon, lat, alt = float(pos[0]), float(pos[1]), float(pos[2])
            self._frozen_target_positions[str(uid)] = {"lat": lat, "lon": lon, "alt": alt}

    def _engage_allowed(self, mode: ClusterDecisionMode) -> bool:
        if requires_human_approval(mode):
            return self._engage_approved
        return True

    def _min_patrol_steps(self, env) -> int:
        mg = getattr(getattr(env, "config", None), "mission_geometry", None) or {}
        patrol_cfg = mg.get("patrol") if isinstance(mg, dict) else {}
        return max(0, int((patrol_cfg or {}).get("min_patrol_steps", 150)))

    def _min_detect_steps(self, env) -> int:
        mg = getattr(getattr(env, "config", None), "mission_geometry", None) or {}
        identify_cfg = mg.get("identify") if isinstance(mg, dict) else {}
        return max(5, int((identify_cfg or {}).get("min_detect_steps", 10)))

    def _should_enter_detect(self, env, ctx, coord: "ClusterCoordinator") -> bool:
        if coord._phase not in (ClusterPhase.PATROL, ClusterPhase.TAKEOFF):
            return False
        return self._targets_identified > 0

    def _enter_detect_phase(self, env, ctx, coord: "ClusterCoordinator") -> None:
        coord._phase = ClusterPhase.DETECT
        coord._phases_seen.add(ClusterPhase.DETECT.value)
        setattr(env, "_cluster_phase", ClusterPhase.DETECT.value)
        if self._detect_entered_step is None:
            self._detect_entered_step = ctx.step_index
        ctx.info.setdefault("cluster_events", []).append(
            {"type": "auto_detect", "step": ctx.step_index}
        )

    def _advance_phases(
        self,
        env,
        ctx,
        mode: ClusterDecisionMode,
        coord: "ClusterCoordinator",
    ) -> None:
        if coord._phase == ClusterPhase.COMPLETE:
            return

        if coord._phase == ClusterPhase.RTB:
            if self._rtb_entered_step is None:
                self._rtb_entered_step = ctx.step_index
            relaxed = self._rtb_relaxed(ctx)
            prolonged = self._rtb_prolonged(ctx)
            self._record_rtb_arrivals(env, relaxed=relaxed, prolonged=prolonged)
            ctx.info["cluster_rtb_progress"] = rtb_progress(
                env,
                self._departure_points,
                arrived_uids=self._rtb_arrived,
                relaxed=relaxed,
                prolonged=prolonged,
            )
            self._prepare_rtb(env, coord)
            if mission_complete(
                env,
                self._departure_points,
                arrived_uids=self._rtb_arrived,
                relaxed=relaxed,
                prolonged=prolonged,
            ):
                self._mission_complete = True
                coord._mission_complete = True
                coord._objectives_met = True
                coord._phase = ClusterPhase.COMPLETE
                coord._phases_seen.add(ClusterPhase.COMPLETE.value)
                ctx.info["cluster_rtb_progress"] = 1.0
                ctx.info["cluster_mission_complete"] = True
                setattr(env, "_cluster_phase", ClusterPhase.COMPLETE.value)
            return

        alive_blue = self._alive_blue_count(env)
        if coord._phase == ClusterPhase.ENGAGE and alive_blue == 0 and self._targets_identified > 0:
            if self._rtb_entered_step is None:
                self._rtb_entered_step = ctx.step_index
            coord._phase = ClusterPhase.RTB
            coord._phases_seen.add(ClusterPhase.RTB.value)
            self._prepare_rtb(env, coord)
            ctx.info.setdefault("cluster_events", []).append(
                {"type": "auto_rtb", "reason": "targets_destroyed", "step": ctx.step_index}
            )
            return

        if coord._phase == ClusterPhase.TAKEOFF and ctx.step_index > 5:
            coord._phase = ClusterPhase.PATROL
            coord._phases_seen.add(ClusterPhase.PATROL.value)

        if self._should_enter_detect(env, ctx, coord):
            self._enter_detect_phase(env, ctx, coord)
            self._capture_open_loop_targets(env, mode)

        if coord._phase == ClusterPhase.DETECT:
            self._capture_open_loop_targets(env, mode)
            self._apply_track_guidance(env, mode)

        if coord._phase == ClusterPhase.DETECT and self._targets_identified >= min(1, self._targets_required):
            detect_ready = (
                self._detect_entered_step is not None
                and ctx.step_index - self._detect_entered_step >= self._min_detect_steps(env)
            )
            if detect_ready:
                if requires_human_approval(mode) and not self._engage_approved:
                    if not self._engage_pending_submitted:
                        coord.command_gate.submit(
                            "engage",
                            {
                                "command": "strike",
                                "targets_identified": self._targets_identified,
                                "identified_uids": sorted(self._identify_tracker.identified_uids),
                            },
                        )
                        self._engage_pending_submitted = True
                    ctx.info["cluster_restrike_pending"] = False
                else:
                    coord._phase = ClusterPhase.ENGAGE
                    coord._phases_seen.add(ClusterPhase.ENGAGE.value)
                    setattr(env, "_cluster_phase", ClusterPhase.ENGAGE.value)
                    self._strike_applied = False
                    ctx.info.setdefault("cluster_events", []).append(
                        {"type": "auto_engage", "step": ctx.step_index}
                    )
                    if self._engage_allowed(mode):
                        self.apply_pre_strike(env, coord, mode)

        coord._objectives_met = self._targets_identified >= min(1, self._targets_required)
        coord._mission_complete = self._mission_complete

    def _alive_ego_ids(self, env) -> list[str]:
        return [
            str(uid)
            for uid in (getattr(env, "ego_ids", []) or [])
            if uid in env.agents and env.agents[uid].is_alive
        ]

    def _alive_blue_ids(self, env) -> list[str]:
        return [
            str(uid)
            for uid in (getattr(env, "enm_ids", []) or [])
            if uid in env.agents and env.agents[uid].is_alive
        ]

    def _prune_dead_assignments(self, env, assignments: Dict[str, str]) -> None:
        for ego_uid in list(assignments.keys()):
            target_uid = assignments[ego_uid]
            agent = env.agents.get(ego_uid)
            target = env.agents.get(target_uid)
            if agent is None or not agent.is_alive or target is None or not target.is_alive:
                del assignments[ego_uid]

    def _assign_new_track_pairs(
        self,
        env,
        *,
        identified: list[str],
        ego_ids: list[str],
    ) -> None:
        if not identified or not ego_ids:
            return
        unassigned = [uid for uid in ego_ids if uid not in self._track_assignments]
        if not unassigned:
            return
        assigned_targets = set(self._track_assignments.values())
        available = [uid for uid in identified if uid in env.agents and env.agents[uid].is_alive]
        if not available:
            return
        for idx, ego_uid in enumerate(unassigned):
            preferred = available[idx % len(available)]
            if preferred not in assigned_targets or len(available) == 1:
                self._track_assignments[ego_uid] = preferred
                assigned_targets.add(preferred)
                continue
            for candidate in available:
                if candidate not in assigned_targets:
                    self._track_assignments[ego_uid] = candidate
                    assigned_targets.add(candidate)
                    break
            else:
                self._track_assignments[ego_uid] = preferred

    def _target_waypoint_neu(self, env, agent, target_uid: str, mode: ClusterDecisionMode):
        from envs.JSBSim.systems.command.tracking_modes import compute_lead_pursuit_waypoint

        target = env.agents.get(target_uid)
        if target is None or not target.is_alive:
            return None
        if uses_fixed_target_strike(mode):
            frozen = self._frozen_target_positions.get(str(target_uid))
            if frozen is not None:
                from envs.JSBSim.utils.utils import LLA2NEU

                bfc = getattr(getattr(env, "config", None), "battle_field_center", None) or [120.0, 60.0, 0.0]
                lon0 = float(bfc[0])
                lat0 = float(bfc[1])
                alt0 = float(bfc[2] if isinstance(bfc, (list, tuple)) and len(bfc) > 2 else 0.0)
                return np.asarray(
                    LLA2NEU(float(frozen["lon"]), float(frozen["lat"]), float(frozen["alt"]), lon0, lat0, alt0),
                    dtype=float,
                )
        return compute_lead_pursuit_waypoint(agent, target)

    def _apply_agent_track(self, env, ego_uid: str, target_uid: str, mode: ClusterDecisionMode) -> None:
        from envs.JSBSim.systems.command.task_assignment import AssignedTask

        agent = env.agents.get(ego_uid)
        target = env.agents.get(target_uid)
        if agent is None or not agent.is_alive or target is None or not target.is_alive:
            return
        waypoint = self._target_waypoint_neu(env, agent, target_uid, mode)
        if waypoint is None:
            return
        agent.assigned_task = AssignedTask.TRACK
        agent.assigned_target_id = target_uid
        agent.assigned_target = target
        agent.command_tracking_mode = "fixed_waypoint" if uses_fixed_target_strike(mode) else "proportional_nav"
        agent.mission_waypoint = waypoint

    def _apply_track_guidance(self, env, mode: ClusterDecisionMode) -> None:
        identified = [
            uid
            for uid in self._identify_tracker.identified_uids
            if uid in env.agents and env.agents[uid].is_alive
        ]
        if not identified:
            return
        ego_ids = self._alive_ego_ids(env)
        self._prune_dead_assignments(env, self._track_assignments)
        self._assign_new_track_pairs(env, identified=identified, ego_ids=ego_ids)
        for ego_uid, target_uid in self._track_assignments.items():
            self._apply_agent_track(env, ego_uid, target_uid, mode)

    def _apply_strike_assignments(self, env, coord: "ClusterCoordinator", mode: ClusterDecisionMode) -> None:
        from envs.JSBSim.systems.command.engagement import EngagementRule, set_agent_engagement_rule
        from envs.JSBSim.systems.command.task_assignment import AssignedTask

        ego_ids = self._alive_ego_ids(env)
        alive_blue = self._alive_blue_ids(env)
        if not ego_ids or not alive_blue:
            return

        self._prune_dead_assignments(env, self._track_assignments)
        self._prune_dead_assignments(env, self._strike_assignments)

        if not self._strike_assignments:
            if self._track_assignments:
                self._strike_assignments = dict(self._track_assignments)
            else:
                identified = [
                    uid
                    for uid in self._identify_tracker.identified_uids
                    if uid in env.agents and env.agents[uid].is_alive
                ]
                self._assign_new_track_pairs(env, identified=identified or alive_blue, ego_ids=ego_ids)
                self._strike_assignments = dict(self._track_assignments)

        unassigned_egos = [uid for uid in ego_ids if uid not in self._strike_assignments]
        if unassigned_egos:
            assigned_targets = set(self._strike_assignments.values())
            for idx, ego_uid in enumerate(unassigned_egos):
                candidates = [uid for uid in alive_blue if uid not in assigned_targets]
                pool = candidates or alive_blue
                target_uid = pool[idx % len(pool)]
                self._strike_assignments[ego_uid] = target_uid
                assigned_targets.add(target_uid)

        for ego_uid, target_uid in self._strike_assignments.items():
            agent = env.agents.get(ego_uid)
            target = env.agents.get(target_uid)
            if agent is None or not agent.is_alive or target is None or not target.is_alive:
                continue
            from envs.JSBSim.systems.command.tracking_modes import (
                active_outbound_missile,
                compute_post_launch_breakaway_waypoint,
            )

            agent.assigned_task = AssignedTask.ATTACK
            agent.assigned_target_id = target_uid
            agent.assigned_target = target
            outbound = active_outbound_missile(agent, target)
            if outbound is not None:
                agent.command_tracking_mode = "preset_route"
                agent.mission_waypoint = compute_post_launch_breakaway_waypoint(agent, target)
            else:
                waypoint = self._target_waypoint_neu(env, agent, target_uid, mode)
                if waypoint is None:
                    continue
                agent.command_tracking_mode = "fixed_waypoint" if uses_fixed_target_strike(mode) else "proportional_nav"
                agent.mission_waypoint = waypoint
            set_agent_engagement_rule(agent, EngagementRule.WEAPONS_FREE)

        self._strike_applied = True
        coord._phase = ClusterPhase.ENGAGE
        setattr(env, "_cluster_phase", ClusterPhase.ENGAGE.value)

    def _alive_blue_count(self, env) -> int:
        return len(self._alive_blue_ids(env))

    def _strike_bda(self, env) -> Dict[str, Any]:
        """BDA for Web progress: total / destroyed / alive (sticky roster)."""
        roster = list(self._blue_roster) or [str(uid) for uid in (getattr(env, "enm_ids", []) or [])]
        alive_ids = self._alive_blue_ids(env)
        alive_set = set(alive_ids)
        if roster:
            destroyed_ids = [uid for uid in roster if uid not in alive_set]
            # Keep late-spawned blues that weren't on the initial roster.
            for uid in alive_ids:
                if uid not in roster:
                    roster.append(uid)
        else:
            destroyed_ids = []
        total = max(len(roster), int(self._targets_required or 0), len(alive_ids) + len(destroyed_ids))
        alive_n = len(alive_ids)
        destroyed_n = max(0, total - alive_n) if total else len(destroyed_ids)
        return {
            "targets_total": total,
            "targets_alive": alive_n,
            "targets_destroyed": destroyed_n,
            "destroyed_ids": destroyed_ids,
            "alive_ids": alive_ids,
            "mission_complete": total > 0 and alive_n == 0,
        }

    def _prepare_rtb(self, env, coord: "ClusterCoordinator") -> None:
        """Targets destroyed → each ego homes to its own departure point. No formation reform."""
        if coord._formation is not None:
            transient = getattr(coord._formation, "_transient", None)
            if isinstance(transient, list):
                transient.clear()
        self._patrol._gap_targets.clear()
        self._search_bootstrap._configure_rtb_guidance(env)
        apply_rtb(env, self._departure_points, arrived_uids=self._rtb_arrived)
        coord._phase = ClusterPhase.RTB
        setattr(env, "_cluster_phase", ClusterPhase.RTB.value)
        if self._rtb_entered_step is not None:
            setattr(env, "_rtb_entered_step", self._rtb_entered_step)

    def _record_rtb_arrivals(self, env, *, relaxed: bool = False, prolonged: bool = False) -> None:
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is None or not agent.is_alive:
                continue
            if agent_rtb_sticky_capture(
                env, self._departure_points, agent, relaxed=relaxed, prolonged=prolonged
            ):
                self._rtb_arrived.add(str(uid))
                mark_agent_rtb_home(agent, self._departure_points)

    def _publish_progress(self, env, ctx, coord: "ClusterCoordinator") -> None:
        rtb = float(ctx.info.get("cluster_rtb_progress", 0.0) or 0.0)
        bda = self._strike_bda(env)
        ctx.info["cluster_mission_progress"] = {
            "strike": {
                "enabled": True,
                "phase": coord._phase.value,
                "targets_tracked": self._targets_tracked,
                "targets_identified": self._targets_identified,
                "targets_required": self._targets_required,
                "targets_total": bda["targets_total"],
                "targets_alive": bda["targets_alive"],
                "targets_destroyed": bda["targets_destroyed"],
                "destroyed_ids": bda["destroyed_ids"],
                "alive_ids": bda["alive_ids"],
                "mission_complete": bda["mission_complete"],
                "assignments": dict(self._strike_assignments or self._track_assignments),
                "track_assignments": dict(self._track_assignments),
                "engage_approved": self._engage_approved,
            },
            "targets_identified": self._targets_identified,
            "targets_required": self._targets_required,
            "objectives_met": coord._objectives_met or bda["mission_complete"],
            "rtb_progress": rtb,
            "mission_complete": self._mission_complete,
        }
        ctx.info["cluster_targets_required"] = self._targets_required
        ctx.info["cluster_targets_tracked"] = self._targets_tracked
        ctx.info["cluster_identified_target_uids"] = sorted(self._identify_tracker.identified_uids)
