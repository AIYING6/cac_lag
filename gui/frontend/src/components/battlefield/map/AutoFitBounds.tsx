/**
 * 自动适配地图视野到所有实体位置
 * 当首次收到飞机/导弹/巡逻点/威胁区数据时，自动 fitBounds 让所有实体可见
 */

import { useEffect, useMemo, useRef } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Aircraft, Missile, ThreatZone } from '@/types/battlefield';

interface PatrolWaypoint {
  id: string;
  lat: number;
  lon: number;
}

interface SceneBbox {
  minLat: number;
  minLon: number;
  maxLat: number;
  maxLon: number;
}

interface AutoFitBoundsProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  patrolWaypoints?: PatrolWaypoint[];
  threatZones?: ThreatZone[];
  bbox?: SceneBbox | null;
  resetKey?: number;
  /** 作战范围变更时强制重新 fit */
  bboxFocusKey?: number;
  /** 定位编队：强制 fit 到当前飞机位置（忽略用户是否拖过地图） */
  fleetFocusKey?: number;
  /** fit 时仅纳入指定阵营（如 search 红方编队） */
  fitCoalition?: 'red' | 'blue';
  /** 是否只在首次收到数据时适配（之后用户手动缩放不再干预） */
  onceOnly?: boolean;
  /** fitBounds 的 padding */
  padding?: [number, number];
  /** 最大缩放级别 */
  maxZoom?: number;
}

function hasValidLatLon(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && !(lat === 0 && lon === 0);
}

function collectScenePoints(
  aircrafts: Aircraft[],
  missiles: Missile[],
  patrolWaypoints: PatrolWaypoint[],
  threatZones: ThreatZone[],
  bbox?: SceneBbox | null,
): L.LatLngExpression[] {
  const points: L.LatLngExpression[] = [];

  aircrafts.forEach((aircraft) => {
    const lat = aircraft.position?.lat;
    const lon = aircraft.position?.lon;
    if (hasValidLatLon(lat, lon)) points.push([lat, lon]);
  });

  missiles.forEach((missile) => {
    const lat = missile.position?.lat;
    const lon = missile.position?.lon;
    if (hasValidLatLon(lat, lon)) points.push([lat, lon]);
  });

  patrolWaypoints.forEach((waypoint) => {
    if (hasValidLatLon(waypoint.lat, waypoint.lon)) {
      points.push([waypoint.lat, waypoint.lon]);
    }
  });

  threatZones.forEach((zone) => {
    const lat = zone.center?.lat;
    const lon = zone.center?.lon;
    if (hasValidLatLon(lat, lon)) {
      points.push([lat, lon]);
      if (Number.isFinite(zone.radius) && zone.radius > 0) {
        const latOffset = zone.radius / 111320;
        const lonOffset = zone.radius / (111320 * Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
        points.push([lat + latOffset, lon + lonOffset]);
        points.push([lat - latOffset, lon - lonOffset]);
      }
    }
  });

  if (bbox) {
    points.push([bbox.minLat, bbox.minLon]);
    points.push([bbox.maxLat, bbox.maxLon]);
  }

  return points;
}

function buildSceneSignature(
  aircrafts: Aircraft[],
  missiles: Missile[],
  patrolWaypoints: PatrolWaypoint[],
  threatZones: ThreatZone[],
  bbox: SceneBbox | null | undefined,
): string {
  return [
    aircrafts.length,
    missiles.length,
    patrolWaypoints.map((point) => `${point.id}:${point.lat.toFixed(5)}:${point.lon.toFixed(5)}`).join('|'),
    // 威胁区位置会随目标移动，signature 只跟踪 id/半径等静态结构变化
    threatZones.map((zone) => `${zone.id}:${zone.radius}`).join('|'),
    bbox ? `${bbox.minLat},${bbox.minLon},${bbox.maxLat},${bbox.maxLon}` : '',
  ].join('#');
}

export default function AutoFitBounds({
  aircrafts,
  missiles,
  patrolWaypoints = [],
  threatZones = [],
  bbox = null,
  resetKey = 0,
  bboxFocusKey = 0,
  fleetFocusKey = 0,
  fitCoalition,
  onceOnly = true,
  padding = [60, 60],
  maxZoom = 12,
}: AutoFitBoundsProps) {
  const map = useMap();
  const hasFittedRef = useRef(false);
  const lastResetKeyRef = useRef(resetKey);
  const lastBboxFocusKeyRef = useRef(bboxFocusKey);
  const lastFleetFocusKeyRef = useRef(fleetFocusKey);
  const lastSignatureRef = useRef('');
  const userInteractedRef = useRef(false);

  const scopedAircrafts = useMemo(
    () => (fitCoalition ? aircrafts.filter((aircraft) => aircraft.coalition === fitCoalition) : aircrafts),
    [aircrafts, fitCoalition],
  );

  useEffect(() => {
    const handleUserInteract = () => {
      userInteractedRef.current = true;
    };
    map.on('dragstart', handleUserInteract);
    map.on('zoomstart', handleUserInteract);
    return () => {
      map.off('dragstart', handleUserInteract);
      map.off('zoomstart', handleUserInteract);
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;

    if (resetKey !== lastResetKeyRef.current) {
      lastResetKeyRef.current = resetKey;
      hasFittedRef.current = false;
      userInteractedRef.current = false;
    }

    if (bboxFocusKey !== lastBboxFocusKeyRef.current) {
      lastBboxFocusKeyRef.current = bboxFocusKey;
      hasFittedRef.current = false;
      userInteractedRef.current = false;
    }

    const fleetFocusChanged = fleetFocusKey !== lastFleetFocusKeyRef.current;
    if (fleetFocusChanged) {
      lastFleetFocusKeyRef.current = fleetFocusKey;
      hasFittedRef.current = false;
    }

    const signature = buildSceneSignature(scopedAircrafts, missiles, patrolWaypoints, threatZones, bbox);

    if (!fleetFocusChanged && userInteractedRef.current) return;
    if (hasFittedRef.current && signature === lastSignatureRef.current && !fleetFocusChanged) return;

    const points = collectScenePoints(scopedAircrafts, missiles, patrolWaypoints, threatZones, fleetFocusChanged ? null : bbox);
    if (points.length === 0) return;

    try {
      const bounds = L.latLngBounds(points);
      if (!bounds.isValid()) return;

      const fitBoundsOptions: L.FitBoundsOptions = {
        padding,
        maxZoom: isValidOperationalBboxOnly(bbox, aircrafts, missiles, patrolWaypoints, threatZones) ? 16 : maxZoom,
        animate: !hasFittedRef.current,
        duration: 0.5,
      };

      map.fitBounds(bounds, fitBoundsOptions);
      hasFittedRef.current = true;
      lastSignatureRef.current = signature;
    } catch {
      // 忽略 bounds 无效的情况
    }
  }, [
    map,
    scopedAircrafts,
    missiles,
    patrolWaypoints,
    threatZones,
    bbox,
    resetKey,
    bboxFocusKey,
    fleetFocusKey,
    onceOnly,
    padding,
    maxZoom,
  ]);

  return null;
}

function isValidOperationalBboxOnly(
  bbox: SceneBbox | null | undefined,
  aircrafts: Aircraft[],
  missiles: Missile[],
  patrolWaypoints: PatrolWaypoint[],
  threatZones: ThreatZone[],
): boolean {
  if (!bbox || bbox.minLat >= bbox.maxLat || bbox.minLon >= bbox.maxLon) return false;
  return aircrafts.length === 0
    && missiles.length === 0
    && patrolWaypoints.length === 0
    && threatZones.length === 0;
}
