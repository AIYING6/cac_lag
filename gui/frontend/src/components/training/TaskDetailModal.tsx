/**
 * 训练任务详情模态框
 * 显示任务完整信息、配置、进度和操作
 */
import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { parseUTCDate } from '@/utils/date'
import {
  X,
  Play,
  Square,
  Clock,
  Activity,
  CheckCircle2,
  XCircle,
  Cpu,
  Zap,
  Settings,
  FileText,
  BarChart3,
  Copy,
  RefreshCw,
  Loader2,
  Calendar,
  Timer,
  TrendingUp,
  Target,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { trainingService } from '@/services/trainingService'
import type { TrainingTask } from '@/types'

// ============================================================
//                        类型定义
// ============================================================

interface TaskDetailModalProps {
  task: TrainingTask | null
  isOpen: boolean
  onClose: () => void
}

// ============================================================
//                        主组件
// ============================================================

export default function TaskDetailModal({ task, isOpen, onClose }: TaskDetailModalProps) {
  const queryClient = useQueryClient()
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['info', 'progress']))

  // 获取任务实时状态（使用 getTask 端点轮询）
  const { data: taskStatus, isLoading: isLoadingStatus } = useQuery({
    queryKey: ['task-status', task?.id],
    queryFn: () => task ? trainingService.getTask(task.id) : null,
    enabled: isOpen && !!task && task.status === 'running',
    refetchInterval: task?.status === 'running' ? 3000 : false,
  })

  // 获取任务统计指标（使用 getTaskStats 端点）
  const { data: taskMetrics } = useQuery({
    queryKey: ['task-metrics', task?.id],
    queryFn: () => task ? trainingService.getTaskStats(task.id) : null,
    enabled: isOpen && !!task,
    staleTime: 10000,
  })

  // 启动任务
  const startMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.startTask(taskId),
    onSuccess: () => {
      toast.success('任务启动成功')
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      queryClient.invalidateQueries({ queryKey: ['task-status', task?.id] })
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '启动失败')
    },
  })

  // 停止任务
  const stopMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.stopTask(taskId),
    onSuccess: () => {
      toast.success('任务已停止')
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '停止失败')
    },
  })

  // ==================== 辅助函数 ====================
  
  const toggleSection = (section: string) => {
    setExpandedSections(prev => {
      const newSet = new Set(prev)
      if (newSet.has(section)) {
        newSet.delete(section)
      } else {
        newSet.add(section)
      }
      return newSet
    })
  }

  const getStatusConfig = (status: TrainingTask['status']) => {
    const configs: Record<string, { color: string; icon: typeof Clock; label: string; bgGradient: string }> = {
      pending: { 
        color: 'bg-gray-100 text-gray-700 border-gray-300', 
        icon: Clock, 
        label: '等待中',
        bgGradient: 'from-gray-50 to-gray-100'
      },
      starting: {
        color: 'bg-cyan-100 text-cyan-700 border-cyan-300',
        icon: Activity,
        label: '启动中',
        bgGradient: 'from-cyan-50 to-cyan-100'
      },
      running: { 
        color: 'bg-green-100 text-green-700 border-green-300', 
        icon: Activity, 
        label: '运行中',
        bgGradient: 'from-green-50 to-emerald-100'
      },
      paused: { 
        color: 'bg-yellow-100 text-yellow-700 border-yellow-300', 
        icon: Clock, 
        label: '已暂停',
        bgGradient: 'from-yellow-50 to-amber-100'
      },
      completed: { 
        color: 'bg-blue-100 text-blue-700 border-blue-300', 
        icon: CheckCircle2, 
        label: '已完成',
        bgGradient: 'from-blue-50 to-indigo-100'
      },
      failed: { 
        color: 'bg-red-100 text-red-700 border-red-300', 
        icon: XCircle, 
        label: '失败',
        bgGradient: 'from-red-50 to-rose-100'
      },
      cancelled: { 
        color: 'bg-gray-100 text-gray-700 border-gray-300', 
        icon: XCircle, 
        label: '已取消',
        bgGradient: 'from-gray-50 to-slate-100'
      },
    }
    return configs[status] || configs.pending
  }

  const formatDate = (dateString?: string | null) => {
    if (!dateString) return '-'
    return parseUTCDate(dateString).toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  }

  const formatDuration = (start?: string | null, end?: string | null) => {
    if (!start) return '-'
    const startTime = parseUTCDate(start).getTime()
    const endTime = end ? parseUTCDate(end).getTime() : Date.now()
    const diff = endTime - startTime
    if (diff < 0) return '-'
    
    const hours = Math.floor(diff / (1000 * 60 * 60))
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))
    const seconds = Math.floor((diff % (1000 * 60)) / 1000)
    
    if (hours > 0) {
      return `${hours}小时 ${minutes}分钟`
    } else if (minutes > 0) {
      return `${minutes}分钟 ${seconds}秒`
    }
    return `${seconds}秒`
  }

  const copyConfig = () => {
    if (task?.config) {
      navigator.clipboard.writeText(JSON.stringify(task.config, null, 2))
      toast.success('配置已复制到剪贴板')
    }
  }

  // ==================== 渲染 ====================
  
  if (!isOpen || !task) return null

  const statusConfig = getStatusConfig(task.status)
  const StatusIcon = statusConfig.icon
  const progress = Math.round(task.progress_percent ?? 0)

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* 头部 - 渐变背景 */}
        <div className={`bg-gradient-to-r ${statusConfig.bgGradient} px-6 py-5 border-b border-gray-200`}>
          <div className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className={`p-3 rounded-xl ${statusConfig.color} border shadow-sm`}>
                <StatusIcon className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {task.name || '未命名任务'}
                </h2>
                <div className="flex items-center gap-3 mt-2">
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusConfig.color} border`}>
                    {statusConfig.label}
                  </span>
                  <span className="text-sm text-gray-600 font-mono">
                    #{task.id}
                  </span>
                  <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs font-medium">
                    {task.algorithm?.toUpperCase()}
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/50 rounded-xl transition-colors"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* 进度条 */}
          {task.status === 'running' && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-gray-600">训练进度</span>
                <span className="font-bold text-gray-900">{progress}%</span>
              </div>
              <div className="h-3 bg-white/50 rounded-full overflow-hidden shadow-inner">
                <div
                  className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full transition-all duration-500 relative"
                  style={{ width: `${progress}%` }}
                >
                  <div className="absolute inset-0 bg-white/20 animate-pulse" />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 快捷操作按钮 */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200 flex items-center gap-3">
          {(task.status === 'pending' || task.status === 'failed' || task.status === 'cancelled') && (
            <button
              onClick={() => startMutation.mutate(task.id)}
              disabled={startMutation.isPending}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center gap-2 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {startMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              启动训练
            </button>
          )}
          {task.status === 'running' && (
            <button
              onClick={() => {
                if (confirm('确定要停止训练吗？停止后无法恢复。')) {
                  stopMutation.mutate(task.id)
                }
              }}
              disabled={stopMutation.isPending}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg flex items-center gap-2 text-sm font-medium transition-colors disabled:opacity-50"
            >
              {stopMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Square className="w-4 h-4" />
              )}
              停止训练
            </button>
          )}
          <button
            onClick={copyConfig}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <Copy className="w-4 h-4" />
            复制配置
          </button>
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ['task-status', task.id] })}
            className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            刷新
          </button>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* 基本信息 */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <button
              onClick={() => toggleSection('info')}
              className="w-full px-5 py-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <FileText className="w-5 h-5 text-blue-600" />
                <span className="font-semibold text-gray-900">基本信息</span>
              </div>
              {expandedSections.has('info') ? (
                <ChevronUp className="w-5 h-5 text-gray-400" />
              ) : (
                <ChevronDown className="w-5 h-5 text-gray-400" />
              )}
            </button>
            {expandedSections.has('info') && (
              <div className="p-5 grid grid-cols-2 md:grid-cols-3 gap-4">
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Target className="w-4 h-4" />
                    场景
                  </div>
                  <p className="font-medium text-gray-900 font-mono text-sm">
                    {(task.config as any)?.scenario_name || `场景#${task.scenario_id ?? '-'}`}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Cpu className="w-4 h-4" />
                    算法
                  </div>
                  <p className="font-medium text-gray-900">{task.algorithm?.toUpperCase()}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Calendar className="w-4 h-4" />
                    创建时间
                  </div>
                  <p className="font-medium text-gray-900 text-sm">{formatDate(task.created_at)}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Play className="w-4 h-4" />
                    开始时间
                  </div>
                  <p className="font-medium text-gray-900 text-sm">{formatDate(task.started_at)}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <Timer className="w-4 h-4" />
                    运行时长
                  </div>
                  <p className="font-medium text-gray-900 text-sm">
                    {formatDuration(task.started_at, task.finished_at)}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                    <TrendingUp className="w-4 h-4" />
                    最佳奖励
                  </div>
                  <p className="font-medium text-gray-900">
                    {task.best_reward?.toFixed(2) || '-'}
                  </p>
                </div>
                {task.finished_at && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
                      <CheckCircle2 className="w-4 h-4" />
                      结束时间
                    </div>
                    <p className="font-medium text-gray-900 text-sm">{formatDate(task.finished_at)}</p>
                  </div>
                )}
                {task.description && (
                  <div className="col-span-full bg-blue-50 rounded-lg p-3">
                    <div className="text-blue-600 text-sm mb-1">描述</div>
                    <p className="text-gray-700">{task.description}</p>
                  </div>
                )}
                {task.error_message && (
                  <div className="col-span-full bg-red-50 rounded-lg p-3">
                    <div className="text-red-600 text-sm font-medium mb-1">错误信息</div>
                    <p className="text-red-700 text-sm font-mono whitespace-pre-wrap">{task.error_message}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 训练进度 */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <button
              onClick={() => toggleSection('progress')}
              className="w-full px-5 py-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <BarChart3 className="w-5 h-5 text-green-600" />
                <span className="font-semibold text-gray-900">训练进度</span>
              </div>
              {expandedSections.has('progress') ? (
                <ChevronUp className="w-5 h-5 text-gray-400" />
              ) : (
                <ChevronDown className="w-5 h-5 text-gray-400" />
              )}
            </button>
            {expandedSections.has('progress') && (
              <div className="p-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="text-center p-4 bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl">
                    <div className="text-3xl font-bold text-blue-600">
                      {task.current_episode || 0}
                    </div>
                    <div className="text-sm text-blue-600 mt-1">当前回合</div>
                  </div>
                  <div className="text-center p-4 bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl">
                    <div className="text-3xl font-bold text-purple-600">
                      {task.total_episodes || 0}
                    </div>
                    <div className="text-sm text-purple-600 mt-1">总回合数</div>
                  </div>
                  <div className="text-center p-4 bg-gradient-to-br from-green-50 to-green-100 rounded-xl">
                    <div className="text-3xl font-bold text-green-600">
                      {progress}%
                    </div>
                    <div className="text-sm text-green-600 mt-1">完成进度</div>
                  </div>
                  <div className="text-center p-4 bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl">
                    <div className="text-3xl font-bold text-orange-600">
                      {task.best_reward?.toFixed(1) || '-'}
                    </div>
                    <div className="text-sm text-orange-600 mt-1">最佳奖励</div>
                  </div>
                </div>

                {/* 实时状态 */}
                {task.status === 'running' && taskStatus && (
                  <div className="mt-4 p-4 bg-green-50 rounded-xl border border-green-200">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                      <span className="text-green-700 font-medium">实时状态</span>
                      {isLoadingStatus && (
                        <Loader2 className="w-4 h-4 animate-spin text-green-600" />
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-green-600">当前回合：</span>
                        <span className="font-medium">{taskStatus.current_episode ?? '-'}</span>
                      </div>
                      <div>
                        <span className="text-green-600">进度：</span>
                        <span className="font-medium">{Math.round(taskStatus.progress_percent ?? 0)}%</span>
                      </div>
                      <div>
                        <span className="text-green-600">平均奖励：</span>
                        <span className="font-medium">{taskStatus.avg_reward?.toFixed(2) ?? '-'}</span>
                      </div>
                      <div>
                        <span className="text-green-600">胜率：</span>
                        <span className="font-medium">{taskStatus.win_rate != null ? `${(taskStatus.win_rate * 100).toFixed(1)}%` : '-'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 配置详情 */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
            <button
              onClick={() => toggleSection('config')}
              className="w-full px-5 py-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Settings className="w-5 h-5 text-purple-600" />
                <span className="font-semibold text-gray-900">配置详情</span>
              </div>
              {expandedSections.has('config') ? (
                <ChevronUp className="w-5 h-5 text-gray-400" />
              ) : (
                <ChevronDown className="w-5 h-5 text-gray-400" />
              )}
            </button>
            {expandedSections.has('config') && (
              <div className="p-5">
                {task.config ? (
                  <div className="bg-gray-900 rounded-lg p-4 overflow-auto max-h-[300px]">
                    <pre className="text-sm font-mono text-green-400 whitespace-pre-wrap">
                      {JSON.stringify(task.config, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    暂无配置信息
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 训练指标 */}
          {taskMetrics && (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
              <button
                onClick={() => toggleSection('metrics')}
                className="w-full px-5 py-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Zap className="w-5 h-5 text-yellow-600" />
                  <span className="font-semibold text-gray-900">训练指标</span>
                </div>
                {expandedSections.has('metrics') ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>
              {expandedSections.has('metrics') && (
                <div className="p-5">
                  <div className="bg-gray-50 rounded-lg p-4">
                    <pre className="text-sm font-mono text-gray-700 whitespace-pre-wrap">
                      {JSON.stringify(taskMetrics, null, 2)}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
