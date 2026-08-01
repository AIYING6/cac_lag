import type {
  ClusterMissionProgress,
  ClusterPresetMissionType,
  ClusterTaskPhase,
} from '@/types/clusterControl';

const PHASE_LABELS: Record<ClusterTaskPhase, string> = {
  idle: '待命',
  takeoff: '起飞',
  patrol: '巡逻',
  detect: '探测',
  engage: '交战',
  rtb: '返航',
  completed: '已完成',
};

export type ClusterMissionProgressPanelProps = {
  missionProgress: ClusterMissionProgress | null;
  presetMissionType: ClusterPresetMissionType;
  taskPhase: ClusterTaskPhase;
  visible?: boolean;
  compact?: boolean;
};

export default function ClusterMissionProgressPanel({
  missionProgress,
  presetMissionType,
  taskPhase,
  visible = true,
  compact = false,
}: ClusterMissionProgressPanelProps) {
  if (!visible || !missionProgress) return null;

  const { search, avoidance, strike } = missionProgress;
  const phaseBadge = taskPhase !== 'completed' ? PHASE_LABELS[taskPhase] : undefined;
  const searchActive = Boolean(
    search?.enabled
    || (presetMissionType === 'search' && typeof search?.coverage_percent === 'number'),
  );

  if (compact) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-3 border-l border-slate-700/60 pl-3 text-[10px]">
        <span className="shrink-0 text-slate-500">任务进度</span>
        {phaseBadge && (
          <span className="shrink-0 rounded bg-sky-950/60 px-1 py-0.5 text-sky-300">{phaseBadge}</span>
        )}
        {presetMissionType === 'search' && searchActive && (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-slate-400">覆盖率</span>
            <div className="h-1 min-w-[60px] flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full ${search.target_met ? 'bg-emerald-500' : 'bg-sky-500'}`}
                style={{ width: `${Math.min(100, search.coverage_percent ?? 0)}%` }}
              />
            </div>
            <span className={`shrink-0 ${search.target_met ? 'text-emerald-400' : 'text-sky-300'}`}>
              {search.coverage_percent ?? 0}%
            </span>
            {taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number' && (
              <span className="shrink-0 text-sky-300">
                返航 {Math.round(missionProgress.rtb_progress * 100)}%
              </span>
            )}
            {typeof missionProgress.targets_identified === 'number' && (
              <span className="shrink-0 text-violet-300">
                识别 {missionProgress.targets_identified}
                {typeof missionProgress.targets_required === 'number'
                  ? `/${missionProgress.targets_required}`
                  : ''}
              </span>
            )}
            <span className="hidden shrink-0 text-slate-500 sm:inline">
              {search.covered_cells ?? 0}/{search.total_cells ?? 0}
            </span>
          </div>
        )}
        {presetMissionType === 'cluster_avoidance' && avoidance && (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="shrink-0 text-slate-400">
              {taskPhase === 'rtb' ? '返航' : '航路'}
            </span>
            <div className="h-1 min-w-[60px] flex-1 overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full ${taskPhase === 'rtb' ? 'bg-sky-500' : 'bg-amber-500'}`}
                style={{
                  width: `${Math.min(
                    100,
                    (taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number'
                      ? missionProgress.rtb_progress
                      : avoidance.route_progress ?? 0) * 100,
                  )}%`,
                }}
              />
            </div>
            <span className="shrink-0 text-sky-300">
              {Math.round(
                (taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number'
                  ? missionProgress.rtb_progress
                  : avoidance.route_progress ?? 0) * 100,
              )}
              %
            </span>
          </div>
        )}
        {presetMissionType === 'track_strike' && strike && (() => {
          const strikeTotal =
            strike.targets_total
            ?? strike.targets_required
            ?? (strike.targets_destroyed ?? 0) + (strike.targets_alive ?? 0);
          const identified =
            strike.targets_identified
            ?? missionProgress.targets_identified;
          const identifyRequired =
            strike.targets_required
            ?? missionProgress.targets_required;
          return (
          <div className="flex shrink-0 items-center gap-3 text-slate-300">
            <span>目标 {strikeTotal}</span>
            {typeof identified === 'number' && (
              <span className="text-violet-300">
                识别 {identified}
                {typeof identifyRequired === 'number' ? `/${identifyRequired}` : ''}
              </span>
            )}
            <span className="text-rose-400">毁 {strike.targets_destroyed ?? 0}</span>
            <span className="text-amber-300">存 {strike.targets_alive ?? 0}</span>
            {strike.mission_complete && <span className="text-emerald-400">已达成</span>}
            {taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number' && (
              <span className="text-sky-300">返航 {Math.round(missionProgress.rtb_progress * 100)}%</span>
            )}
          </div>
          );
        })()}
      </div>
    );
  }

  return (
    <div className="border-b border-slate-700/80 bg-[#071018] px-3 py-2">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-200">任务进度</span>
        {phaseBadge && (
          <span className="rounded bg-sky-950/60 px-1.5 py-0.5 text-[10px] text-sky-300">{phaseBadge}</span>
        )}
      </div>
      {presetMissionType === 'search' && searchActive && (
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>区域覆盖率</span>
            <span className={search.target_met ? 'text-emerald-400' : 'text-sky-300'}>
              {search.coverage_percent ?? 0}%
              {search.target_met ? ' · 达标' : ` / 目标 ${Math.round((search.target_ratio ?? 0.85) * 100)}%`}
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${search.target_met ? 'bg-emerald-500' : 'bg-sky-500'}`}
              style={{ width: `${Math.min(100, search.coverage_percent ?? 0)}%` }}
            />
          </div>
        </div>
      )}
      {presetMissionType === 'cluster_avoidance' && avoidance && (
        <div>
          <div className="mb-0.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>{taskPhase === 'rtb' ? '返航进度' : '突防航路进度'}</span>
            <span className="text-sky-300">
              {Math.round(
                (taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number'
                  ? missionProgress.rtb_progress
                  : avoidance.route_progress ?? 0) * 100,
              )}
              %
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${taskPhase === 'rtb' ? 'bg-sky-500' : 'bg-amber-500'}`}
              style={{
                width: `${Math.min(
                  100,
                  (taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number'
                    ? missionProgress.rtb_progress
                    : avoidance.route_progress ?? 0) * 100,
                )}%`,
              }}
            />
          </div>
        </div>
      )}
      {presetMissionType === 'track_strike' && strike && (() => {
        const strikeTotal =
          strike.targets_total
          ?? strike.targets_required
          ?? (strike.targets_destroyed ?? 0) + (strike.targets_alive ?? 0);
        const identified =
          strike.targets_identified
          ?? missionProgress.targets_identified;
        const identifyRequired =
          strike.targets_required
          ?? missionProgress.targets_required;
        return (
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] text-slate-300">
          <span>目标 {strikeTotal}</span>
          {typeof identified === 'number' && (
            <span className="text-violet-300">
              识别 {identified}
              {typeof identifyRequired === 'number' ? `/${identifyRequired}` : ''}
            </span>
          )}
          <span className="text-rose-400">已摧毁 {strike.targets_destroyed ?? 0}</span>
          <span className="text-amber-300">存活 {strike.targets_alive ?? 0}</span>
          {strike.mission_complete && <span className="text-emerald-400">毁伤目标已达成</span>}
          {taskPhase === 'rtb' && typeof missionProgress.rtb_progress === 'number' && (
            <span className="text-sky-300">返航 {Math.round(missionProgress.rtb_progress * 100)}%</span>
          )}
        </div>
        );
      })()}
    </div>
  );
}
