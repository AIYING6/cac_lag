/**
 * 战场态势底部状态栏（浅色主题版）
 * 显示连接状态、训练进度、实体统计、键盘快捷键
 */

import { useState, useMemo } from 'react';
import {
  Wifi,
  WifiOff,
  Plane,
  Rocket,
  Activity,
  Keyboard,
  X,
  TrendingUp,
} from 'lucide-react';
import type { Aircraft, Missile } from '@/types/battlefield';
import type { TrainingProgress } from '@/hooks/useBattlefieldState';

interface BattlefieldStatusBarProps {
  wsConnected: boolean;
  aircrafts: Aircraft[];
  missiles: Missile[];
  trainingProgress?: TrainingProgress;
  fps?: number;
}

// 快捷键帮助弹窗
function ShortcutsPopup({ onClose }: { onClose: () => void }) {
  const shortcuts = [
    { key: '1', desc: '2D 场景视图' },
    { key: '2', desc: '3D 场景视图' },
    { key: 'F', desc: '全屏切换' },
    { key: 'T', desc: '事件时间线' },
    { key: 'I', desc: '信息面板' },
    { key: 'Esc', desc: '取消选择' },
  ];

  return (
    <div className="absolute bottom-full right-0 mb-2 w-72 bg-white border border-gray-200 rounded-xl shadow-2xl p-4 z-50">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-bold text-gray-800 flex items-center gap-2">
          <Keyboard className="w-4 h-4 text-blue-500" />
          键盘快捷键
        </h4>
        <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded-lg transition-colors">
          <X className="w-3.5 h-3.5 text-gray-400" />
        </button>
      </div>
      <div className="space-y-1.5">
        {shortcuts.map(({ key, desc }) => (
          <div key={key} className="flex items-center justify-between text-xs">
            <span className="text-gray-500">{desc}</span>
            <kbd className="px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-gray-600 font-mono text-xs min-w-[28px] text-center">
              {key}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BattlefieldStatusBar({
  wsConnected,
  aircrafts,
  missiles,
  trainingProgress,
  fps = 0,
}: BattlefieldStatusBarProps) {
  const [showShortcuts, setShowShortcuts] = useState(false);

  const stats = useMemo(() => {
    const blueActive = aircrafts.filter(a => a.coalition === 'blue' && a.status === 'active').length;
    const redActive = aircrafts.filter(a => a.coalition === 'red' && a.status === 'active').length;
    const activeMissiles = missiles.filter(m => m.status === 'active' || !m.status).length;
    return { blueActive, redActive, activeMissiles };
  }, [aircrafts, missiles]);

  const tp = trainingProgress;

  return (
    <div className="h-9 bg-white rounded-xl border border-gray-200 shadow-sm flex items-center px-4 text-xs text-gray-500 gap-1.5 select-none">
      {/* 连接状态 */}
      <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${
        wsConnected ? 'text-green-600 bg-green-50' : 'text-gray-400 bg-gray-50'
      }`}>
        {wsConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
        <span className="font-medium">{wsConnected ? '已连接' : '未连接'}</span>
      </div>

      <div className="w-px h-4 bg-gray-200" />

      {/* 实体统计 */}
      <div className="flex items-center gap-3 px-2">
        <div className="flex items-center gap-1">
          <Plane className="w-3 h-3 text-blue-500" />
          <span className="text-blue-600 font-semibold">{stats.blueActive}</span>
          <span className="text-gray-300 mx-0.5">vs</span>
          <span className="text-red-600 font-semibold">{stats.redActive}</span>
          <Plane className="w-3 h-3 text-red-500" />
        </div>
        {stats.activeMissiles > 0 && (
          <div className="flex items-center gap-1">
            <Rocket className="w-3 h-3 text-orange-500" />
            <span className="text-orange-600 font-semibold">{stats.activeMissiles}</span>
          </div>
        )}
      </div>

      {/* 训练进度 */}
      {tp && tp.episode > 0 && (
        <>
          <div className="w-px h-4 bg-gray-200" />
          <div className="flex items-center gap-3 px-2">
            <div className="flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-blue-500" />
              <span className="text-gray-400">回合</span>
              <span className="text-blue-600 font-semibold">{tp.episode}</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-gray-400">奖励</span>
              <span className={`font-semibold ${tp.reward >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                {tp.reward.toFixed(1)}
              </span>
            </div>
            {tp.loss !== null && (
              <div className="flex items-center gap-1">
                <span className="text-gray-400">损失</span>
                <span className="text-yellow-600 font-semibold">{tp.loss.toFixed(3)}</span>
              </div>
            )}
          </div>
        </>
      )}

      {/* 右侧区域 */}
      <div className="flex-1" />

      {/* FPS */}
      {fps > 0 && (
        <>
          <div className="flex items-center gap-1 px-2">
            <Activity className="w-3 h-3" />
            <span className={fps > 30 ? 'text-green-600' : fps > 15 ? 'text-yellow-600' : 'text-red-500'}>
              {fps} FPS
            </span>
          </div>
          <div className="w-px h-4 bg-gray-200" />
        </>
      )}

      {/* 快捷键 */}
      <div className="relative">
        <button
          onClick={() => setShowShortcuts(!showShortcuts)}
          className="flex items-center gap-1 px-2.5 py-1 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <Keyboard className="w-3 h-3" />
          <span>快捷键</span>
        </button>
        {showShortcuts && <ShortcutsPopup onClose={() => setShowShortcuts(false)} />}
      </div>
    </div>
  );
}
