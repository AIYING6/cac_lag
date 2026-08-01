/**
 * 资源监控组件
 * 实时显示训练任务的 CPU / GPU / 内存使用率
 */
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Cpu, HardDrive, Activity, Gauge } from 'lucide-react'
import { trainingService } from '@/services/trainingService'

interface ResourceMonitorProps {
  taskId: number
}

interface ResourceSnapshot {
  timestamp: string
  cpu: number
  gpu: number
  memory: number
  gpuMemory: number
}

export default function ResourceMonitor({ taskId }: ResourceMonitorProps) {
  const [history, setHistory] = useState<ResourceSnapshot[]>([])

  const { data: statusData, isLoading } = useQuery({
    queryKey: ['task-status', taskId],
    queryFn: () => trainingService.getTaskStatus(taskId),
    enabled: !!taskId,
    refetchInterval: 3000,
  })

  useEffect(() => {
    if (!statusData?.running || !statusData.resource_usage) return
    const ru = statusData.resource_usage
    const snap: ResourceSnapshot = {
      timestamp: new Date().toLocaleTimeString(),
      cpu: ru.cpu_percent ?? 0,
      gpu: ru.gpu_percent ?? 0,
      memory: ru.memory_percent ?? 0,
      gpuMemory: ru.gpu_memory_percent ?? 0,
    }
    setHistory(prev => [...prev, snap].slice(-30))
  }, [statusData])

  const getBarColor = (pct: number) => {
    if (pct < 50) return 'bg-green-500'
    if (pct < 80) return 'bg-yellow-500'
    return 'bg-red-500'
  }

  const latest = history.length > 0 ? history[history.length - 1] : null

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center gap-2 text-gray-500">
          <Activity className="w-4 h-4 animate-spin" />
          <span className="text-sm">加载资源监控...</span>
        </div>
      </div>
    )
  }

  if (!statusData?.running) {
    return null
  }

  const metrics = [
    { label: 'CPU', value: latest?.cpu ?? 0, icon: Cpu, color: 'blue' },
    { label: 'GPU', value: latest?.gpu ?? 0, icon: Gauge, color: 'green' },
    { label: '内存', value: latest?.memory ?? 0, icon: HardDrive, color: 'purple' },
    { label: 'GPU内存', value: latest?.gpuMemory ?? 0, icon: HardDrive, color: 'orange' },
  ]

  return (
    <div className="bg-white rounded-xl border-2 border-gray-200 shadow-lg p-5">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
        <h3 className="text-sm font-semibold text-gray-700">实时资源监控</h3>
        {statusData.elapsed_time && (
          <span className="ml-auto text-xs text-gray-500">运行时间: {statusData.elapsed_time}</span>
        )}
      </div>
      <div className="grid grid-cols-4 gap-4">
        {metrics.map(m => {
          const Icon = m.icon
          return (
            <div key={m.label} className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Icon className="w-4 h-4 text-gray-500" />
                  <span className="text-xs text-gray-600">{m.label}</span>
                </div>
                <span className="text-sm font-bold text-gray-900">{m.value.toFixed(1)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${getBarColor(m.value)}`}
                  style={{ width: `${Math.min(100, m.value)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
