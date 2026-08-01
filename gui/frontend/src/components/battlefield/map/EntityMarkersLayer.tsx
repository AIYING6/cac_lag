import { useEffect, useMemo, useRef, useState } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import type { Aircraft, Missile } from '@/types/battlefield';
import { isRenderableMissile } from '../utils/entityFilters';
import { getAircraftDisplayName, getMissileDisplayName } from '../utils/entityDisplay';
import { resolveAircraftAirframe } from '@/utils/airframeUtils';
import { buildAircraftMarkerHtml } from './aircraftMapMarkerHtml';

function isMapReady(map: L.Map): boolean {
  try {
    return Boolean(map.getContainer()?.isConnected && map.getPane('mapPane'));
  } catch {
    return false;
  }
}

function safeLatLngToLayerPoint(map: L.Map, lat: number, lon: number): L.Point | null {
  if (!isMapReady(map)) return null;
  try {
    return map.latLngToLayerPoint([lat, lon]);
  } catch {
    return null;
  }
}

interface EntityMarkersLayerProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  showLabels?: boolean;
  showFriendly?: boolean;
  showEnemy?: boolean;
  selectedEntity: string | null;
  onEntitySelect: (id: string | null) => void;
  destroyedEntityRemovalDelay?: number;
}

interface AircraftRenderState {
  lat: number;
  lon: number;
  heading: number;
  zoom: number;
  showLabel: boolean;
  iconSize: number;
  airframe: string;
}

interface MissileRenderState {
  lat: number;
  lon: number;
  heading: number;
  zoom: number;
  iconSize: number;
}

const POSITION_EPS = 1e-8;
const HEADING_EPS = 0.25;
const ROTATOR_SELECTOR = '.bf-entity-rotator';
const MIN_PIXEL_DELTA = 0.4;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function unwrapAngleDeg(prevDeg: number, nextDeg: number): number {
  const prev = Number.isFinite(prevDeg) ? prevDeg : 0;
  const next = Number.isFinite(nextDeg) ? nextDeg : 0;
  const delta = ((next - prev + 540) % 360) - 180;
  return prev + delta;
}

function updateMarkerHeading(marker: L.Marker, headingDeg: number): boolean {
  const el = marker.getElement();
  if (!el) return false;
  const rotator = el.querySelector<HTMLElement>(ROTATOR_SELECTOR);
  if (!rotator) return false;
  rotator.style.transform = `rotate(${headingDeg}deg)`;
  return true;
}

function ensureMarkerTransitions(marker: L.Marker) {
  const el = marker.getElement();
  if (!el) return;
  el.style.willChange = 'transform';
  el.style.transition = 'transform var(--bf-marker-ms, 80ms) linear';
  const rotator = el.querySelector<HTMLElement>(ROTATOR_SELECTOR);
  if (!rotator) return;
  rotator.style.willChange = 'transform';
  rotator.style.transition = 'transform var(--bf-marker-ms, 80ms) linear';
}

function primeMarkerTransitions(marker: L.Marker) {
  const el = marker.getElement();
  if (!el) return;
  el.style.transition = 'none';
  const rotator = el.querySelector<HTMLElement>(ROTATOR_SELECTOR);
  if (rotator) rotator.style.transition = 'none';
  requestAnimationFrame(() => {
    const nextEl = marker.getElement();
    if (!nextEl) return;
    ensureMarkerTransitions(marker);
  });
}

function calculateIconSize(zoom: number, baseSize: number = 25): number {
  if (zoom <= 5) return Math.max(baseSize * 0.45, 11);
  if (zoom <= 7) return Math.max(baseSize * 0.6, 15);
  if (zoom <= 9) return Math.max(baseSize * 0.8, 20);
  if (zoom <= 11) return baseSize;
  if (zoom <= 14) return Math.min(baseSize * 1.15, 29);
  return Math.min(baseSize * 1.25, 31);
}

function calculateMissileIconSize(zoom: number, baseSize: number = 12): number {
  if (zoom <= 5) return Math.max(baseSize * 0.45, 5);
  if (zoom <= 7) return Math.max(baseSize * 0.6, 7);
  if (zoom <= 9) return Math.max(baseSize * 0.8, 10);
  if (zoom <= 11) return baseSize;
  if (zoom <= 14) return Math.min(baseSize * 1.15, 14);
  return Math.min(baseSize * 1.25, 15);
}

function resolveAircraftPresentation(
  zoom: number,
  requestedLabels: boolean,
  isSelected: boolean,
): { iconSize: number; fontSize: number; showLabel: boolean } {
  const iconSize = Math.round(calculateIconSize(zoom));
  const showLabel = requestedLabels && (isSelected || zoom >= 10);

  return {
    iconSize,
    fontSize: Math.max(Math.floor(iconSize * 0.3), 9),
    showLabel,
  };
}

function resolveMissilePresentation(
  zoom: number,
  isSelected: boolean,
): { iconSize: number } {
  let iconSize = Math.round(calculateMissileIconSize(zoom));
  if (isSelected) {
    iconSize = Math.round(clampNumber(iconSize * 1.15, 10, 34));
  }

  return { iconSize };
}

const MISSILE_ICONS: Record<string, string> = {
  red: '/models/2d/red_missile.png',
  blue: '/models/2d/blue_missile.png',
};

function buildMissileRotatorHtml(heading: number, iconSize: number, missileSrc: string): string {
  return `
    <div class="bf-entity-rotator" style="transform: rotate(${heading}deg); text-align: center; width: ${iconSize}px; height: ${iconSize}px;">
      <img src="${missileSrc}" style="width:${iconSize}px;height:${iconSize}px;max-width:${iconSize}px;max-height:${iconSize}px;display:block;pointer-events:none;object-fit:contain;background:transparent;" draggable="false" />
    </div>
  `.trim();
}

export default function EntityMarkersLayer({
  aircrafts,
  missiles,
  showLabels = true,
  showFriendly = true,
  showEnemy = true,
  selectedEntity,
  onEntitySelect,
  destroyedEntityRemovalDelay = 2000,
}: EntityMarkersLayerProps) {
  const map = useMap();
  const aircraftMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const missileMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const destroyedEntitiesRef = useRef<Map<string, { timestamp: number; marker: L.Marker }>>(new Map());
  const aircraftRenderStateRef = useRef<Map<string, AircraftRenderState>>(new Map());
  const missileRenderStateRef = useRef<Map<string, MissileRenderState>>(new Map());
  const [currentZoom, setCurrentZoom] = useState<number>(map.getZoom() || 8);
  const lastEntityUpdateAtRef = useRef<number>(0);

  useEffect(() => {
    const updateZoom = () => setCurrentZoom(map.getZoom());
    map.on('zoomend', updateZoom);
    setCurrentZoom(map.getZoom());
    return () => {
      map.off('zoomend', updateZoom);
    };
  }, [map]);

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      destroyedEntitiesRef.current.forEach((data, entityId) => {
        if (now - data.timestamp < destroyedEntityRemovalDelay) return;
        if (map.hasLayer(data.marker)) {
          map.removeLayer(data.marker);
        }
        destroyedEntitiesRef.current.delete(entityId);
        aircraftMarkersRef.current.delete(entityId);
        missileMarkersRef.current.delete(entityId);
        aircraftRenderStateRef.current.delete(entityId);
        missileRenderStateRef.current.delete(entityId);
      });
    }, 100);

    return () => clearInterval(interval);
  }, [map, destroyedEntityRemovalDelay]);

  const filteredAircrafts = useMemo(
    () =>
      aircrafts.filter((aircraft) => {
        if (!aircraft.position) return false;
        if (!showFriendly && aircraft.coalition === 'blue') return false;
        if (!showEnemy && aircraft.coalition === 'red') return false;
        return true;
      }),
    [aircrafts, showFriendly, showEnemy],
  );

  const filteredMissiles = useMemo(
    () =>
      missiles.filter((missile) => {
        if (!isRenderableMissile(missile)) return false;
        if (!showFriendly && missile.coalition === 'blue') return false;
        if (!showEnemy && missile.coalition === 'red') return false;
        return true;
      }),
    [missiles, showFriendly, showEnemy],
  );

  useEffect(() => {
    const now = performance.now();
    const last = lastEntityUpdateAtRef.current;
    lastEntityUpdateAtRef.current = now;
    if (!last) return;

    const delta = now - last;
    const durationMs = delta > 800 ? 0 : clampNumber(Math.round(delta * 1.25), 40, 180);

    map.getContainer().style.setProperty('--bf-marker-ms', `${durationMs}ms`);
  }, [map, filteredAircrafts, filteredMissiles]);

  useEffect(() => {
    if (!selectedEntity || !isMapReady(map)) return;
    const marker =
      aircraftMarkersRef.current.get(selectedEntity) ||
      missileMarkersRef.current.get(selectedEntity);
    if (!marker) return;
    marker.openPopup();
    try {
      map.panTo(marker.getLatLng(), { animate: false });
    } catch {
      // map not ready
    }
  }, [map, selectedEntity]);

  useEffect(() => {
    if (!isMapReady(map)) return;

    const currentIds = new Set(filteredAircrafts.map((a) => a.id));
    const zoom = currentZoom;

    filteredAircrafts.forEach((aircraft) => {
      const id = aircraft.id;
      const displayName = getAircraftDisplayName(aircraft);
      const isDestroyed = aircraft.status === 'destroyed';
      const isSelected = selectedEntity === id;
      const existingMarker = aircraftMarkersRef.current.get(id);

      if (isDestroyed) {
        // 爆炸后立刻移除被击落飞机标记（爆炸特效单独播放）
        if (existingMarker) {
          if (map.hasLayer(existingMarker)) map.removeLayer(existingMarker);
          aircraftMarkersRef.current.delete(id);
          aircraftRenderStateRef.current.delete(id);
        }
        destroyedEntitiesRef.current.delete(id);
        return;
      }

      if (destroyedEntitiesRef.current.has(id)) {
        destroyedEntitiesRef.current.delete(id);
      }

      const lat = aircraft.position.lat;
      const lon = aircraft.position.lon;
      const prev = aircraftRenderStateRef.current.get(id);
      const headingRaw = aircraft.attitude?.heading ?? 0;
      const heading = prev ? unwrapAngleDeg(prev.heading, headingRaw) : headingRaw;
      const presentation = resolveAircraftPresentation(zoom, showLabels, isSelected);
      const { iconSize, fontSize, showLabel } = presentation;
      const airframe = resolveAircraftAirframe(aircraft);
      const positionChanged = (() => {
        if (!prev) return true;
        if (Math.abs(prev.lat - lat) <= POSITION_EPS && Math.abs(prev.lon - lon) <= POSITION_EPS) return false;
        const prevPt = safeLatLngToLayerPoint(map, prev.lat, prev.lon);
        const nextPt = safeLatLngToLayerPoint(map, lat, lon);
        if (!prevPt || !nextPt) return true;
        return prevPt.distanceTo(nextPt) >= MIN_PIXEL_DELTA;
      })();
      const zoomChanged = !prev || prev.zoom !== zoom;
      const labelsChanged = !prev || prev.showLabel !== showLabel;
      const sizeChanged = !prev || Math.abs(prev.iconSize - iconSize) > 0.5;
      const headingChanged = !prev || Math.abs(prev.heading - heading) > HEADING_EPS;
      const airframeChanged = !prev || prev.airframe !== airframe;
      const iconNeedsRebuild = !prev || zoomChanged || labelsChanged || sizeChanged || airframeChanged;

      const marker = existingMarker ?? aircraftMarkersRef.current.get(id);
      if (marker) {
        ensureMarkerTransitions(marker);
        if (positionChanged) {
          marker.setLatLng([lat, lon]);
        }
        marker.setZIndexOffset(isSelected ? 1000 : 0);
        if (iconNeedsRebuild) {
          const icon = L.divIcon({
            html: buildAircraftMarkerHtml({
              aircraft,
              heading,
              iconSize,
              showLabel,
              displayName,
              fontSize,
            }),
            className: 'aircraft-marker',
            iconSize: [iconSize, iconSize + (showLabel ? 20 : 0)],
            iconAnchor: [iconSize / 2, iconSize / 2],
          });
          marker.setIcon(icon);
          primeMarkerTransitions(marker);
        } else if (headingChanged) {
          if (!updateMarkerHeading(marker, heading)) {
            const icon = L.divIcon({
              html: buildAircraftMarkerHtml({
                aircraft,
                heading,
                iconSize,
                showLabel,
                displayName,
                fontSize,
              }),
              className: 'aircraft-marker',
              iconSize: [iconSize, iconSize + (showLabel ? 20 : 0)],
              iconAnchor: [iconSize / 2, iconSize / 2],
            });
            marker.setIcon(icon);
            primeMarkerTransitions(marker);
          }
        }
      } else {
        const icon = L.divIcon({
          html: buildAircraftMarkerHtml({
            aircraft,
            heading,
            iconSize,
            showLabel,
            displayName,
            fontSize,
          }),
          className: 'aircraft-marker',
          iconSize: [iconSize, iconSize + (showLabel ? 20 : 0)],
          iconAnchor: [iconSize / 2, iconSize / 2],
        });

        const created = L.marker([lat, lon], { icon })
          .addTo(map)
          .bindPopup(`
            <div style="min-width: 150px;">
              <div style="font-weight: bold; font-size: 14px;">${displayName}</div>
              <div style="color: #666; font-size: 12px;">${aircraft.type || 'Aircraft'}</div>
              <hr style="margin: 8px 0; border: none; border-top: 1px solid #eee;">
              <div style="font-size: 12px;">
                <div>Coalition: ${aircraft.coalition}</div>
                <div>Altitude: ${Math.round(aircraft.position.alt)} m</div>
                <div>Speed: ${Math.round(aircraft.velocity.speed)} m/s</div>
                <div>Heading: ${Math.round(heading)}°</div>
              </div>
            </div>
          `);

        created.on('click', () => {
          onEntitySelect(id);
        });
        created.setZIndexOffset(isSelected ? 1000 : 0);
        aircraftMarkersRef.current.set(id, created);
        primeMarkerTransitions(created);
      }

      aircraftRenderStateRef.current.set(id, {
        lat,
        lon,
        heading,
        zoom,
        showLabel,
        iconSize,
        airframe,
      });
    });

    aircraftMarkersRef.current.forEach((marker, id) => {
      if (currentIds.has(id) || destroyedEntitiesRef.current.has(id)) return;
      if (map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
      aircraftMarkersRef.current.delete(id);
      aircraftRenderStateRef.current.delete(id);
    });
  }, [filteredAircrafts, map, currentZoom, onEntitySelect, selectedEntity, showLabels]);

  useEffect(() => {
    if (!isMapReady(map)) return;

    const currentIds = new Set(filteredMissiles.map((m) => m.id));
    const zoom = currentZoom;

    filteredMissiles.forEach((missile) => {
      const id = missile.id;
      const displayName = getMissileDisplayName(missile);
      const status = (missile as any).status;
      const isDestroyed = status === 'destroyed' || status === 'hit' || status === 'miss';
      const isSelected = selectedEntity === id;
      const existingMarker = missileMarkersRef.current.get(id);

      if (isDestroyed) {
        // 命中/脱靶后立刻移除导弹标记
        if (existingMarker) {
          if (map.hasLayer(existingMarker)) map.removeLayer(existingMarker);
          missileMarkersRef.current.delete(id);
          missileRenderStateRef.current.delete(id);
        }
        destroyedEntitiesRef.current.delete(id);
        return;
      }

      if (destroyedEntitiesRef.current.has(id)) {
        destroyedEntitiesRef.current.delete(id);
      }

      let headingRaw = missile.attitude?.heading;
      if (headingRaw === undefined && missile.velocity?.vx !== undefined && missile.velocity?.vy !== undefined) {
        headingRaw = (Math.atan2(missile.velocity.vy, missile.velocity.vx) * 180) / Math.PI;
        if (headingRaw < 0) headingRaw += 360;
      }
      headingRaw = headingRaw ?? 0;

      const lat = missile.position.lat;
      const lon = missile.position.lon;
      const prev = missileRenderStateRef.current.get(id);
      const heading = prev ? unwrapAngleDeg(prev.heading, headingRaw) : headingRaw;
      const presentation = resolveMissilePresentation(zoom, isSelected);
      const { iconSize } = presentation;
      const positionChanged = (() => {
        if (!prev) return true;
        if (Math.abs(prev.lat - lat) <= POSITION_EPS && Math.abs(prev.lon - lon) <= POSITION_EPS) return false;
        const prevPt = safeLatLngToLayerPoint(map, prev.lat, prev.lon);
        const nextPt = safeLatLngToLayerPoint(map, lat, lon);
        if (!prevPt || !nextPt) return true;
        return prevPt.distanceTo(nextPt) >= MIN_PIXEL_DELTA;
      })();
      const zoomChanged = !prev || prev.zoom !== zoom;
      const sizeChanged = !prev || Math.abs(prev.iconSize - iconSize) > 0.5;
      const headingChanged = !prev || Math.abs(prev.heading - heading) > HEADING_EPS;
      const iconNeedsRebuild = !prev || zoomChanged || sizeChanged;

      const marker = existingMarker ?? missileMarkersRef.current.get(id);
      if (marker) {
        ensureMarkerTransitions(marker);
        if (positionChanged) {
          marker.setLatLng([lat, lon]);
        }
        marker.setZIndexOffset(isSelected ? 900 : 0);
        if (iconNeedsRebuild) {
          const missileSrc = MISSILE_ICONS[missile.coalition] || MISSILE_ICONS.blue;
          const icon = L.divIcon({
            html: buildMissileRotatorHtml(heading, iconSize, missileSrc),
            className: 'missile-marker',
            iconSize: [iconSize, iconSize],
            iconAnchor: [iconSize / 2, iconSize / 2],
          });
          marker.setIcon(icon);
          primeMarkerTransitions(marker);
        } else if (headingChanged) {
          if (!updateMarkerHeading(marker, heading)) {
            const missileSrc = MISSILE_ICONS[missile.coalition] || MISSILE_ICONS.blue;
            const icon = L.divIcon({
              html: buildMissileRotatorHtml(heading, iconSize, missileSrc),
              className: 'missile-marker',
              iconSize: [iconSize, iconSize],
              iconAnchor: [iconSize / 2, iconSize / 2],
            });
            marker.setIcon(icon);
            primeMarkerTransitions(marker);
          }
        }
      } else {
        const missileSrc = MISSILE_ICONS[missile.coalition] || MISSILE_ICONS.blue;
        const icon = L.divIcon({
          html: buildMissileRotatorHtml(heading, iconSize, missileSrc),
          className: 'missile-marker',
          iconSize: [iconSize, iconSize],
          iconAnchor: [iconSize / 2, iconSize / 2],
        });

        const created = L.marker([lat, lon], { icon })
          .addTo(map)
          .bindPopup(`
            <div style="min-width: 120px;">
              <div style="font-weight: bold; font-size: 14px;">${displayName}</div>
              <div style="font-size: 12px;">
                <div>ID: ${displayName}</div>
                <div>Coalition: ${missile.coalition}</div>
                <div>Target: ${missile.target_id || '-'}</div>
                <div>Speed: ${Math.round(missile.velocity.speed)} m/s</div>
              </div>
            </div>
          `);

        created.on('click', () => {
          onEntitySelect(id);
        });
        created.setZIndexOffset(isSelected ? 900 : 0);
        missileMarkersRef.current.set(id, created);
        primeMarkerTransitions(created);
      }

      missileRenderStateRef.current.set(id, {
        lat,
        lon,
        heading,
        zoom,
        iconSize,
      });
    });

    missileMarkersRef.current.forEach((marker, id) => {
      if (currentIds.has(id) || destroyedEntitiesRef.current.has(id)) return;
      if (map.hasLayer(marker)) {
        map.removeLayer(marker);
      }
      missileMarkersRef.current.delete(id);
      missileRenderStateRef.current.delete(id);
    });
  }, [filteredMissiles, map, currentZoom, onEntitySelect, selectedEntity]);

  useEffect(() => {
    const aircraftMarkers = aircraftMarkersRef.current;
    const missileMarkers = missileMarkersRef.current;
    const destroyedEntities = destroyedEntitiesRef.current;
    const aircraftRenderState = aircraftRenderStateRef.current;
    const missileRenderState = missileRenderStateRef.current;

    return () => {
      aircraftMarkers.forEach((marker) => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      missileMarkers.forEach((marker) => {
        if (map.hasLayer(marker)) {
          map.removeLayer(marker);
        }
      });
      destroyedEntities.forEach((data) => {
        if (map.hasLayer(data.marker)) {
          map.removeLayer(data.marker);
        }
      });
      aircraftMarkers.clear();
      missileMarkers.clear();
      destroyedEntities.clear();
      aircraftRenderState.clear();
      missileRenderState.clear();
    };
  }, [map]);

  return null;
}
