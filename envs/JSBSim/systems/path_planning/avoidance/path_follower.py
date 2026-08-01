"""Look-ahead path following without directly modifying aircraft position."""

from __future__ import annotations

from typing import Dict, List, Sequence

import numpy as np

from .geometry import (
    apply_body_offset,
    formation_slot_offset,
    point_at_arc_length,
    polyline_length,
    project_onto_polyline,
)


class ClusterPathFollower:
    def __init__(self, *, lookahead_time_s: float = 6.0, min_lookahead_m: float = 700.0, max_lookahead_m: float = 3000.0) -> None:
        self.lookahead_time_s = max(float(lookahead_time_s), 0.5)
        self.min_lookahead_m = max(float(min_lookahead_m), 50.0)
        self.max_lookahead_m = max(float(max_lookahead_m), self.min_lookahead_m)
        self._last_targets: Dict[str, np.ndarray] = {}

    def reset(self) -> None:
        self._last_targets.clear()

    def update(
        self,
        env,
        path_points: Sequence[np.ndarray],
        *,
        formation_type: str,
        spacing_m: float,
    ) -> Dict[str, List[float]]:
        alive = []
        for uid in getattr(env, "ego_ids", []) or []:
            agent = env.agents.get(uid)
            if agent is not None and getattr(agent, "is_alive", True):
                alive.append((str(uid), agent))
        alive.sort(key=lambda item: item[0])
        if not alive or len(path_points) < 2:
            return {}

        leader_uid, leader = alive[0]
        leader_pos = np.asarray(leader.get_position(), dtype=float)
        leader_vel = np.asarray(leader.get_velocity(), dtype=float)
        speed = max(float(np.linalg.norm(leader_vel[:2])), 80.0)
        lookahead = float(np.clip(speed * self.lookahead_time_s, self.min_lookahead_m, self.max_lookahead_m))
        progress, _, _ = project_onto_polyline(leader_pos, path_points)
        path_length = polyline_length(path_points)
        center_target, tangent = point_at_arc_length(path_points, min(progress + lookahead, path_length))

        targets: Dict[str, List[float]] = {}
        for index, (uid, agent) in enumerate(alive):
            offset = formation_slot_offset(index, formation_type, spacing_m)
            target = apply_body_offset(center_target, tangent, offset)
            agent.mission_waypoint = target.copy()
            agent._force_polyline_track = False
            agent._avoidance_path_target = target.copy()
            self._last_targets[uid] = target.copy()
            targets[uid] = target.tolist()
        return targets

    @property
    def last_targets(self) -> Dict[str, np.ndarray]:
        return {uid: point.copy() for uid, point in self._last_targets.items()}
