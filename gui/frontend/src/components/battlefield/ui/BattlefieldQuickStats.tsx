import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Crosshair, Radar, Rocket, Swords } from 'lucide-react';
import type { Aircraft, BattlefieldCapabilities, BattlefieldEvent, Missile } from '@/types/battlefield';

interface BattlefieldQuickStatsProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  events: BattlefieldEvent[];
  capabilities?: BattlefieldCapabilities;
  simTime: number;
}

type SubsystemKey = Exclude<keyof BattlefieldCapabilities, 'event_counts' | 'missile_models'>;

const SUBSYSTEMS: Array<{ key: SubsystemKey; label: string }> = [
  { key: 'weapon_system', label: '武器/导弹系统' },
  { key: 'sensor_system', label: '传感器系统' },
  { key: 'communication_datalink', label: '通信/数据链' },
  { key: 'mission_path_formation', label: '任务/路径/编队' },
  { key: 'situation_awareness', label: '态势感知' },
  { key: 'tactics', label: '战术系统' },
  { key: 'coordination_explainer', label: '协同/解释/Shapley' },
  { key: 'countermeasures', label: '干扰弹/抗干扰' },
  { key: 'combat_effectiveness', label: '作战效能评估' },
  { key: 'rules', label: '规则/约束' },
];

function toEventCount(events: BattlefieldEvent[], fallback?: Record<string, number>): Record<string, number> {
  if (fallback && Object.keys(fallback).length > 0) {
    return fallback;
  }
  return events.reduce<Record<string, number>>((acc, e) => {
    acc[e.type] = (acc[e.type] || 0) + 1;
    return acc;
  }, {});
}

export default function BattlefieldQuickStats({
  aircrafts,
  missiles,
  events,
  capabilities = {},
  simTime,
}: BattlefieldQuickStatsProps) {
  const [collapsed, setCollapsed] = useState(false);

  const stats = useMemo(() => {
    const blueAll = aircrafts.filter((a) => a.coalition === 'blue');
    const redAll = aircrafts.filter((a) => a.coalition === 'red');
    const blueActive = blueAll.filter((a) => a.status === 'active').length;
    const redActive = redAll.filter((a) => a.status === 'active').length;
    const activeMissiles = missiles.filter((m) => m.status === 'active' || !m.status).length;

    const eventCount = toEventCount(events, capabilities.event_counts);
    const launches = eventCount.missile_launch || 0;
    const hits = eventCount.missile_hit || 0;
    const radarLocks = eventCount.radar_lock || 0;
    const radarLost = eventCount.radar_lost || 0;

    return {
      blueActive,
      redActive,
      blueTotal: blueAll.length,
      redTotal: redAll.length,
      blueLost: blueAll.length - blueActive,
      redLost: redAll.length - redActive,
      activeMissiles,
      launches,
      hits,
      hitRate: launches > 0 ? Math.round((hits / launches) * 100) : 0,
      radarLocks,
      radarLost,
    };
  }, [aircrafts, missiles, events, capabilities.event_counts]);

  const recentLaunches = useMemo(() => {
    return events
      .filter((e) => e.type === 'missile_launch')
      .slice(-3)
      .reverse()
      .map((e) => {
        const launcher = e.source_id || '未知飞机';
        const target = e.target_id || '未知目标';
        const model = (e.data?.missile_model as string) || '导弹';
        const guidance = (e.data?.guidance as string) || '';
        const guideLabel = guidance ? `(${guidance})` : '';
        return `${launcher} 发射 ${model}${guideLabel} -> ${target}`;
      });
  }, [events]);

  const recentSensors = useMemo(() => {
    return events
      .filter((e) => {
        if (e.type === 'radar_lock' || e.type === 'radar_lost' || e.type === 'rwr_alert' || e.type === 'maws_alert') {
          return true;
        }
        return e.type === 'communication' && e.data?.subsystem === 'sensor_system';
      })
      .slice(-3)
      .reverse()
      .map((e) => {
        const source = e.source_id || '未知飞机';
        if (e.type === 'radar_lock') return `${source} 雷达锁定 ${e.target_id || '目标'}`;
        if (e.type === 'radar_lost') return `${source} 丢失雷达锁定`;
        if (e.type === 'rwr_alert') return `${source} RWR 告警`;
        if (e.type === 'maws_alert') return `${source} MAWS 告警`;
        const radarTargets = Array.isArray(e.data?.radar_targets) ? e.data?.radar_targets.length : 0;
        return `${source} 雷达探测目标 ${radarTargets}`;
      });
  }, [events]);

  const subsystemRows = useMemo(() => {
    return SUBSYSTEMS.map(({ key, label }) => {
      const raw = capabilities[key] as { supported?: boolean; enabled?: boolean; active_units?: number } | undefined;
      return {
        label,
        supported: Boolean(raw?.supported),
        enabled: Boolean(raw?.enabled),
        activeUnits: raw?.active_units ?? 0,
      };
    });
  }, [capabilities]);

  const missileModels = capabilities.missile_models?.models || {};

  if (aircrafts.length === 0) {
    return null;
  }

  return (
    <div className="absolute right-4 top-4 z-30 w-[22rem] max-w-[calc(100vw-2rem)]">
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-md">
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 hover:bg-gray-50"
        >
          <div className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-blue-500" />
            <span className="text-xs font-bold text-gray-800">战场实时统计</span>
            <span className="text-[10px] text-gray-500">T+{simTime.toFixed(1)}s</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold">
              <span className="text-blue-600">{stats.blueActive}</span>
              <span className="mx-1 text-gray-300">:</span>
              <span className="text-red-600">{stats.redActive}</span>
            </span>
            {collapsed ? <ChevronDown className="h-4 w-4 text-gray-400" /> : <ChevronUp className="h-4 w-4 text-gray-400" />}
          </div>
        </button>

        {!collapsed && (
          <div className="max-h-[70vh] space-y-3 overflow-y-auto border-t border-gray-100 px-3 py-3">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-blue-100 bg-blue-50 px-2 py-1.5">
                <div className="text-[10px] text-gray-500">兵力存活</div>
                <div className="font-semibold text-blue-600">
                  蓝 {stats.blueActive}/{stats.blueTotal} | 红 {stats.redActive}/{stats.redTotal}
                </div>
              </div>
              <div className="rounded-lg border border-orange-100 bg-orange-50 px-2 py-1.5">
                <div className="text-[10px] text-gray-500">导弹态势</div>
                <div className="font-semibold text-orange-600">飞行中 {stats.activeMissiles}</div>
              </div>
              <div className="rounded-lg border border-green-100 bg-green-50 px-2 py-1.5">
                <div className="text-[10px] text-gray-500">命中率</div>
                <div className="font-semibold text-green-600">
                  {stats.hitRate}% ({stats.hits}/{stats.launches})
                </div>
              </div>
              <div className="rounded-lg border border-cyan-100 bg-cyan-50 px-2 py-1.5">
                <div className="text-[10px] text-gray-500">雷达锁定</div>
                <div className="font-semibold text-cyan-700">
                  +{stats.radarLocks} / 丢失 {stats.radarLost}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-gray-700">
                <Rocket className="h-3.5 w-3.5 text-orange-500" />
                发射链明细
              </div>
              {recentLaunches.length > 0 ? (
                recentLaunches.map((line, idx) => (
                  <div key={`${line}-${idx}`} className="rounded-md bg-orange-50 px-2 py-1 text-[11px] text-gray-700">
                    {line}
                  </div>
                ))
              ) : (
                <div className="rounded-md bg-gray-50 px-2 py-1 text-[11px] text-gray-500">暂无导弹发射事件</div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-gray-700">
                <Radar className="h-3.5 w-3.5 text-cyan-500" />
                传感器明细
              </div>
              {recentSensors.length > 0 ? (
                recentSensors.map((line, idx) => (
                  <div key={`${line}-${idx}`} className="rounded-md bg-cyan-50 px-2 py-1 text-[11px] text-gray-700">
                    {line}
                  </div>
                ))
              ) : (
                <div className="rounded-md bg-gray-50 px-2 py-1 text-[11px] text-gray-500">暂无雷达/RWR/MAWS事件</div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-gray-700">
                <Crosshair className="h-3.5 w-3.5 text-indigo-500" />
                子系统支持状态
              </div>
              <div className="grid grid-cols-1 gap-1.5 text-[11px] md:grid-cols-2">
                {subsystemRows.map((item) => (
                  <div key={item.label} className="rounded-md border border-gray-200 bg-gray-50 px-2 py-1">
                    <div className="text-gray-700">{item.label}</div>
                    <div className="text-gray-500">
                      {item.supported ? '支持' : '不支持'} / {item.enabled ? '已启用' : '未启用'} / 单元 {item.activeUnits}
                    </div>
                  </div>
                ))}
              </div>
              {Object.keys(missileModels).length > 0 && (
                <div className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600">
                  导弹制导统计: {Object.entries(missileModels).map(([k, v]) => `${k}:${v}`).join('  ')}
                </div>
              )}
              {(stats.blueLost > 0 || stats.redLost > 0) && (
                <div className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600">
                  战损统计: 蓝方 {stats.blueLost} / 红方 {stats.redLost}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
