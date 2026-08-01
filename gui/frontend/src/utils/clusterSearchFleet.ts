import type { FormationPlanInput } from '@/types/clusterControl';
import type { AircraftInfo } from '@/types/scenarioConfig';
import { generateAircraftId } from '@/types/scenarioConfig';
import { DEFAULT_CLUSTER_FORMATION_SPACING_M } from '@/components/battlefield/utils/clusterControlConstants';
import { getAirframeCruiseSpeedMps } from '@/utils/airframeUtils';
import type { OperationalBbox } from '@/utils/operationalBboxUtils';
export { DEFAULT_SEARCH_OPERATIONAL_BBOX } from '@/utils/operationalBboxUtils';

/** 集群搜索统一巡逻高度（米）— 红蓝编队全员一致。 */
export const SEARCH_PATROL_ALTITUDE_M = 800;

/** 与 CAC / schema ClusterForceUnitIn（1…64）及 overlay FLEET_*_MAX 对齐 */
export const CLUSTER_FLEET_SIDE_MAX = 64;
/** @deprecated 使用 CLUSTER_FLEET_SIDE_MAX */
export const SEARCH_FLEET_RED_MAX = CLUSTER_FLEET_SIDE_MAX;
/** @deprecated 使用 CLUSTER_FLEET_SIDE_MAX */
export const SEARCH_FLEET_BLUE_MAX = CLUSTER_FLEET_SIDE_MAX;

export const SEARCH_FLEET_RED = 3;
export const SEARCH_FLEET_BLUE = 2;
export const SEARCH_RED_AIRCRAFT_IDS = ['A0100', 'A0200', 'A0300'] as const;
export const SEARCH_BLUE_AIRCRAFT_IDS = ['B0100', 'B0200'] as const;
export const SEARCH_FLEET_ALL_IDS = [...SEARCH_RED_AIRCRAFT_IDS, ...SEARCH_BLUE_AIRCRAFT_IDS] as const;

/** 追踪打击默认兵力种子（与搜索/避障一致 3v2；可在侧栏自由加减；起飞时整表替换仿真 fleet）。 */
export const TRACK_STRIKE_FLEET_RED = SEARCH_FLEET_RED;
export const TRACK_STRIKE_FLEET_BLUE = SEARCH_FLEET_BLUE;
export const TRACK_STRIKE_RED_AIRCRAFT_IDS = SEARCH_RED_AIRCRAFT_IDS;
export const TRACK_STRIKE_BLUE_AIRCRAFT_IDS = SEARCH_BLUE_AIRCRAFT_IDS;
export const TRACK_STRIKE_FLEET_ALL_IDS = SEARCH_FLEET_ALL_IDS;

export function searchFleetAircraftId(coalition: 'Red' | 'Blue', index: number): string {
  return generateAircraftId(coalition, index);
}

function placeInBbox(
  bbox: OperationalBbox,
  lonRatio: number,
  latRatio: number,
): { lon: number; lat: number } {
  const lonSpan = Math.max(0.01, bbox.maxLon - bbox.minLon);
  const latSpan = Math.max(0.01, bbox.maxLat - bbox.minLat);
  return {
    lon: bbox.minLon + lonSpan * lonRatio,
    lat: bbox.minLat + latSpan * latRatio,
  };
}

function searchAircraft(
  coalition: 'Red' | 'Blue',
  index: number,
  bbox: OperationalBbox,
  role: 'leader' | 'wingman',
  airframe: 'fixed_wing' | 'rotary_wing' = 'fixed_wing',
): AircraftInfo {
  const id = searchFleetAircraftId(coalition, index);
  const isRed = coalition === 'Red';
  const pos = isRed
    ? placeInBbox(bbox, 0.12 + index * 0.04, 0.35)
    : placeInBbox(bbox, 0.55 + index * 0.08, 0.55 + index * 0.05);
  const model = airframe;
  return {
    id,
    name: id,
    coalition,
    model,
    position: {
      longitude: pos.lon,
      latitude: pos.lat,
      altitude: SEARCH_PATROL_ALTITUDE_M,
    },
    heading: isRed ? 90 : 270,
    speed: getAirframeCruiseSpeedMps(model),
    missiles: 0,
    aircraftType: model,
    formationRole: role,
    formationId: isRed ? 'red_a' : 'blue_a',
    datalinkType: 'standard',
    autonomyLevel: 4,
    deploymentMode: 'simulation',
  };
}

/** Build a red/blue fleet of the given sizes inside the operational bbox. blueCount may be 0. */
export function buildFleetAircraft(
  bbox: OperationalBbox,
  redCount: number,
  blueCount: number,
): AircraftInfo[] {
  const red = Array.from({ length: Math.max(1, redCount) }, (_, index) =>
    searchAircraft('Red', index, bbox, index === 0 ? 'leader' : 'wingman'),
  );
  const blue = Array.from({ length: Math.max(0, blueCount) }, (_, index) =>
    searchAircraft('Blue', index, bbox, index === 0 ? 'leader' : 'wingman'),
  );
  return [...red, ...blue];
}

/** Build display fleet aligned with ClusterSearchUAV.yaml (3 × F-16 red, 2 × F-16 blue). */
export function buildSearchFleetAircraft(bbox: OperationalBbox): AircraftInfo[] {
  return buildFleetAircraft(bbox, SEARCH_FLEET_RED, SEARCH_FLEET_BLUE);
}

/** 突防避障：仅红方编队，无敌方飞机。 */
export function buildAvoidanceFleetAircraft(bbox: OperationalBbox): AircraftInfo[] {
  return buildFleetAircraft(bbox, SEARCH_FLEET_RED, 0);
}

/** 追踪打击：红方为我方打击编队，蓝方为敌方目标，默认 3v2。 */
export function buildTrackStrikeFleetAircraft(bbox: OperationalBbox): AircraftInfo[] {
  return buildFleetAircraft(bbox, TRACK_STRIKE_FLEET_RED, TRACK_STRIKE_FLEET_BLUE).map((aircraft) => ({
    ...aircraft,
    missiles: aircraft.coalition === 'Red' ? 2 : 0,
    assignedTask: aircraft.coalition === 'Red' ? 'ATTACK' : undefined,
  }));
}

/** 搜索/追踪预设任务下新增一架飞机（索引从 0 起）。 */
export function createPresetFleetAircraft(
  coalition: 'Red' | 'Blue',
  index: number,
  bbox: OperationalBbox,
  airframe: 'fixed_wing' | 'rotary_wing' = 'fixed_wing',
): AircraftInfo {
  return searchAircraft(coalition, index, bbox, index === 0 ? 'leader' : 'wingman', airframe);
}

/** 根据当前兵力列表生成 red_a / blue_a 编队计划（供 SessionRunner overlay）。 */
export function buildPresetFleetFormationsPlan(
  aircraftList: AircraftInfo[],
  blueFormationType: string,
  redFormationType: string,
): FormationPlanInput[] {
  const buildSide = (
    coalition: 'Red' | 'Blue',
    formationId: string,
    formationType: string,
  ): FormationPlanInput | null => {
    const side = aircraftList.filter((aircraft) => aircraft.coalition === coalition);
    if (side.length === 0) return null;
    const leader = side.find((aircraft) => aircraft.formationRole === 'leader') ?? side[0];
    return {
      formation_id: formationId,
      leader_id: leader.id,
      member_ids: side.map((aircraft) => aircraft.id),
      formation_type: formationType,
      spacing_m: DEFAULT_CLUSTER_FORMATION_SPACING_M,
    };
  };
  return [
    buildSide('Red', 'red_a', redFormationType),
    buildSide('Blue', 'blue_a', blueFormationType),
  ].filter((item): item is FormationPlanInput => item !== null);
}

export function defaultSearchRedGanttIds(): string[] {
  return [...SEARCH_RED_AIRCRAFT_IDS];
}
