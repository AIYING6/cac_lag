"""Geometry and safety checks shared by all avoidance planners."""

from __future__ import annotations

from typing import Iterable, List, Sequence, Tuple

import numpy as np

from .models import CylindricalThreatZone


def wrap_pi(angle: float) -> float:
    return float((float(angle) + np.pi) % (2.0 * np.pi) - np.pi)


def polyline_length(points: Sequence[np.ndarray]) -> float:
    if len(points) < 2:
        return 0.0
    return float(sum(np.linalg.norm(np.asarray(points[i]) - np.asarray(points[i - 1])) for i in range(1, len(points))))


def segment_samples(p1: np.ndarray, p2: np.ndarray, spacing_m: float = 200.0) -> List[np.ndarray]:
    a = np.asarray(p1, dtype=float)
    b = np.asarray(p2, dtype=float)
    distance = float(np.linalg.norm(b - a))
    count = max(int(np.ceil(distance / max(float(spacing_m), 1.0))), 1)
    return [(1.0 - t) * a + t * b for t in np.linspace(0.0, 1.0, count + 1)]


def segment_is_safe(
    p1: np.ndarray,
    p2: np.ndarray,
    zones: Sequence[CylindricalThreatZone],
    margin_m: float,
    *,
    sample_spacing_m: float = 150.0,
) -> bool:
    for point in segment_samples(p1, p2, sample_spacing_m):
        if any(zone.contains(point, margin_m) for zone in zones):
            return False
    return True


def path_is_safe(
    points: Sequence[np.ndarray],
    zones: Sequence[CylindricalThreatZone],
    margin_m: float,
    *,
    sample_spacing_m: float = 150.0,
) -> bool:
    if len(points) < 2:
        return False
    return all(
        segment_is_safe(points[i - 1], points[i], zones, margin_m, sample_spacing_m=sample_spacing_m)
        for i in range(1, len(points))
    )


def min_path_clearance_m(
    points: Sequence[np.ndarray],
    zones: Sequence[CylindricalThreatZone],
    margin_m: float,
) -> float:
    if not zones:
        return float("inf")
    clearance = float("inf")
    for i in range(1, len(points)):
        for point in segment_samples(points[i - 1], points[i], 150.0):
            for zone in zones:
                clearance = min(clearance, zone.clearance_m(point, margin_m))
    return clearance


def path_threat_exposure(
    points: Sequence[np.ndarray],
    zones: Sequence[CylindricalThreatZone],
    margin_m: float,
) -> float:
    if len(points) < 2 or not zones:
        return 0.0
    exposed_length = 0.0
    total_length = 0.0
    for i in range(1, len(points)):
        samples = segment_samples(points[i - 1], points[i], 200.0)
        segment_length = float(np.linalg.norm(np.asarray(points[i]) - np.asarray(points[i - 1])))
        total_length += segment_length
        if not samples:
            continue
        local = 0.0
        for point in samples:
            risk = 0.0
            for zone in zones:
                clearance = zone.clearance_m(point, margin_m)
                if clearance <= 0.0:
                    risk = max(risk, zone.threat_level)
                elif clearance < max(zone.radius_m, 1.0):
                    risk = max(risk, zone.threat_level * (1.0 - clearance / max(zone.radius_m, 1.0)))
            local += risk
        exposed_length += segment_length * local / len(samples)
    return float(np.clip(exposed_length / max(total_length, 1.0), 0.0, 1.0))


def shortcut_smooth(
    points: Sequence[np.ndarray],
    zones: Sequence[CylindricalThreatZone],
    margin_m: float,
) -> List[np.ndarray]:
    """Remove unnecessary vertices without introducing a threat intersection."""
    if len(points) <= 2:
        return [np.asarray(point, dtype=float).copy() for point in points]
    result = [np.asarray(points[0], dtype=float).copy()]
    index = 0
    while index < len(points) - 1:
        chosen = index + 1
        for candidate in range(len(points) - 1, index + 1, -1):
            if segment_is_safe(points[index], points[candidate], zones, margin_m):
                chosen = candidate
                break
        result.append(np.asarray(points[chosen], dtype=float).copy())
        index = chosen
    return result


def interpolate_altitude(points_2d: Sequence[np.ndarray], start_alt_m: float, goal_alt_m: float) -> List[np.ndarray]:
    if not points_2d:
        return []
    planar = [np.asarray(point, dtype=float)[:2] for point in points_2d]
    segment_lengths = [float(np.linalg.norm(planar[i] - planar[i - 1])) for i in range(1, len(planar))]
    total = max(sum(segment_lengths), 1.0)
    out: List[np.ndarray] = []
    travelled = 0.0
    for i, point in enumerate(planar):
        if i > 0:
            travelled += segment_lengths[i - 1]
        ratio = travelled / total
        altitude = (1.0 - ratio) * float(start_alt_m) + ratio * float(goal_alt_m)
        out.append(np.array([float(point[0]), float(point[1]), altitude], dtype=float))
    return out


def validate_vertical_rates(
    points: Sequence[np.ndarray],
    cruise_speed_mps: float,
    max_climb_rate_mps: float,
    max_descent_rate_mps: float,
) -> bool:
    for i in range(1, len(points)):
        p1 = np.asarray(points[i - 1], dtype=float)
        p2 = np.asarray(points[i], dtype=float)
        horizontal = float(np.linalg.norm(p2[:2] - p1[:2]))
        dt = horizontal / max(float(cruise_speed_mps), 1.0)
        if dt <= 1.0e-6:
            continue
        rate = float((p2[2] - p1[2]) / dt)
        if rate > float(max_climb_rate_mps) + 1.0e-6:
            return False
        if rate < -float(max_descent_rate_mps) - 1.0e-6:
            return False
    return True


def project_onto_polyline(position: np.ndarray, points: Sequence[np.ndarray]) -> Tuple[float, int, np.ndarray]:
    """Return arc length, segment index and projected point nearest to position."""
    pos = np.asarray(position, dtype=float)
    if len(points) < 2:
        return 0.0, 0, np.asarray(points[0], dtype=float).copy()
    best_distance = float("inf")
    best_s = 0.0
    best_index = 0
    best_point = np.asarray(points[0], dtype=float).copy()
    cumulative = 0.0
    for index in range(len(points) - 1):
        a = np.asarray(points[index], dtype=float)
        b = np.asarray(points[index + 1], dtype=float)
        ab = b - a
        length_sq = float(np.dot(ab, ab))
        if length_sq <= 1.0e-9:
            continue
        t = float(np.clip(np.dot(pos - a, ab) / length_sq, 0.0, 1.0))
        projection = a + t * ab
        distance = float(np.linalg.norm(pos - projection))
        segment_length = float(np.sqrt(length_sq))
        if distance < best_distance:
            best_distance = distance
            best_s = cumulative + t * segment_length
            best_index = index
            best_point = projection
        cumulative += segment_length
    return best_s, best_index, best_point


def point_at_arc_length(points: Sequence[np.ndarray], arc_length_m: float) -> Tuple[np.ndarray, np.ndarray]:
    """Return point and unit horizontal tangent at an arc length."""
    if len(points) < 2:
        point = np.asarray(points[0], dtype=float).copy()
        return point, np.array([1.0, 0.0, 0.0], dtype=float)
    remaining = max(float(arc_length_m), 0.0)
    for index in range(len(points) - 1):
        a = np.asarray(points[index], dtype=float)
        b = np.asarray(points[index + 1], dtype=float)
        delta = b - a
        length = float(np.linalg.norm(delta))
        if length < 1.0e-9:
            continue
        if remaining <= length:
            point = a + delta * (remaining / length)
            tangent = delta / length
            horizontal = float(np.linalg.norm(tangent[:2]))
            if horizontal > 1.0e-9:
                tangent[:2] /= horizontal
            return point, tangent
        remaining -= length
    a = np.asarray(points[-2], dtype=float)
    b = np.asarray(points[-1], dtype=float)
    delta = b - a
    length = max(float(np.linalg.norm(delta)), 1.0)
    return b.copy(), delta / length


def formation_slot_offset(index: int, formation_type: str, spacing_m: float) -> np.ndarray:
    """Return body-frame [forward, right, up] offset for a deterministic fleet slot."""
    if index <= 0:
        return np.zeros(3, dtype=float)
    wing = index - 1
    side = -1.0 if wing % 2 == 0 else 1.0
    rank = wing // 2 + 1
    spacing = max(float(spacing_m), 1.0)
    key = str(formation_type or "wedge").lower()
    if key == "line":
        return np.array([0.0, side * rank * spacing, 0.0])
    if key == "column":
        return np.array([-index * spacing, 0.0, 0.0])
    if key in {"echelon", "echelon_right"}:
        return np.array([-index * spacing, index * spacing, 0.0])
    if key == "echelon_left":
        return np.array([-index * spacing, -index * spacing, 0.0])
    if key == "diamond":
        slots = [
            np.array([-spacing, -spacing, 0.0]),
            np.array([-spacing, spacing, 0.0]),
            np.array([-2.0 * spacing, 0.0, 0.0]),
        ]
        if wing < len(slots):
            return slots[wing]
    return np.array([-rank * spacing, side * rank * spacing, 0.0])


def apply_body_offset(center: np.ndarray, tangent: np.ndarray, offset: np.ndarray) -> np.ndarray:
    center = np.asarray(center, dtype=float).copy()
    tangent = np.asarray(tangent, dtype=float)
    offset = np.asarray(offset, dtype=float)
    horizontal = tangent[:2]
    norm = float(np.linalg.norm(horizontal))
    if norm < 1.0e-9:
        horizontal = np.array([1.0, 0.0], dtype=float)
    else:
        horizontal = horizontal / norm
    right = np.array([-horizontal[1], horizontal[0]], dtype=float)
    center[:2] += horizontal * float(offset[0]) + right * float(offset[1])
    center[2] += float(offset[2])
    return center
