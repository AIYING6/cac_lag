import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Settings2,
  Users,
  Zap,
} from 'lucide-react';

import { CoalitionPanel } from '@/components/scenarios/editor/StepAircraftConfig';
import {
  filterFriendlySubFormations,
  formationsPlanToSubFormations,
  resolveFriendlyCoalition,
  validateFormationsPlan,
} from '@/utils/clusterFormationUtils';
import { ClusterFormationCommandSection } from '@/components/battlefield/ui/ClusterFormationCommandSection';
import ClusterSearchCommandPanel, { SEARCH_PHASE_LABELS } from '@/components/battlefield/ui/ClusterSearchCommandPanel';
import { ClusterFormationTaskPanel } from '@/components/battlefield/ui/ClusterFormationTaskPanel';
import {
  isValidOperationalBbox,
} from '@/utils/operationalBboxUtils';
import { clusterSidebarUi as ui } from '@/components/battlefield/utils/clusterSidebarStyles';
import {
  CLUSTER_DECISION_MODE_OPTIONS,
  CLUSTER_PRESET_DEFAULTS,
  CLUSTER_PRESET_LABELS,
  CLUSTER_PRESET_MISSION_OPTIONS,
  CLUSTER_DECISION_LABELS,
  CLUSTER_SEARCH_ROUTE_OPTIONS,
  isRedFriendlyClusterPreset,
} from '@/components/battlefield/utils/clusterControlConstants';
import { CLUSTER_FLEET_SIDE_MAX } from '@/utils/clusterSearchFleet';
import type {
  ClusterAvoidancePathAlgorithm,
  ClusterDecisionMode,
  ClusterExecutionMode,
  ClusterFormationExtractRequest,
  ClusterFormationMergeRequest,
  ClusterMissionProgress,
  ClusterPresetMissionType,
  ClusterSearchRouteMode,
  ClusterTaskPhase,
  ClusterTaskState,
  FormationPlanInput,
  PendingCommandInfo,
  SubFormationInfo,
} from '@/types/clusterControl';
import type { ThreatZone } from '@/types/battlefield';
import type { AircraftInfo } from '@/types/scenarioConfig';

type ClusterAircraftType = AircraftInfo;
type SidebarTab = 'setup' | 'command';

const AVOIDANCE_ALGORITHM_OPTIONS: Array<{
  value: ClusterAvoidancePathAlgorithm;
  label: string;
}> = [
  { value: 'weighted_astar', label: 'Weighted A*（静态稳定）' },
  { value: 'dstar_lite', label: 'D* Lite（动态增量）' },
  { value: 'kinodynamic_rrt_star', label: 'Kinodynamic RRT*（固定翼约束）' },
] as const;

const PHASE_LABELS: Record<ClusterTaskPhase, string> = {
  idle: '待命',
  takeoff: '起飞',
  patrol: '巡逻',
  detect: '探测',
  engage: '交战',
  rtb: '返航',
  completed: '已完成',
};

function SetupReviewSection({
  title,
  done,
  defaultOpen,
  children,
}: {
  title: string;
  done: boolean;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="py-0.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-lg px-1.5 py-2 text-left transition-colors duration-200 hover:bg-slate-800/35"
      >
        <div className="flex items-center gap-2">
          <span
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors ${
              done
                ? 'bg-emerald-500/12 text-emerald-400 ring-1 ring-emerald-500/25'
                : 'bg-slate-800/50 text-transparent ring-1 ring-slate-700/45'
            }`}
          >
            {done ? (
              <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
            ) : (
              <span className="h-1 w-1 rounded-full bg-slate-600" />
            )}
          </span>
          <span className="text-[11px] font-medium tracking-tight text-slate-200">{title}</span>
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="pb-2 pl-1 pr-0.5">
          {children}
        </div>
      )}
    </div>
  );
}

function StatusDot({ connected }: { connected: boolean }) {
  if (!connected) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300/90 ring-1 ring-emerald-500/20">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.5)]" />
      已联动
    </span>
  );
}

export type ClusterControlSidebarProps = {
  presetMissionType: ClusterPresetMissionType;
  onPresetMissionTypeChange: (value: ClusterPresetMissionType) => void;
  onPresetMissionApplied?: (preset: ClusterPresetMissionType) => void;
  executionMode: ClusterExecutionMode;
  onExecutionModeChange: (value: ClusterExecutionMode) => void;
  decisionMode: ClusterDecisionMode;
  onDecisionModeChange: (value: ClusterDecisionMode) => void;
  pendingCommands: PendingCommandInfo[];
  onApprovePendingCommand: (commandId: string) => void;
  onRejectPendingCommand: (commandId: string) => void;
  routeReplanPending?: { action?: string; reason?: string } | null;
  onApproveRouteReplan?: () => void;
  onRejectRouteReplan?: () => void;
  restrikePending?: boolean;
  onApproveRestrike?: () => void;
  bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number };
  bboxPickingEnabled: boolean;
  onToggleBboxPicking: () => void;
  onFocusBbox: () => void;
  patrolRoutePoints: Array<{ id: string; lat: number; lon: number; role?: 'start' | 'via' | 'end' }>;
  patrolPointPickingEnabled: boolean;
  onTogglePatrolPointPicking: () => void;
  onClearPatrolRoutePoints: () => void;
  onGenerateRandomPatrolRoute: () => void;
  formationType: string;
  onFormationTypeChange: (value: string) => void;
  formationsPlan: FormationPlanInput[];
  onFormationsPlanChange: (plan: FormationPlanInput[]) => void;
  redFormationType: string;
  onRedFormationTypeChange: (value: string) => void;
  aircrafts: ClusterAircraftType[];
  onAddAircraft: (coalition: 'Blue' | 'Red') => void;
  onEditAircraft: (id: string) => void;
  onRemoveAircraft: (id: string) => void;
  onUpdateAircraft: (id: string, updates: Partial<ClusterAircraftType>) => void;
  onModelChangeAircraft: (id: string, model: string) => void;
  onTakeoff: () => void;
  onFormationChange: (type: string, formationId?: string | null) => void;
  onRtb: () => void;
  taskPhase: ClusterTaskPhase;
  taskState: ClusterTaskState;
  commandBusy: boolean;
  taskId: number | null;
  wsConnected: boolean;
  threatPointPickingEnabled: boolean;
  onToggleThreatPointPicking: () => void;
  onClearRandomThreatZones: () => void;
  onGenerateRandomThreatZones: () => void;
  threatZones: ThreatZone[];
  onRemoveThreatZone: (id: string) => void;
  subFormations: SubFormationInfo[];
  onExtractFormation: (payload: ClusterFormationExtractRequest) => void;
  onMergeFormations: (payload: ClusterFormationMergeRequest) => void;
  onApplyScalePreset: () => void;
  simUavCount: number;
  realUavCount: number;
  missionProgress?: ClusterMissionProgress | null;
  onApplySearchArea?: () => void;
  searchRouteMode?: ClusterSearchRouteMode;
  onSearchRouteModeChange?: (mode: ClusterSearchRouteMode) => void;
  avoidancePathAlgorithm?: ClusterAvoidancePathAlgorithm;
  onAvoidancePathAlgorithmChange?: (value: ClusterAvoidancePathAlgorithm) => void;
};

const DECISION_MODE_SHORT: Record<ClusterDecisionMode, string> = {
  open_loop: '开环',
  software_closed: '闭环',
  human_in_loop: '人回路',
};

export function ClusterControlSidebar({
  presetMissionType,
  onPresetMissionTypeChange,
  onPresetMissionApplied,
  executionMode,
  onExecutionModeChange,
  decisionMode,
  onDecisionModeChange,
  pendingCommands,
  onApprovePendingCommand,
  onRejectPendingCommand,
  routeReplanPending,
  onApproveRouteReplan,
  onRejectRouteReplan,
  restrikePending,
  onApproveRestrike,
  bbox,
  bboxPickingEnabled,
  onToggleBboxPicking,
  onFocusBbox,
  patrolRoutePoints,
  patrolPointPickingEnabled,
  onTogglePatrolPointPicking,
  onClearPatrolRoutePoints,
  onGenerateRandomPatrolRoute,
  formationType,
  onFormationTypeChange,
  formationsPlan,
  onFormationsPlanChange,
  redFormationType,
  onRedFormationTypeChange,
  aircrafts,
  onAddAircraft,
  onEditAircraft,
  onRemoveAircraft,
  onUpdateAircraft,
  onModelChangeAircraft,
  onTakeoff,
  onFormationChange,
  onRtb,
  taskPhase,
  commandBusy,
  taskId,
  wsConnected,
  threatPointPickingEnabled,
  onToggleThreatPointPicking,
  onClearRandomThreatZones,
  onGenerateRandomThreatZones,
  threatZones,
  onRemoveThreatZone,
  subFormations,
  onExtractFormation,
  onMergeFormations,
  onApplyScalePreset,
  simUavCount,
  realUavCount,
  missionProgress = null,
  onApplySearchArea,
  searchRouteMode = 'lawnmower',
  onSearchRouteModeChange,
  avoidancePathAlgorithm = 'weighted_astar',
  onAvoidancePathAlgorithmChange,
}: ClusterControlSidebarProps) {
  const isTaskRunning = taskId !== null;
  const [activeTab, setActiveTab] = useState<SidebarTab>('setup');

  useEffect(() => {
    setActiveTab(isTaskRunning ? 'command' : 'setup');
  }, [isTaskRunning]);

  const blueAircrafts = useMemo(() => aircrafts.filter((a) => a.coalition === 'Blue'), [aircrafts]);
  const redAircrafts = useMemo(() => aircrafts.filter((a) => a.coalition === 'Red'), [aircrafts]);

  const configLocked = isTaskRunning;
  const isAvoidanceMission = presetMissionType === 'cluster_avoidance';
  const isSearchMission = presetMissionType === 'search';
  const isTrackStrikeMission = presetMissionType === 'track_strike';
  const friendlyCoalition = resolveFriendlyCoalition(presetMissionType);
  const friendlyDefaultFormationType = friendlyCoalition === 'Red' ? redFormationType : formationType;

  const formationValidation = useMemo(
    () => validateFormationsPlan(formationsPlan, aircrafts, friendlyCoalition),
    [aircrafts, formationsPlan, friendlyCoalition],
  );

  const effectiveSubFormations = useMemo(() => {
    const fromSimulation = filterFriendlySubFormations(subFormations, aircrafts, friendlyCoalition);
    if (fromSimulation.length > 0) {
      return fromSimulation;
    }
    if (!isTaskRunning) {
      return [];
    }
    return filterFriendlySubFormations(
      formationsPlanToSubFormations(formationsPlan),
      aircrafts,
      friendlyCoalition,
    );
  }, [aircrafts, formationsPlan, friendlyCoalition, isTaskRunning, subFormations]);

  const missionDone = Boolean(presetMissionType) && Boolean(decisionMode);
  // 突防避障只需红方编队；搜索/追踪仍需红蓝双方。
  const forcesDone = isAvoidanceMission
    ? redAircrafts.length > 0
    : blueAircrafts.length > 0 && redAircrafts.length > 0;
  const spaceDone = isValidOperationalBbox(bbox)
    && (!isAvoidanceMission || (patrolRoutePoints.length >= 2 && threatZones.length > 0));
  const formationsDone = formationValidation.valid;

  const canTakeoff = spaceDone && forcesDone && formationsDone;

  const handlePresetChange = (nextPreset: ClusterPresetMissionType) => {
    onPresetMissionTypeChange(nextPreset);
    const defaults = CLUSTER_PRESET_DEFAULTS[nextPreset];
    onFormationTypeChange(defaults.formation);
    onRedFormationTypeChange(defaults.redFormation);
    onExecutionModeChange(defaults.executionMode);
    onDecisionModeChange(defaults.decisionMode);
    onPresetMissionApplied?.(nextPreset);
  };

  const renderMissionStep = () => (
    <div className={ui.stepBody}>
      <div>
        <div className={ui.label}>任务类型</div>
        <select
          value={presetMissionType}
          disabled={configLocked}
          onChange={(e) => handlePresetChange(e.target.value as ClusterPresetMissionType)}
          className={`${ui.field} mt-1 disabled:opacity-50`}
        >
          {CLUSTER_PRESET_MISSION_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      <div>
        <div className={ui.label}>决策模式</div>
        <div className={`${ui.segmentRow} mt-1`}>
          {CLUSTER_DECISION_MODE_OPTIONS.map((o) => (
            <button
              key={o.value}
              type="button"
              disabled={configLocked}
              title={o.hint}
              onClick={() => onDecisionModeChange(o.value)}
              className={`${ui.segmentBtn} ${
                decisionMode === o.value ? ui.segmentActive : ui.segmentIdle
              } disabled:opacity-50`}
            >
              {DECISION_MODE_SHORT[o.value]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const isRedFriendlyMission = isRedFriendlyClusterPreset(presetMissionType);
  const blueForceLabel = isRedFriendlyMission ? '蓝方（敌方）' : '蓝方（我方）';
  const redForceLabel = isRedFriendlyMission ? '红方（我方）' : '红方（敌方）';
  const forcesConfigLocked = configLocked;

  const renderForcesStep = () => (
    <div className={isAvoidanceMission ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
      <CoalitionPanel
        coalition="Red"
        label={redForceLabel}
        count={redAircrafts.length}
        expectedCount={null}
        isMatched={redAircrafts.length > 0}
        canAdd={!forcesConfigLocked && redAircrafts.length < CLUSTER_FLEET_SIDE_MAX}
        onAdd={() => onAddAircraft('Red')}
        aircrafts={redAircrafts}
        canDelete={!forcesConfigLocked && redAircrafts.length > 1}
        isBaselineControlled={false}
        baselineType={redFormationType}
        onEdit={onEditAircraft}
        onRemove={onRemoveAircraft}
        onModelChange={!configLocked ? onModelChangeAircraft : undefined}
        flat
        splitColumn={!isAvoidanceMission}
      />

      {!isAvoidanceMission && (
        <CoalitionPanel
          coalition="Blue"
          label={blueForceLabel}
          count={blueAircrafts.length}
          expectedCount={null}
          isMatched={blueAircrafts.length > 0}
          canAdd={!forcesConfigLocked && blueAircrafts.length < CLUSTER_FLEET_SIDE_MAX}
          onAdd={() => onAddAircraft('Blue')}
          aircrafts={blueAircrafts}
          canDelete={!forcesConfigLocked && blueAircrafts.length > 1}
          isBaselineControlled={false}
          baselineType={formationType}
          onEdit={onEditAircraft}
          onRemove={onRemoveAircraft}
          onModelChange={!configLocked ? onModelChangeAircraft : undefined}
          flat
          splitColumn
        />
      )}
    </div>
  );

  const renderSpaceStep = () => (
    <div className={ui.stepBody}>
      {isSearchMission && (
        <div>
          <select
            value={searchRouteMode}
            disabled={configLocked}
            onChange={(e) => onSearchRouteModeChange?.(e.target.value as ClusterSearchRouteMode)}
            className={`${ui.field} disabled:opacity-50`}
          >
            {CLUSTER_SEARCH_ROUTE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </div>
      )}

      {isAvoidanceMission && (
        <div className="space-y-2">
          <div className="space-y-1">
            <span className={ui.label}>路径规划算法</span>
            <select
              value={avoidancePathAlgorithm ?? 'weighted_astar'}
              disabled={configLocked}
              onChange={(event) =>
                onAvoidancePathAlgorithmChange?.(
                  event.target.value as ClusterAvoidancePathAlgorithm,
                )
              }
              className={`${ui.field} disabled:opacity-50`}
            >
              {AVOIDANCE_ALGORITHM_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className={ui.label}>
              作战范围
              <span className="text-amber-400/90"> *</span>
            </span>
            {isValidOperationalBbox(bbox) && (
              <button
                type="button"
                onClick={onFocusBbox}
                className="text-[10px] text-slate-500 transition-colors hover:text-slate-300"
              >
                聚焦
              </button>
            )}
          </div>
          <div className={ui.segmentRow}>
            <button
              type="button"
              disabled={configLocked}
              onClick={onToggleBboxPicking}
              className={`${ui.segmentBtn} ${
                bboxPickingEnabled ? ui.segmentActive : ui.segmentIdle
              }`}
            >
              {bboxPickingEnabled ? '画框中…' : '地图画框'}
            </button>
          </div>
          {isValidOperationalBbox(bbox) ? (
            <div className="text-[10px] leading-relaxed text-slate-500">
              {bbox.minLat.toFixed(3)}~{bbox.maxLat.toFixed(3)}N，
              {bbox.minLon.toFixed(3)}~{bbox.maxLon.toFixed(3)}E
            </div>
          ) : (
            <div className="text-[10px] text-amber-400/80">请先在地图上画作战范围</div>
          )}
        </div>
      )}

      {isValidOperationalBbox(bbox) && isAvoidanceMission && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className={ui.label}>
              突防航线
              <span className="text-amber-400/90"> *</span>
            </span>
            {!configLocked && patrolRoutePoints.length > 0 && (
              <button
                type="button"
                onClick={onClearPatrolRoutePoints}
                className="text-[10px] text-slate-600 transition-colors hover:text-slate-400"
              >
                清空
              </button>
            )}
          </div>
          <div className={ui.segmentRow}>
            <button
              type="button"
              disabled={configLocked}
              onClick={onGenerateRandomPatrolRoute}
              className={`${ui.segmentBtn} ${ui.segmentIdle}`}
            >
              随机生成
            </button>
            <button
              type="button"
              disabled={configLocked}
              onClick={onTogglePatrolPointPicking}
              className={`${ui.segmentBtn} ${
                patrolPointPickingEnabled ? ui.segmentActive : ui.segmentIdle
              }`}
            >
              {patrolPointPickingEnabled ? '点选中…' : '地图点选'}
            </button>
          </div>
        </div>
      )}

      {isValidOperationalBbox(bbox) && isAvoidanceMission && (
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className={ui.label}>
              威胁区
              <span className="text-amber-400/90"> *</span>
              {threatZones.length > 0 && (
                <span className="ml-1 text-slate-500">({threatZones.length})</span>
              )}
            </span>
            <button
              type="button"
              onClick={onClearRandomThreatZones}
              disabled={threatZones.length === 0 || configLocked}
              className="text-[10px] text-slate-500 transition-colors hover:text-slate-300 disabled:opacity-40"
            >
              清空
            </button>
          </div>
          <div className={`${ui.segmentRow} mt-1`}>
            <button
              type="button"
              onClick={onGenerateRandomThreatZones}
              disabled={configLocked}
              className={`${ui.segmentBtn} ${ui.segmentIdle}`}
            >
              随机生成
            </button>
            <button
              type="button"
              onClick={onToggleThreatPointPicking}
              disabled={configLocked}
              className={`${ui.segmentBtn} ${
                threatPointPickingEnabled ? ui.segmentActive : ui.segmentIdle
              }`}
            >
              {threatPointPickingEnabled ? '结束点选' : '地图点选'}
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderFormationsStep = () => (
    <ClusterFormationTaskPanel
      aircrafts={aircrafts}
      formationsPlan={formationsPlan}
      onFormationsPlanChange={onFormationsPlanChange}
      defaultFormationType={friendlyDefaultFormationType}
      presetMissionType={presetMissionType}
      configLocked={configLocked}
      fieldClass={ui.field}
    />
  );

  const renderSetupPage = () => (
    <div className="divide-y divide-slate-800/50">
      <SetupReviewSection title="任务设定" done={missionDone} defaultOpen>
        {renderMissionStep()}
      </SetupReviewSection>
      <SetupReviewSection title="兵力配置" done={forcesDone} defaultOpen>
        {renderForcesStep()}
      </SetupReviewSection>
      {(isSearchMission || isAvoidanceMission) && (
        <SetupReviewSection title={isSearchMission ? '航迹规划模式' : '作战空间'} done={spaceDone} defaultOpen>
          {renderSpaceStep()}
        </SetupReviewSection>
      )}
      <SetupReviewSection title="编队分配" done={formationsDone} defaultOpen>
        {renderFormationsStep()}
      </SetupReviewSection>
    </div>
  );

  const renderFormationCommandSection = () => (
    <ClusterFormationCommandSection
      subFormations={effectiveSubFormations}
      formationType={friendlyDefaultFormationType}
      friendlyCoalition={friendlyCoalition}
      aircrafts={aircrafts}
      commandBusy={commandBusy}
      onFormationChange={onFormationChange}
      onExtractFormation={onExtractFormation}
      onMergeFormations={onMergeFormations}
    />
  );

  const renderSearchCommandTab = () => (
    <div className="space-y-2">
      <ClusterSearchCommandPanel
        taskPhase={taskPhase}
        decisionMode={decisionMode}
        missionProgress={missionProgress}
        commandBusy={commandBusy}
        wsConnected={wsConnected}
        onRtb={onRtb}
        onApplySearchArea={onApplySearchArea}
      />
      {renderFormationCommandSection()}
    </div>
  );

  const renderCommandTab = () => (
    <div className="space-y-2">
      {renderFormationCommandSection()}
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-hidden bg-slate-900/95">
      <div className="shrink-0 border-b border-slate-700/40 bg-gradient-to-b from-slate-800/40 to-transparent px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500/20 to-sky-600/5 ring-1 ring-sky-500/20">
              <Users className="h-4 w-4 text-sky-400" />
            </div>
            <div className="min-w-0">
              <div className="text-[12px] font-semibold tracking-tight text-slate-50">
                {isSearchMission ? '集群搜索' : '集群控制'}
              </div>
              {isTaskRunning && (
                <div className="mt-0.5 text-[10px] text-slate-500">
                  任务 #{taskId} · <span className="text-sky-400/90">{isSearchMission ? SEARCH_PHASE_LABELS[taskPhase] : PHASE_LABELS[taskPhase]}</span>
                  <span className="mx-1 text-slate-700">·</span>
                  {CLUSTER_PRESET_LABELS[presetMissionType]}
                  <span className="mx-0.5">/</span>
                  {CLUSTER_DECISION_LABELS[decisionMode]}
                </div>
              )}
            </div>
          </div>
          <StatusDot connected={wsConnected} />
        </div>
      </div>

      {restrikePending && !isSearchMission && (
        <div className="shrink-0 border-b border-rose-500/20 bg-rose-950/20 px-3.5 py-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-rose-200/90">二次打击待批准</div>
          <div className="text-[10px] text-rose-100/80">目标仍未摧毁，是否继续打击？</div>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              onClick={onApproveRestrike}
              className={`${ui.btnBase} ${ui.btnSuccess} px-2.5 py-1 text-[10px]`}
            >
              批准补打
            </button>
          </div>
        </div>
      )}

      {routeReplanPending && !isSearchMission && (
        <div className="shrink-0 border-b border-amber-500/20 bg-amber-950/20 px-3.5 py-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-amber-200/90">航路重规划待批准</div>
          <div className="text-[10px] text-amber-100/80">
            {routeReplanPending.reason === 'leader_entered_threat_zone'
              ? '编队进入威胁区，系统已生成新航路'
              : '系统建议变更突防航路'}
          </div>
          <div className="mt-1.5 flex gap-1.5">
            <button
              type="button"
              onClick={onApproveRouteReplan}
              className={`${ui.btnBase} ${ui.btnSuccess} px-2.5 py-1 text-[10px]`}
            >
              批准
            </button>
            <button
              type="button"
              onClick={onRejectRouteReplan}
              className={`${ui.btnBase} ${ui.btnGhost} px-2.5 py-1 text-[10px]`}
            >
              拒绝
            </button>
          </div>
        </div>
      )}

      {pendingCommands.length > 0 && (
        <div className="shrink-0 border-b border-amber-500/20 bg-amber-950/20 px-3.5 py-2.5">
          <div className="mb-1.5 text-[11px] font-medium text-amber-200/90">
            待批准 · {pendingCommands.length}
          </div>
          <div className="space-y-1.5">
            {pendingCommands.map((cmd) => (
              <div
                key={cmd.command_id}
                className="py-1.5"
              >
                <div className="text-[11px] text-amber-100/90">
                  {cmd.action === 'engage'
                    ? '交战请求'
                    : cmd.action === 'focus_recon'
                      ? '漏扫补位请求'
                      : cmd.action}
                </div>
                <div className="mt-1.5 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onApprovePendingCommand(cmd.command_id)}
                    className={`${ui.btnBase} ${ui.btnSuccess} px-2.5 py-1 text-[10px]`}
                  >
                    批准
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectPendingCommand(cmd.command_id)}
                    className={`${ui.btnBase} ${ui.btnGhost} px-2.5 py-1 text-[10px]`}
                  >
                    拒绝
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isTaskRunning && (
        <div className="shrink-0 px-3 py-2">
          <div className={ui.segmentRow}>
            <button
              type="button"
              onClick={() => setActiveTab('command')}
              className={`${ui.segmentBtn} gap-1 ${
                activeTab === 'command' ? ui.segmentActive : ui.segmentIdle
              }`}
            >
              <Zap className="h-3.5 w-3.5" /> 执行
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('setup')}
              className={`${ui.segmentBtn} gap-1 ${
                activeTab === 'setup' ? ui.segmentActive : ui.segmentIdle
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" /> 配置
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 py-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-slate-700/60">
        {(!isTaskRunning || activeTab === 'setup') && renderSetupPage()}
        {isTaskRunning && activeTab === 'command' && (isSearchMission ? renderSearchCommandTab() : renderCommandTab())}
      </div>

      {!isTaskRunning && (
        <div className="shrink-0 border-t border-slate-700/40 bg-slate-900/80 px-3 py-2.5 backdrop-blur-sm">
          <button
            type="button"
            onClick={onTakeoff}
            disabled={!canTakeoff || commandBusy}
            className={`${ui.btnBase} w-full py-2.5 text-[12px] font-semibold tracking-tight ${
              canTakeoff && !commandBusy
                ? 'bg-gradient-to-r from-sky-600 to-sky-500 text-white shadow-lg shadow-sky-950/35 hover:from-sky-500 hover:to-sky-400 hover:shadow-sky-900/40'
                : 'border border-slate-700/40 bg-slate-800/40 text-slate-500 shadow-none'
            }`}
          >
            {isSearchMission ? '开始搜索' : isTrackStrikeMission ? '开始追踪打击' : '开始任务'}
          </button>
        </div>
      )}
    </div>
  );
}

export default ClusterControlSidebar;
