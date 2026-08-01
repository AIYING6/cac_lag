import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  Minimize2,
  Monitor,
  Plane,
  Radar,
  Radio,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import { trainingService } from '@/services/trainingService';
import type { TrainingTask } from '@/types';
import type { ViewMode } from '@/types/battlefield';
import type { DisplayOptions } from '@/hooks/useBattlefieldState';

interface BattlefieldSidePanelProps {
  taskId?: number;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  wsConnected: boolean;
  display: DisplayOptions;
  onDisplayChange: (patch: Partial<DisplayOptions>) => void;
  onSetAllLayers: (visible: boolean) => void;
  selectedEntity: string | null;
  onFullscreenClick: () => void;
  onSelectTask: (taskId: number) => void;
}

function Toggle({
  checked,
  onChange,
  color = 'blue',
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  color?: string;
}) {
  const bg: Record<string, string> = {
    blue: 'bg-blue-500',
    green: 'bg-green-500',
    red: 'bg-red-500',
    purple: 'bg-purple-500',
    yellow: 'bg-yellow-500',
    cyan: 'bg-cyan-500',
  };

  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-10 rounded-full transition-all duration-200 ${checked ? bg[color] || bg.blue : 'bg-gray-300'}`}
    >
      <div
        className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow-sm transition-all duration-200 ${checked ? 'left-[22px]' : 'left-[3px]'}`}
      />
    </button>
  );
}

function Section({
  title,
  icon: Icon,
  iconColor,
  badge,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  icon: any;
  iconColor: string;
  badge?: string | number;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center justify-between px-3.5 py-2.5 transition-colors hover:bg-gray-100/80"
      >
        <div className="flex items-center gap-2.5">
          <div className={`rounded-lg bg-gradient-to-br p-1.5 shadow-sm ${iconColor}`}>
            <Icon className="h-3.5 w-3.5 text-white" />
          </div>
          <span className="text-[13px] font-semibold text-gray-700">{title}</span>
          {badge !== undefined && (
            <span className="rounded-full bg-gray-200 px-1.5 py-px text-[11px] font-bold text-gray-500">
              {badge}
            </span>
          )}
        </div>
        <ChevronDown className={`h-3.5 w-3.5 text-gray-400 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>
      <div className={`overflow-hidden transition-all duration-200 ${expanded ? 'max-h-[800px]' : 'max-h-0'}`}>
        <div className="border-t border-gray-100 px-3 py-2.5">{children}</div>
      </div>
    </div>
  );
}

const statusDot: Record<string, string> = {
  running: 'bg-green-500 animate-pulse',
  completed: 'bg-blue-500',
  paused: 'bg-yellow-500',
  pending: 'bg-gray-400',
  failed: 'bg-red-500',
  stopped: 'bg-gray-400',
};

const statusLabel: Record<string, string> = {
  running: '运行中',
  completed: '已完成',
  paused: '已暂停',
  pending: '等待中',
  failed: '失败',
  stopped: '已停止',
};

function DataSourceContent({
  taskId,
  onSelectTask,
}: {
  taskId?: number;
  onSelectTask: (id: number) => void;
}) {
  const [tasks, setTasks] = useState<TrainingTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!loaded) {
      void loadTasks();
    }
  }, [loaded]);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const response = await trainingService.getTasks({ page: 1, size: 50 });
      setTasks(response.items);
    } catch {
      setTasks([]);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  };

  const filtered = useMemo(() => {
    if (!query) return tasks;
    const lowered = query.toLowerCase();
    return tasks.filter(
      (task) => task.name.toLowerCase().includes(lowered) || task.algorithm.toLowerCase().includes(lowered),
    );
  }, [tasks, query]);

  return (
    <div className="space-y-2">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="搜索任务..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-8 pr-2 text-[12px] text-gray-700 placeholder-gray-400 transition-all focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <button
          type="button"
          onClick={() => void loadTasks()}
          className="rounded-lg border border-gray-200 bg-white p-2 transition-colors hover:bg-gray-50"
          title="刷新"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-gray-400 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="max-h-48 space-y-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-gray-200">
        {loading && !loaded ? (
          <div className="py-6 text-center">
            <RefreshCw className="mx-auto mb-1.5 h-5 w-5 animate-spin text-gray-300" />
            <span className="text-[11px] text-gray-400">加载中...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-6 text-center">
            <Database className="mx-auto mb-1.5 h-5 w-5 text-gray-300" />
            <span className="text-[11px] text-gray-400">{query ? '没有匹配的任务' : '暂无训练任务'}</span>
          </div>
        ) : (
          filtered.map((task) => {
            const isCurrent = taskId === task.id;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onSelectTask(task.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-all ${
                  isCurrent
                    ? 'border border-blue-200 bg-blue-50'
                    : 'border border-transparent bg-white hover:border-gray-200 hover:bg-gray-50'
                }`}
              >
                <div className={`h-2 w-2 flex-shrink-0 rounded-full ${statusDot[task.status] || 'bg-gray-400'}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-medium text-gray-800">{task.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-gray-400">
                    <span>{task.algorithm}</span>
                    <span>{statusLabel[task.status] || task.status}</span>
                  </div>
                </div>
                {isCurrent && (
                  <span className="flex-shrink-0 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-600">
                    当前
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function BattlefieldSidePanel({
  taskId,
  viewMode,
  onViewModeChange,
  wsConnected,
  display,
  onDisplayChange,
  onSetAllLayers,
  selectedEntity,
  onFullscreenClick,
  onSelectTask,
}: BattlefieldSidePanelProps) {
  void onViewModeChange;
  void selectedEntity;

  const [sections, setSections] = useState<Set<string>>(new Set(['display']));
  const toggle = (key: string) =>
    setSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const on = (key: string) => sections.has(key);

  const layers: { key: keyof DisplayOptions; label: string; icon: any; color: string }[] = [
    { key: 'showRadar', label: '雷达', icon: Radar, color: 'blue' },
    { key: 'showCommunicationLinks', label: '通信链路', icon: Radio, color: 'purple' },
  ];

  const layerIconColors: Record<string, { on: string; off: string }> = {
    blue: { on: 'text-blue-500', off: 'text-gray-400' },
    green: { on: 'text-green-500', off: 'text-gray-400' },
    red: { on: 'text-red-500', off: 'text-gray-400' },
    purple: { on: 'text-purple-500', off: 'text-gray-400' },
    yellow: { on: 'text-yellow-500', off: 'text-gray-400' },
    cyan: { on: 'text-cyan-500', off: 'text-gray-400' },
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-gray-100 px-4 pb-3 pt-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 p-2 shadow-sm">
            <Plane className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-bold leading-tight text-gray-800">指挥面板</h2>
            <p className="mt-0.5 truncate text-[11px] text-gray-400">
              {taskId ? `任务 #${taskId}` : '态势感知'}
            </p>
          </div>
          {wsConnected && <div className="h-2.5 w-2.5 flex-shrink-0 rounded-full bg-green-500 animate-pulse" />}
        </div>
        <button
          type="button"
          onClick={onFullscreenClick}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[12px] font-medium text-gray-600 transition-colors hover:bg-gray-100"
          title="收起面板 (F)"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          收起面板
        </button>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2.5 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-gray-200">
        <Section
          title="数据源"
          icon={Monitor}
          iconColor="from-indigo-500 to-blue-600"
          expanded={on('source')}
          onToggle={() => toggle('source')}
        >
          <DataSourceContent taskId={taskId} onSelectTask={onSelectTask} />
        </Section>

        <Section
          title="显示控制"
          icon={Settings}
          iconColor="from-purple-500 to-violet-600"
          expanded={on('display')}
          onToggle={() => toggle('display')}
        >
          <div className="space-y-3">
            <div className="space-y-1">
              {layers.map(({ key, label, icon: Icon, color }) => {
                const iconColor = layerIconColors[color] || layerIconColors.blue;
                return (
                  <div key={key} className="flex items-center justify-between px-1 py-1.5">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-3.5 w-3.5 transition-colors ${display[key] ? iconColor.on : iconColor.off}`} />
                      <span className={`text-[13px] ${display[key] ? 'text-gray-700' : 'text-gray-400'}`}>{label}</span>
                    </div>
                    <Toggle checked={display[key] as boolean} onChange={(value) => onDisplayChange({ [key]: value })} color={color} />
                  </div>
                );
              })}
            </div>

            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => onSetAllLayers(true)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-green-200 bg-green-50 py-2 text-[12px] font-medium text-green-600 transition-colors hover:bg-green-100"
              >
                <Eye className="h-3.5 w-3.5" />
                全显
              </button>
              <button
                type="button"
                onClick={() => onSetAllLayers(false)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 py-2 text-[12px] font-medium text-gray-500 transition-colors hover:bg-gray-100"
              >
                <EyeOff className="h-3.5 w-3.5" />
                全隐
              </button>
            </div>

          </div>
        </Section>

      </div>
    </div>
  );
}
