/**
 * 威胁区 / 雷达视觉配置（2D/3D 共享）
 */

export interface ThreatHeatmapRing {
  ratio: number;
  color: string;
  fillOpacity: number;
  strokeOpacity: number;
  strokeWeight: number;
}

export interface ThreatSpherePalette {
  stroke: string;
  fill: string;
  glow: string;
  wireOpacity: number;
  fillOpacity: number;
}

export const THREAT_SPHERE_PALETTE: Record<'red' | 'blue', ThreatSpherePalette> = {
  red: {
    stroke: '#ff7070',
    fill: '#ff3b3b',
    glow: '#ffaaaa',
    wireOpacity: 0.38,
    fillOpacity: 0.1,
  },
  blue: {
    stroke: '#5eb8ff',
    fill: '#2d8cff',
    glow: '#9fd4ff',
    wireOpacity: 0.38,
    fillOpacity: 0.1,
  },
};

export const THREAT_WIRE_LATITUDE_RINGS = 6;
export const THREAT_WIRE_LONGITUDE_LINES = 10;
export const THREAT_WIRE_RING_SEGMENTS = 64;

/** 2D 同心线框环数量 */
export const THREAT_WIRE_RING_COUNT_2D = 10;

export const THREAT_HEATMAP_RINGS: ThreatHeatmapRing[] = [
  { ratio: 1.0, color: '#4ade80', fillOpacity: 0.16, strokeOpacity: 0.45, strokeWeight: 1.2 },
  { ratio: 0.78, color: '#a3e635', fillOpacity: 0.22, strokeOpacity: 0.48, strokeWeight: 1.1 },
  { ratio: 0.56, color: '#facc15', fillOpacity: 0.28, strokeOpacity: 0.52, strokeWeight: 1.0 },
  { ratio: 0.36, color: '#fb923c', fillOpacity: 0.34, strokeOpacity: 0.58, strokeWeight: 1.0 },
  { ratio: 0.18, color: '#f87171', fillOpacity: 0.4, strokeOpacity: 0.62, strokeWeight: 1.1 },
  { ratio: 0.06, color: '#dc2626', fillOpacity: 0.48, strokeOpacity: 0.7, strokeWeight: 1.2 },
];

export function getThreatHeatmapRadius(radius: number, ratio: number): number {
  return Math.max(radius * ratio, radius * 0.04);
}

export function getThreatSpherePalette(coalition: 'red' | 'blue'): ThreatSpherePalette {
  return THREAT_SPHERE_PALETTE[coalition];
}

export const RADAR_COLORS = {
  blue: {
    volume: '#3d9eff',
    edge: '#7ec8ff',
    beam: '#a8dcff',
    beamCore: '#ffd166',
    axis: '#ffe08a',
    fillOpacity: 0.18,
    edgeOpacity: 0.88,
    beamOpacity: 0.42,
    coreOpacity: 0.55,
    dimmedFillOpacity: 0.12,
    dimmedEdgeOpacity: 0.62,
    groundRingOpacity: 0.35,
  },
  red: {
    volume: '#ff5555',
    edge: '#ff9999',
    beam: '#ffb3b3',
    beamCore: '#ffb347',
    axis: '#ffd080',
    fillOpacity: 0.16,
    edgeOpacity: 0.84,
    beamOpacity: 0.36,
    coreOpacity: 0.5,
    dimmedFillOpacity: 0.11,
    dimmedEdgeOpacity: 0.55,
    groundRingOpacity: 0.32,
  },
} as const;
