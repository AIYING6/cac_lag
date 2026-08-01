import type { ThreatZone, ThreatZoneType } from '@/types/battlefield';
import {
  buildDefaultPatrolWaypointsFromBbox,
  isValidOperationalBbox,
  type OperationalBbox,
} from './operationalBboxUtils';

const EARTH_RADIUS_M = 6371000;
export const CLUSTER_DEFAULT_THREAT_ZONE_RADIUS_M = 100;

const DEFAULT_RADIUS_M = CLUSTER_DEFAULT_THREAT_ZONE_RADIUS_M;
const ZONE_TYPES: ThreatZoneType[] = ['sam', 'radar'];

export type GenerateRandomThreatZonesOptions = {
  count?: number;
  minCount?: number;
  maxCount?: number;
  radiusM?: number;
  /** 沿默认巡逻走廊分布，便于突防避障任务 */
  alongPatrolCorridor?: boolean;
  patrolPoints?: Array<{ lat: number; lon: number }>;
};

function randomInRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function metersBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const phi1 = (a.lat * Math.PI) / 180;
  const phi2 = (b.lat * Math.PI) / 180;
  const dPhi = ((b.lat - a.lat) * Math.PI) / 180;
  const dLambda = ((b.lon - a.lon) * Math.PI) / 180;
  const sinHalf = Math.sin(dPhi / 2) ** 2
    + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(sinHalf), Math.sqrt(Math.max(1e-12, 1 - sinHalf)));
}

function innerBboxForRadius(bbox: OperationalBbox, radiusM: number): OperationalBbox | null {
  const centerLat = (bbox.minLat + bbox.maxLat) / 2;
  const latSpan = bbox.maxLat - bbox.minLat;
  const lonSpan = bbox.maxLon - bbox.minLon;
  const radiusLatDeg = radiusM / 111000;
  const radiusLonDeg = radiusM / (111000 * Math.cos((centerLat * Math.PI) / 180));
  const insetLat = Math.max(latSpan * 0.12, radiusLatDeg * 0.35);
  const insetLon = Math.max(lonSpan * 0.12, radiusLonDeg * 0.35);
  const inner: OperationalBbox = {
    minLat: bbox.minLat + insetLat,
    minLon: bbox.minLon + insetLon,
    maxLat: bbox.maxLat - insetLat,
    maxLon: bbox.maxLon - insetLon,
  };
  return isValidOperationalBbox(inner) ? inner : null;
}

function resolveZoneCount(options: GenerateRandomThreatZonesOptions): number {
  if (options.count != null && options.count > 0) {
    return Math.floor(options.count);
  }
  const minCount = Math.max(1, options.minCount ?? 2);
  const maxCount = Math.max(minCount, options.maxCount ?? 3);
  return minCount + Math.floor(Math.random() * (maxCount - minCount + 1));
}

function sampleCorridorPoint(
  bbox: OperationalBbox,
  inner: OperationalBbox,
  patrolPoints: Array<{ lat: number; lon: number }>,
): { lat: number; lon: number } {
  const latSpan = bbox.maxLat - bbox.minLat;
  const corridorLat = patrolPoints[0]?.lat ?? (bbox.minLat + bbox.maxLat) / 2;
  const lonMin = Math.min(...patrolPoints.map((point) => point.lon), inner.minLon);
  const lonMax = Math.max(...patrolPoints.map((point) => point.lon), inner.maxLon);
  return {
    lat: Math.max(inner.minLat, Math.min(inner.maxLat, corridorLat + randomInRange(-latSpan * 0.06, latSpan * 0.06))),
    lon: randomInRange(Math.max(inner.minLon, lonMin), Math.min(inner.maxLon, lonMax)),
  };
}

function createThreatZone(index: number, lat: number, lon: number, radiusM: number): ThreatZone {
  const type = ZONE_TYPES[Math.floor(Math.random() * ZONE_TYPES.length)];
  return {
    id: `cluster-threat-rand-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    center: { lat: roundCoord(lat), lon: roundCoord(lon) },
    radius: radiusM,
    threat_level: Math.round(randomInRange(0.65, 0.95) * 100) / 100,
    coalition: 'red',
  };
}

function roundCoord(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** 在作战范围内随机生成威胁区（默认沿巡逻走廊分布） */
export function generateRandomThreatZones(
  bbox: OperationalBbox,
  options: GenerateRandomThreatZonesOptions = {},
): ThreatZone[] {
  if (!isValidOperationalBbox(bbox)) return [];

  const radiusM = options.radiusM ?? DEFAULT_RADIUS_M;
  const inner = innerBboxForRadius(bbox, radiusM);
  if (!inner) return [];

  const count = resolveZoneCount(options);
  const alongCorridor = options.alongPatrolCorridor ?? true;
  const patrolPoints = options.patrolPoints?.length
    ? options.patrolPoints
    : buildDefaultPatrolWaypointsFromBbox(bbox);
  const minSeparationM = radiusM * 1.05;
  const zones: ThreatZone[] = [];

  for (let index = 0; index < count; index += 1) {
    let placed = false;
    for (let attempt = 0; attempt < 48; attempt += 1) {
      const point = alongCorridor && patrolPoints.length >= 2
        ? sampleCorridorPoint(bbox, inner, patrolPoints)
        : {
          lat: randomInRange(inner.minLat, inner.maxLat),
          lon: randomInRange(inner.minLon, inner.maxLon),
        };
      const overlaps = zones.some(
        (zone) => metersBetween(point, zone.center) < minSeparationM,
      );
      if (overlaps) continue;
      zones.push(createThreatZone(index, point.lat, point.lon, radiusM));
      placed = true;
      break;
    }
    if (!placed) {
      const fallbackLon = inner.minLon + ((inner.maxLon - inner.minLon) * (index + 1)) / (count + 1);
      const fallbackLat = patrolPoints[0]?.lat ?? (inner.minLat + inner.maxLat) / 2;
      zones.push(createThreatZone(index, fallbackLat, fallbackLon, radiusM));
    }
  }

  return zones;
}
