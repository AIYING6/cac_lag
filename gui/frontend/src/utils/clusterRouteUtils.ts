import type { PatrolWaypoint } from '@/types/clusterControl';
import {
  buildDefaultPatrolWaypointsFromBbox,
  isValidOperationalBbox,
  type OperationalBbox,
} from './operationalBboxUtils';

export type RouteEndpoint = { lat: number; lon: number };

export function roleForPatrolIndex(
  index: number,
  total: number,
): 'start' | 'via' | 'end' {
  if (total <= 1) return 'start';
  if (index === 0) return 'start';
  if (index === total - 1) return 'end';
  return 'via';
}

export function annotatePatrolWaypointRoles(waypoints: PatrolWaypoint[]): PatrolWaypoint[] {
  return waypoints.map((waypoint, index, arr) => ({
    ...waypoint,
    role: roleForPatrolIndex(index, arr.length),
  }));
}

export function defaultPatrolWaypointsFromBbox(bbox: OperationalBbox): PatrolWaypoint[] {
  return annotatePatrolWaypointRoles(
    buildDefaultPatrolWaypointsFromBbox(bbox).map((point, index) => ({
      id: `route-default-${index}`,
      lat: point.lat,
      lon: point.lon,
    })),
  );
}

function randomInRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function roundCoord(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

export type GenerateRandomPatrolRouteOptions = {
  minCount?: number;
  maxCount?: number;
};

/** 在作战范围内随机生成 2–4 个巡逻点，按经度排序形成航线 */
export function generateRandomPatrolRoute(
  bbox: OperationalBbox,
  options: GenerateRandomPatrolRouteOptions = {},
): PatrolWaypoint[] {
  if (!isValidOperationalBbox(bbox)) return [];

  const minCount = Math.max(2, options.minCount ?? 2);
  const maxCount = Math.max(minCount, options.maxCount ?? 4);
  const count = minCount + Math.floor(Math.random() * (maxCount - minCount + 1));

  const latSpan = bbox.maxLat - bbox.minLat;
  const lonSpan = bbox.maxLon - bbox.minLon;
  const insetLat = latSpan * 0.18;
  const insetLon = lonSpan * 0.18;
  const inner = {
    minLat: bbox.minLat + insetLat,
    maxLat: bbox.maxLat - insetLat,
    minLon: bbox.minLon + insetLon,
    maxLon: bbox.maxLon - insetLon,
  };
  if (!isValidOperationalBbox(inner)) return defaultPatrolWaypointsFromBbox(bbox);

  const points: PatrolWaypoint[] = Array.from({ length: count }, (_, index) => ({
    id: `route-rand-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 5)}`,
    lat: roundCoord(randomInRange(inner.minLat, inner.maxLat)),
    lon: roundCoord(randomInRange(inner.minLon, inner.maxLon)),
  }));
  points.sort((a, b) => a.lon - b.lon || a.lat - b.lat);
  return annotatePatrolWaypointRoles(points);
}

export function resolveClusterPatrolWaypoints(
  bbox: OperationalBbox | null | undefined,
  manualWaypoints?: PatrolWaypoint[] | null,
): PatrolWaypoint[] {
  if (manualWaypoints && manualWaypoints.length > 0) {
    return annotatePatrolWaypointRoles(manualWaypoints);
  }
  if (isValidOperationalBbox(bbox)) {
    return defaultPatrolWaypointsFromBbox(bbox);
  }
  return [];
}

export function routeStartFromWaypoints(waypoints: PatrolWaypoint[]): RouteEndpoint | null {
  if (waypoints.length === 0) return null;
  return { lat: waypoints[0].lat, lon: waypoints[0].lon };
}

export function routeEndFromWaypoints(waypoints: PatrolWaypoint[]): RouteEndpoint | null {
  if (waypoints.length === 0) return null;
  const last = waypoints[waypoints.length - 1];
  return { lat: last.lat, lon: last.lon };
}

export function formatRouteEndpoint(point: RouteEndpoint | null | undefined): string {
  if (!point) return '未设置';
  return `${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}`;
}

export function patrolCorridorPoints(waypoints: PatrolWaypoint[]): Array<{ lat: number; lon: number }> {
  return waypoints.map(({ lat, lon }) => ({ lat, lon }));
}

export function patrolPointShortLabel(index: number, total: number): string {
  if (total <= 1) return '起';
  if (index === 0) return '起';
  if (index === total - 1) return '终';
  return String(index);
}

export function patrolPointLabel(index: number, total: number): string {
  if (total <= 1) return '起点';
  if (index === 0) return '起点';
  if (index === total - 1) return '终点';
  return `途经 ${index}`;
}
