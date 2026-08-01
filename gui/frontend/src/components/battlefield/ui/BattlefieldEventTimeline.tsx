import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Clock,
  Crosshair,
  Filter,
  Flame,
  Navigation,
  Plane,
  Radar,
  Radio,
  Rocket,
  Shield,
  Target,
  X,
  Zap,
} from 'lucide-react';
import type { BattlefieldEvent, EventPriority } from '@/types/battlefield';
import {
  formatEventMessageWithCombatDetails,
  getEventCombatDetails,
} from '@/components/battlefield/utils/eventCombatDetails';

interface BattlefieldEventTimelineProps {
  events: BattlefieldEvent[];
  onClose: () => void;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEventClick?: (event: BattlefieldEvent) => void;
}

const eventConfig: Record<string, {
  icon: any;
  color: string;
  bgColor: string;
  label: string;
}> = {
  missile_launch: { icon: Rocket, color: 'text-orange-500', bgColor: 'bg-orange-50', label: '导弹发射' },
  missile_hit: { icon: Target, color: 'text-red-500', bgColor: 'bg-red-50', label: '导弹命中' },
  missile_miss: { icon: Crosshair, color: 'text-slate-400', bgColor: 'bg-slate-50', label: '导弹脱靶' },
  aircraft_destroyed: { icon: Flame, color: 'text-red-600', bgColor: 'bg-red-50', label: '目标摧毁' },
  aircraft_damaged: { icon: AlertTriangle, color: 'text-amber-500', bgColor: 'bg-amber-50', label: '目标受损' },
  radar_lock: { icon: Crosshair, color: 'text-cyan-500', bgColor: 'bg-cyan-50', label: '雷达锁定' },
  radar_lost: { icon: Crosshair, color: 'text-slate-400', bgColor: 'bg-slate-50', label: '锁定丢失' },
  radar_track_count_change: { icon: Radar, color: 'text-cyan-500', bgColor: 'bg-cyan-50', label: '雷达跟踪变化' },
  radar_detected_target_ids: { icon: Radar, color: 'text-cyan-500', bgColor: 'bg-cyan-50', label: '雷达探测' },
  irst_detected_target_ids: { icon: Target, color: 'text-orange-500', bgColor: 'bg-orange-50', label: 'IRST 探测' },
  eo_locked_target: { icon: Crosshair, color: 'text-emerald-500', bgColor: 'bg-emerald-50', label: 'EO 锁定' },
  fusion_track_added: { icon: Shield, color: 'text-indigo-500', bgColor: 'bg-indigo-50', label: '融合航迹' },
  rwr_alert: { icon: AlertTriangle, color: 'text-amber-500', bgColor: 'bg-amber-50', label: 'RWR 告警' },
  maws_alert: { icon: AlertTriangle, color: 'text-red-500', bgColor: 'bg-red-50', label: 'MAWS 告警' },
  communication: { icon: Radio, color: 'text-blue-500', bgColor: 'bg-blue-50', label: '传感器共享' },
  countermeasure_deploy: { icon: Zap, color: 'text-yellow-500', bgColor: 'bg-yellow-50', label: '释放干扰' },
  formation_change: { icon: Navigation, color: 'text-blue-500', bgColor: 'bg-blue-50', label: '编队变更' },
  mission_assigned: { icon: Target, color: 'text-green-500', bgColor: 'bg-green-50', label: '任务分配' },
  tactic_change: { icon: Shield, color: 'text-purple-500', bgColor: 'bg-purple-50', label: '战术变更' },
  fuel_warning: { icon: AlertTriangle, color: 'text-amber-500', bgColor: 'bg-amber-50', label: '燃料告警' },
  fuel_exhausted: { icon: AlertTriangle, color: 'text-red-600', bgColor: 'bg-red-50', label: '燃料耗尽' },
  safe_return: { icon: Plane, color: 'text-green-500', bgColor: 'bg-green-50', label: '安全返航' },
  episode_start: { icon: Zap, color: 'text-green-500', bgColor: 'bg-green-50', label: '回合开始' },
  episode_end: { icon: Clock, color: 'text-slate-400', bgColor: 'bg-slate-50', label: '回合结束' },
};

const priorityBorder: Record<EventPriority, string> = {
  low: 'border-l-slate-300',
  medium: 'border-l-blue-400',
  high: 'border-l-amber-400',
  critical: 'border-l-red-500',
};

function formatEventTime(timestamp: number): string {
  const minutes = Math.floor(timestamp / 60);
  const seconds = Math.floor(timestamp % 60);
  const centiseconds = Math.floor((timestamp % 1) * 100);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`;
}

function EventCombatMeta({ event }: { event: BattlefieldEvent }) {
  const details = getEventCombatDetails(event);
  if (!details.hasDetails) return null;

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {details.damage !== null && (
        <span className="rounded border border-red-200 bg-red-50 px-1 text-[10px] text-red-600">
          伤害 {details.damage.toFixed(1)}
        </span>
      )}
      {details.currentHp !== null && details.maxHp !== null && details.maxHp > 0 && (
        <span className="rounded border border-amber-200 bg-amber-50 px-1 text-[10px] text-amber-700">
          当前生命 {details.currentHp.toFixed(1)}/{details.maxHp.toFixed(1)}
        </span>
      )}
      {!(details.currentHp !== null && details.maxHp !== null && details.maxHp > 0) && details.hpPct !== null && (
        <span className="rounded border border-amber-200 bg-amber-50 px-1 text-[10px] text-amber-700">
          当前生命 {details.hpPct.toFixed(0)}%
        </span>
      )}
    </div>
  );
}

export default function BattlefieldEventTimeline({
  events,
  onClose,
  isExpanded,
  onToggleExpand,
  onEventClick,
}: BattlefieldEventTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [filterPriority, setFilterPriority] = useState<EventPriority | 'all'>('all');
  const [filterCoalition, setFilterCoalition] = useState<'all' | 'red' | 'blue'>('all');

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      if (filterPriority !== 'all' && event.priority !== filterPriority) return false;
      if (filterCoalition !== 'all' && event.coalition !== filterCoalition) return false;
      return true;
    });
  }, [events, filterCoalition, filterPriority]);

  const eventCounts = useMemo(() => {
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    events.forEach((event) => {
      counts[event.priority] = (counts[event.priority] || 0) + 1;
    });
    return counts;
  }, [events]);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [autoScroll, filteredEvents.length]);

  if (!isExpanded) {
    return (
      <div className="absolute bottom-4 left-0 right-0 z-30">
        <div className="mx-4 overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-md">
          <button
            type="button"
            onClick={onToggleExpand}
            className="flex w-full items-center justify-between px-4 py-2.5 transition-colors hover:bg-gray-50"
          >
            <div className="flex items-center gap-3">
              <Clock className="h-4 w-4 text-blue-500" />
              <span className="text-sm font-medium text-gray-700">战况</span>
              <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-500">
                {events.length}/{events.length}
              </span>
              {eventCounts.critical > 0 && (
                <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-500">
                  严重 {eventCounts.critical}
                </span>
              )}
            </div>
            <ChevronUp className="h-4 w-4 text-gray-400" />
          </button>

          {events.length > 0 && (
            <div className="space-y-1 px-4 pb-2.5">
              {events.slice(-3).map((event) => {
                const config = eventConfig[event.type] || eventConfig.communication;
                const Icon = config.icon;
                const eventMessage = formatEventMessageWithCombatDetails(event);
                return (
                  <div
                    key={event.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs transition-opacity hover:opacity-80 ${config.bgColor}`}
                    onClick={() => onEventClick?.(event)}
                  >
                    <Icon className={`h-3 w-3 flex-shrink-0 ${config.color}`} />
                    <span className="w-12 flex-shrink-0 font-mono text-gray-400">{formatEventTime(event.timestamp)}</span>
                    <span className={`break-words ${config.color}`}>{eventMessage}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="absolute bottom-4 left-0 right-0 z-30" style={{ height: '280px' }}>
      <div className="mx-4 flex h-full flex-col overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50/80 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4 text-blue-500" />
            <span className="text-sm font-bold text-gray-700">战况</span>
            <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-500">
              {filteredEvents.length}/{events.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <Filter className="h-3 w-3 text-gray-400" />
              <select
                value={filterPriority}
                onChange={(event) => setFilterPriority(event.target.value as EventPriority | 'all')}
                className="cursor-pointer rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-600 focus:border-blue-400 focus:outline-none"
              >
                <option value="all">全部等级</option>
                <option value="critical">严重</option>
                <option value="high">重要</option>
                <option value="medium">一般</option>
                <option value="low">低</option>
              </select>
              <select
                value={filterCoalition}
                onChange={(event) => setFilterCoalition(event.target.value as 'all' | 'red' | 'blue')}
                className="cursor-pointer rounded-lg border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-600 focus:border-blue-400 focus:outline-none"
              >
                <option value="all">全部阵营</option>
                <option value="blue">蓝方</option>
                <option value="red">红方</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setAutoScroll(!autoScroll)}
              className={`rounded-lg border px-2 py-0.5 text-xs transition-colors ${
                autoScroll ? 'border-blue-200 bg-blue-50 text-blue-600' : 'border-gray-200 bg-gray-100 text-gray-500'
              }`}
            >
              自动滚动
            </button>

            <button type="button" onClick={onToggleExpand} className="rounded-lg p-1 transition-colors hover:bg-gray-100">
              <ChevronDown className="h-4 w-4 text-gray-400" />
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1 transition-colors hover:bg-gray-100">
              <X className="h-4 w-4 text-gray-400" />
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-gray-200"
          onScroll={() => {
            if (!scrollRef.current) return;
            const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
            setAutoScroll(scrollHeight - scrollTop - clientHeight < 50);
          }}
        >
          {filteredEvents.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-gray-400">
              <Clock className="mb-2 h-8 w-8 opacity-30" />
              <span className="text-sm">暂无战况事件</span>
              <span className="mt-1 text-xs text-gray-300">等待仿真运行中的事件...</span>
            </div>
          ) : (
            <div className="space-y-0.5 p-2">
              {filteredEvents.map((event) => {
                const config = eventConfig[event.type] || eventConfig.communication;
                const Icon = config.icon;
                const eventMessage = formatEventMessageWithCombatDetails(event);
                return (
                  <div
                    key={event.id}
                    className={`group flex cursor-pointer items-start gap-2 rounded-lg border-l-2 px-3 py-1.5 transition-colors hover:bg-gray-50 ${priorityBorder[event.priority]}`}
                    onClick={() => onEventClick?.(event)}
                  >
                    <div className={`mt-0.5 flex-shrink-0 rounded p-1 ${config.bgColor}`}>
                      <Icon className={`h-3 w-3 ${config.color}`} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="flex-shrink-0 font-mono text-xs text-gray-400">
                          {formatEventTime(event.timestamp)}
                        </span>
                        <span className={`text-xs font-medium ${config.color}`}>
                          {config.label}
                        </span>
                        {event.coalition && (
                          <span
                            className={`rounded border px-1 text-xs ${
                              event.coalition === 'blue'
                                ? 'border-blue-100 bg-blue-50 text-blue-500'
                                : 'border-red-100 bg-red-50 text-red-500'
                            }`}
                          >
                            {event.coalition === 'blue' ? '蓝' : '红'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 transition-colors group-hover:text-gray-700">
                        {eventMessage}
                      </p>
                      <EventCombatMeta event={event} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-gray-100 bg-gray-50/50 px-4 py-1.5 text-xs text-gray-400">
          <span>总计: {events.length}</span>
          {eventCounts.critical > 0 && <span className="text-red-500">严重: {eventCounts.critical}</span>}
          {eventCounts.high > 0 && <span className="text-amber-500">重要: {eventCounts.high}</span>}
        </div>
      </div>
    </div>
  );
}
