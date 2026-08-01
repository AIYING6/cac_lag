import type {
  ClusterDecisionMode,
  ClusterExecutionMode,
  ClusterPresetMissionType,
  ClusterSearchRouteMode,
} from '@/types/clusterControl';

export const CLUSTER_PRESET_MISSION_OPTIONS: Array<{ value: ClusterPresetMissionType; label: string }> = [
  { value: 'search', label: '搜索' },
  { value: 'cluster_avoidance', label: '突防避障' },
  { value: 'track_strike', label: '追踪打击' },
];

export const CLUSTER_DECISION_MODE_OPTIONS: Array<{ value: ClusterDecisionMode; label: string; hint: string }> = [
  { value: 'open_loop', label: '开环', hint: '指令直接下发执行，无反馈修正' },
  { value: 'software_closed', label: '闭环', hint: '软件自动感知—决策—执行' },
  { value: 'human_in_loop', label: '人在回路', hint: '打击等敏感指令需人工批准' },
];

export const CLUSTER_EXECUTION_MODE_OPTIONS: Array<{ value: ClusterExecutionMode; label: string; hint: string }> = [
  { value: 'rule', label: '规则控制', hint: '人工指定编队，算法少介入' },
  { value: 'algorithm', label: '算法控制', hint: '任务规划与决策自动运行' },
  { value: 'hybrid', label: '混合控制', hint: '算法建议，可人工覆盖编队' },
];

export const CLUSTER_PRESET_DEFAULTS: Record<
  ClusterPresetMissionType,
  { formation: string; redFormation: string; executionMode: ClusterExecutionMode; decisionMode: ClusterDecisionMode }
> = {
  search: { formation: 'line', redFormation: 'line', executionMode: 'algorithm', decisionMode: 'software_closed' },
  cluster_avoidance: { formation: 'wedge', redFormation: 'line', executionMode: 'algorithm', decisionMode: 'open_loop' },
  track_strike: { formation: 'wedge', redFormation: 'wedge', executionMode: 'hybrid', decisionMode: 'human_in_loop' },
};

export const MISSION_DECISION_BEHAVIOR_HINTS: Record<
  ClusterPresetMissionType,
  Record<ClusterDecisionMode, string>
> = {
  search: {
    open_loop: '固定栅格/航线扫描，不因发现目标而改变路径。',
    software_closed: '漏扫补位、发现目标后就近聚拢复核。',
    human_in_loop: '基础 patrol 自主；漏扫补位需批准后才 split。',
  },
  cluster_avoidance: {
    open_loop: '严格沿战前规划航路飞至终点，不做实时避障修正。',
    software_closed: '感知威胁后自主航路重规划、编队协同避障。',
    human_in_loop: '小障碍自主规避，大范围航路变更需人工批准。',
  },
  track_strike: {
    open_loop: '按预设坐标与时机执行定点打击，不跟踪目标位移。',
    software_closed: '持续锁定、分配打击、毁伤评估与二次打击全自动。',
    human_in_loop: '追踪占位自主完成，开火/补打需人工批准。',
  },
};

export const CLUSTER_PRESET_HINTS: Record<ClusterPresetMissionType, { summary: string; flow: string }> = {
  search: {
    summary: '沿巡逻区域搜索识别，发现目标后上报，不主动交战。',
    flow: '开始任务 → 探测识别 → 返航',
  },
  cluster_avoidance: {
    summary: '红方编队沿航线突防穿越威胁区，保持队形到达终点；无敌方飞机，不交战。',
    flow: '开始任务 → 突防避障飞行 → 返航',
  },
  track_strike: {
    summary: '搜索识别后跟踪目标，满足条件后实施打击。',
    flow: '开始任务 → 探测识别 → 打击 → 返航',
  },
};

/** Backend requires formation spacing >= 50 m. */
export const MIN_CLUSTER_FORMATION_SPACING_M = 50;
/**
 * Default inter-aircraft spacing for cluster formation plans (meters).
 * Keep large enough to be visible on the ~10 km operational map (50 m reads as stacked).
 */
export const DEFAULT_CLUSTER_FORMATION_SPACING_M = 400;

export const CLUSTER_FORMATION_TYPE_OPTIONS = [
  { value: 'line', label: '线形', hint: '横向展开，适合区域搜索与广域巡逻' },
  { value: 'wedge', label: '楔形', hint: '进攻队形，适合追踪与突防' },
  { value: 'column', label: '纵队', hint: '前后跟随，适合狭窄通道' },
  { value: 'diamond', label: '菱形', hint: '全向警戒，适合战斗展开' },
  { value: 'echelon', label: '梯队', hint: '斜列推进，侧向掩护' },
  { value: 'finger_four', label: '四指', hint: '经典战斗机编队' },
] as const;

export const FORMATION_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  CLUSTER_FORMATION_TYPE_OPTIONS.map((o) => [o.value, o.label]),
);

/** Human-readable label for backend/sim formation type strings. */
export function formatFormationTypeLabel(type: string): string {
  if (!type) return '—';
  return FORMATION_TYPE_LABELS[type] ?? ({
    combat_spread: '展开',
    line_abreast: '横队',
    line_astern: '纵队',
    spread: '散开',
    trail: '尾随',
    echelon_left: '左梯队',
    echelon_right: '右梯队',
  } as Record<string, string>)[type] ?? type;
}

export const CLUSTER_PRESET_LABELS: Record<ClusterPresetMissionType, string> = {
  search: '搜索',
  cluster_avoidance: '突防避障',
  track_strike: '追踪打击',
};

/** 红方为我方、蓝方为敌方的集群预设（搜索 / 突防避障 / 追踪打击） */
export function isRedFriendlyClusterPreset(preset: ClusterPresetMissionType): boolean {
  return preset === 'search' || preset === 'cluster_avoidance' || preset === 'track_strike';
}

/** 搜索/突防/追踪预设：红方为我方；搜索/追踪默认 3v2，突防仅红方；数量可在侧栏自定义 */
export function isPresetFleetClusterMission(preset: ClusterPresetMissionType): boolean {
  return isRedFriendlyClusterPreset(preset);
}

export const CLUSTER_DECISION_LABELS: Record<ClusterDecisionMode, string> = {
  open_loop: '开环',
  software_closed: '闭环',
  human_in_loop: '人在回路',
};

export const CLUSTER_SEARCH_ROUTE_OPTIONS: Array<{
  value: ClusterSearchRouteMode;
  label: string;
  hint: string;
}> = [
  { value: 'lawnmower', label: '割草机', hint: 'Z 字形往返扫描，覆盖均匀' },
  { value: 'parallel', label: '平行扫描', hint: '平行航道同向扫描，适合条带区域' },
  { value: 'expanding_square', label: '扩展方形', hint: '由中心向外扩展方形，适合定点搜索' },
];

export const CLUSTER_SEARCH_ROUTE_LABELS: Record<ClusterSearchRouteMode, string> = {
  lawnmower: '割草机',
  parallel: '平行扫描',
  expanding_square: '扩展方形',
};
