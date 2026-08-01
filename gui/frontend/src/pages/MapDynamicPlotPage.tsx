import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'

export default function MapDynamicPlotPage() {
  const navigate = useNavigate()

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-gray-50">
      <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-white/95 px-3 py-2 backdrop-blur">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-gray-800 transition-colors hover:bg-gray-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回
          </button>
          <div className="text-[13px] font-semibold text-gray-700">态势符号标绘（原版集成）</div>
        </div>

        <a
          className="flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-[13px] font-medium text-gray-700 transition-colors hover:bg-gray-50"
          href="/map-dynamic-plot/Map.html"
          target="_blank"
          rel="noreferrer"
          title="新窗口打开"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          新窗口
        </a>
      </div>

      <div className="min-h-0 flex-1">
        <iframe
          title="map-dynamic-plot"
          src="/map-dynamic-plot/Map.html"
          className="h-full w-full border-0"
          referrerPolicy="no-referrer"
        />
      </div>
    </div>
  )
}

