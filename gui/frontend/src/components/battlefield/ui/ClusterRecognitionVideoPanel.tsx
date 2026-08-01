import { X, Video } from 'lucide-react';

import type { RecognitionWindowInfo } from '@/types/clusterControl';

export type ClusterRecognitionVideoPanelProps = {
  windows: RecognitionWindowInfo[];
  onClose: (windowId: string) => void;
};

export function ClusterRecognitionVideoPanel({ windows, onClose }: ClusterRecognitionVideoPanelProps) {
  if (windows.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[500]">
      <div className="pointer-events-auto absolute right-3 top-3 flex max-h-[calc(100%-1.5rem)] w-72 flex-col gap-2 overflow-y-auto">
        {windows.map((window, index) => (
          <div
            key={window.window_id}
            className="overflow-hidden rounded-lg border border-cyan-500/40 bg-slate-950/95 shadow-2xl shadow-cyan-900/30"
            style={{ marginTop: index > 0 ? 0 : undefined }}
          >
            <div className="flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/40 px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <Video className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold text-cyan-100">
                    {window.bda ? '毁伤评估' : '目标识别'} · {window.target_id}
                  </div>
                  <div className="truncate text-[9px] text-cyan-300/70">
                    {window.target_type} · 置信度 {(window.confidence * 100).toFixed(0)}%
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onClose(window.window_id)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="关闭视频窗口"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="relative aspect-video bg-gradient-to-br from-slate-900 via-slate-950 to-cyan-950">
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="mx-auto mb-1 flex h-8 w-8 items-center justify-center rounded-full bg-cyan-500/15 ring-1 ring-cyan-500/30">
                    <Video className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="text-[10px] font-medium text-cyan-200">视频回传模拟</div>
                  <div className="mt-0.5 text-[9px] text-slate-500">
                    {window.position.lat?.toFixed(4)}, {window.position.lon?.toFixed(4)}
                  </div>
                </div>
              </div>
              <div className="absolute bottom-0 left-0 right-0 bg-black/50 px-2 py-1 text-[9px] text-slate-300">
                已匹配目标 · 高度 {window.position.alt?.toFixed(0) ?? '--'} m
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ClusterRecognitionVideoPanel;
