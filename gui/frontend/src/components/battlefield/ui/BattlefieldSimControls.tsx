/**
 * 仿真播放控制条 - 浮动在主视图底部
 * 播放/暂停 · 倍速 · 重置 · 时间/回合/步数显示
 */

import {
  Play,
  Pause,
  RotateCcw,
  FastForward,
  Clock,
  Hash,
  Layers,
} from 'lucide-react';

interface BattlefieldSimControlsProps {
  isPlaying: boolean;
  simulationSpeed: number;
  simTime: number;
  currentStep: number;
  currentEpisode: number;
  onPlayPause: () => void;
  onReset: () => void;
  onSpeedChange: (speed: number) => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10];

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
}

export default function BattlefieldSimControls({
  isPlaying,
  simulationSpeed,
  simTime,
  currentStep,
  currentEpisode,
  onPlayPause,
  onReset,
  onSpeedChange,
}: BattlefieldSimControlsProps) {
  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-4 py-2 bg-white/95 backdrop-blur-md rounded-xl border border-gray-200 shadow-xl">
      {/* 播放/暂停 */}
      <button
        onClick={onPlayPause}
        className={`p-2 rounded-lg transition-all ${
          isPlaying
            ? 'bg-blue-600 text-white shadow-sm hover:bg-blue-700'
            : 'bg-gray-100 text-gray-600 hover:bg-blue-50 hover:text-blue-600'
        }`}
        title={isPlaying ? '暂停' : '播放'}
      >
        {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>

      {/* 重置 */}
      <button
        onClick={onReset}
        className="p-2 rounded-lg bg-gray-100 text-gray-500 hover:bg-red-50 hover:text-red-500 transition-all"
        title="重置"
      >
        <RotateCcw className="w-4 h-4" />
      </button>

      <div className="w-px h-6 bg-gray-200" />

      {/* 倍速选择 */}
      <div className="flex items-center gap-1">
        <FastForward className="w-3.5 h-3.5 text-gray-400" />
        {SPEED_OPTIONS.map(speed => (
          <button
            key={speed}
            onClick={() => onSpeedChange(speed)}
            className={`px-2 py-1 rounded-md text-xs font-semibold transition-all ${
              simulationSpeed === speed
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700'
            }`}
          >
            {speed}x
          </button>
        ))}
      </div>

      <div className="w-px h-6 bg-gray-200" />

      {/* 时间显示 */}
      <div className="flex items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 text-gray-600">
          <Clock className="w-3.5 h-3.5 text-blue-500" />
          <span className="font-mono font-semibold min-w-[56px]">{formatTime(simTime)}</span>
        </div>
        {currentEpisode > 0 && (
          <div className="flex items-center gap-1 text-gray-500">
            <Layers className="w-3 h-3" />
            <span className="font-medium">E{currentEpisode}</span>
          </div>
        )}
        {currentStep > 0 && (
          <div className="flex items-center gap-1 text-gray-500">
            <Hash className="w-3 h-3" />
            <span className="font-medium">{currentStep}</span>
          </div>
        )}
      </div>
    </div>
  );
}
