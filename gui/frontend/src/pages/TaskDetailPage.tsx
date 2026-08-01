/**
 * 训练任务详情页
 * 独立路由页面 /tasks/:taskId
 * 总统级 UI：framer-motion 动画 + 渐变装饰 + 玻璃态卡片
 */
import { useState, useMemo, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { trainingService } from '@/services/trainingService'
import { parseUTCDate } from '@/utils/date'
import { getTaskProgressPercent, formatProgressPercent } from '@/utils/training'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Play,
  Square,
  Loader2,
  TrendingUp,
  Gauge,
  Terminal,
  Activity,
  Clock,
  Rocket,
  AlertCircle,
  Map,
  Download,
  Settings,
  Monitor,
  Target,
  Shield,
  ChevronRight,
} from 'lucide-react'
import toast from 'react-hot-toast'

// 子组件
import ResourceMonitor from '@/components/task-detail/ResourceMonitor'
import TrainingMetrics from '@/components/task-detail/TrainingMetrics'
import LogStream from '@/components/task-detail/LogStream'
import CheckpointManager from '@/components/task-detail/CheckpointManager'
import EvalRenderer from '@/components/task-detail/EvalRenderer'
import TacticsStats from '@/components/task-detail/TacticsStats'
import BattleStats from '@/components/task-detail/BattleStats'
import Scene3DDemo from '@/components/battlefield/demo/Scene3DDemo'

// 动画变体
const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.08 } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 100, damping: 15 } },
}

export default function TaskDetailPage() {
  const { taskId } = useParams<{ taskId: string }>()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<string>('metrics')

  // 动态刷新间隔
  const [refetchInterval, setRefetchInterval] = useState<number | false>(false)

  const { data: task, isLoading } = useQuery({
    queryKey: ['task', taskId],
    queryFn: () => trainingService.getTask(Number(taskId)),
    enabled: !!taskId,
    refetchInterval,
  })

  useEffect(() => {
    if (task?.status === 'running' || task?.status === 'starting') {
      setRefetchInterval(5000)
    } else if (task?.status === 'paused') {
      setRefetchInterval(15000)
    } else {
      setRefetchInterval(false)
    }
  }, [task?.status])

  // 获取 episodes 用于训练曲线
  const { data: episodes } = useQuery({
    queryKey: ['episodes', taskId, 'chart'],
    queryFn: () => trainingService.getEpisodes(Number(taskId), { skip: 0, limit: 1000 }),
    enabled: !!taskId,
    refetchInterval: task?.status === 'running' ? 5000 : false,
  })

  // 启动
  const startMutation = useMutation({
    mutationFn: () => trainingService.startTask(Number(taskId)),
    onSuccess: () => {
      toast.success('任务已启动')
      queryClient.invalidateQueries({ queryKey: ['task', taskId] })
      queryClient.invalidateQueries({ queryKey: ['episodes', taskId] })
    },
    onError: (error: any) => toast.error(error?.response?.data?.detail || '启动失败'),
  })

  // 停止
  const stopMutation = useMutation({
    mutationFn: () => trainingService.stopTask(Number(taskId)),
    onSuccess: () => {
      toast.success('任务已停止')
      queryClient.invalidateQueries({ queryKey: ['task', taskId] })
    },
    onError: () => toast.error('停止失败'),
  })

  // 暂停
  const pauseMutation = useMutation({
    mutationFn: () => trainingService.pauseTask(Number(taskId)),
    onSuccess: () => {
      toast.success('任务已暂停')
      queryClient.invalidateQueries({ queryKey: ['task', taskId] })
    },
    onError: (error: any) => toast.error(error?.response?.data?.detail || '暂停失败'),
  })

  // 恢复
  const resumeMutation = useMutation({
    mutationFn: () => trainingService.resumeTask(Number(taskId)),
    onSuccess: () => {
      toast.success('任务已恢复')
      queryClient.invalidateQueries({ queryKey: ['task', taskId] })
      queryClient.invalidateQueries({ queryKey: ['episodes', taskId] })
    },
    onError: (error: any) => toast.error(error?.response?.data?.detail || '恢复失败'),
  })

  // 计算进度
  const calculatedProgress = useMemo(() => (task ? getTaskProgressPercent(task) : 0), [task])

  // 运行时长
  const formatElapsedTime = useMemo(() => {
    if (!task?.started_at) return '0h 0m'
    const start = parseUTCDate(task.started_at).getTime()
    const end = task.finished_at ? parseUTCDate(task.finished_at).getTime() : Date.now()
    const diff = (end - start) / 1000
    if (diff < 0) return '0h 0m'
    const h = Math.floor(diff / 3600)
    const m = Math.floor((diff % 3600) / 60)
    return `${h}h ${m}m`
  }, [task])

  // 预估剩余时间
  const estimatedTimeRemaining = useMemo(() => {
    if (!task?.started_at || !task?.status || task.status !== 'running') return null
    const progress = calculatedProgress
    if (progress <= 0) return null
    const start = parseUTCDate(task.started_at).getTime()
    const elapsed = (Date.now() - start) / 1000
    if (elapsed <= 0) return null
    const totalEstimated = (elapsed / progress) * 100
    const remaining = totalEstimated - elapsed
    if (remaining <= 0 || !isFinite(remaining)) return null
    const h = Math.floor(remaining / 3600)
    const m = Math.floor((remaining % 3600) / 60)
    if (h > 0) return `~${h}h ${m}m`
    return `~${m}m`
  }, [task, calculatedProgress])

  const normalizedTaskWinRate = useMemo(() => {
    if (task?.win_rate == null || Number.isNaN(task.win_rate)) return null
    if (task.win_rate > 1) return Math.max(0, Math.min(1, task.win_rate / 100))
    return Math.max(0, Math.min(1, task.win_rate))
  }, [task?.win_rate])

  const episodeWinSummary = useMemo(() => {
    if (!episodes || episodes.length === 0) return null
    const gamesWithResult = episodes.filter(ep => ep.win != null)
    if (gamesWithResult.length === 0) return null
    const wins = gamesWithResult.filter(ep => ep.win === true).length
    return { wins, total: gamesWithResult.length }
  }, [episodes])

  const fallbackEpisodeWinRate = useMemo(() => {
    if (!episodeWinSummary) return null
    return episodeWinSummary.wins / episodeWinSummary.total
  }, [episodeWinSummary])

  const displayWinRate = normalizedTaskWinRate ?? fallbackEpisodeWinRate
  const winRateSubValue = episodeWinSummary ? `胜/总: ${episodeWinSummary.wins}/${episodeWinSummary.total}` : undefined

  const formattedProgress = useMemo(() => formatProgressPercent(calculatedProgress), [calculatedProgress])

  // 状态工具
  const getStatusColor = (status: string) => {
    const map: Record<string, string> = {
      pending: 'bg-slate-800 text-slate-400 border-slate-700',
      starting: 'bg-cyan-900/30 text-cyan-400 border-cyan-700/50',
      running: 'bg-green-900/30 text-green-400 border-green-700/50',
      paused: 'bg-yellow-900/30 text-yellow-400 border-yellow-700/50',
      completed: 'bg-blue-900/30 text-blue-400 border-blue-700/50',
      failed: 'bg-red-900/30 text-red-400 border-red-700/50',
      cancelled: 'bg-slate-800 text-slate-400 border-slate-700',
    }
    return map[status] || map.pending
  }
  const getStatusLabel = (status: string) => {
    const map: Record<string, string> = {
      pending: '等待中', starting: '启动中', running: '运行中', paused: '已暂停',
      completed: '已完成', failed: '失败', cancelled: '已取消',
    }
    return map[status] || status
  }

  const getStatusGradient = (status: string) => {
    const map: Record<string, string> = {
      pending: 'from-gray-500 to-gray-600',
      starting: 'from-cyan-500 to-cyan-600',
      running: 'from-green-500 to-emerald-600',
      paused: 'from-yellow-500 to-amber-600',
      completed: 'from-blue-500 to-indigo-600',
      failed: 'from-red-500 to-rose-600',
      cancelled: 'from-gray-500 to-gray-600',
    }
    return map[status] || map.pending
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="relative w-20 h-20 mx-auto mb-6">
            <div className="absolute inset-0 rounded-full border-4 border-slate-700" />
            <div className="absolute inset-0 rounded-full border-4 border-cyan-500 border-t-transparent animate-spin" />
            <Rocket className="absolute inset-0 m-auto w-8 h-8 text-cyan-400" />
          </div>
          <p className="text-slate-400 font-medium text-lg">加载任务信息...</p>
        </motion.div>
      </div>
    )
  }

  if (!task) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-900">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-md"
        >
          <div className="w-20 h-20 bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg border border-slate-700">
            <AlertCircle className="w-10 h-10 text-slate-500" />
          </div>
          <h2 className="text-2xl font-bold text-slate-200 mb-2">任务不存在</h2>
          <p className="text-slate-400 mb-8">该任务可能已被删除或不存在</p>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-2 px-6 py-3 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl font-semibold shadow-lg transition-all"
          >
            <ArrowLeft className="w-5 h-5" />
            返回任务列表
          </Link>
        </motion.div>
      </div>
    )
  }

  const tabs = [
    { id: 'metrics', label: '训练指标', icon: TrendingUp },
    { id: 'logs', label: '实时日志', icon: Terminal },
    { id: 'checkpoints', label: '模型检查点', icon: Download },
    { id: 'eval-render', label: '评估渲染', icon: Monitor },
    { id: 'tactics-stats', label: '战术统计', icon: Target },
    { id: 'battle-stats', label: '战场统计', icon: Shield },
    { id: 'config', label: '配置详情', icon: Settings },
    { id: 'battlefield', label: '战场态势', icon: Map },
  ]

  const scenarioName = (task?.config as any)?.scenario_name || ''

  // 关键指标卡片配置 - 深色主题
  const metricCards = [
    {
      label: '训练进度',
      value: formattedProgress,
      subValue: `${task.current_episode || 0} / ${task.total_episodes || 0} 回合`,
      icon: TrendingUp,
      gradient: 'from-green-900/30 to-green-800/20',
      border: 'border-green-700/30',
      iconBg: 'bg-green-600',
      valueColor: 'text-green-400',
      hasProgress: true,
    },
    {
      label: '平均奖励',
      value: task.avg_reward?.toFixed(2) ?? '0.00',
      subValue: task.best_reward != null ? `Best: ${task.best_reward.toFixed(2)}` : undefined,
      icon: Gauge,
      gradient: 'from-orange-900/30 to-orange-800/20',
      border: 'border-orange-700/30',
      iconBg: 'bg-orange-500',
      valueColor: (task.avg_reward ?? 0) > 0 ? 'text-green-400' : (task.avg_reward ?? 0) < 0 ? 'text-red-400' : 'text-slate-300',
    },
    {
      label: '胜率',
      value: displayWinRate != null ? `${(displayWinRate * 100).toFixed(1)}%` : '-',
      subValue: winRateSubValue,
      icon: Activity,
      gradient: 'from-indigo-900/30 to-indigo-800/20',
      border: 'border-indigo-700/30',
      iconBg: 'bg-indigo-500',
      valueColor: displayWinRate != null && displayWinRate >= 0.5 ? 'text-green-400' : displayWinRate != null ? 'text-red-400' : 'text-slate-400',
    },
    {
      label: '运行时间',
      value: formatElapsedTime,
      subValue: estimatedTimeRemaining && task.status === 'running' ? `预计剩余: ${estimatedTimeRemaining}` : undefined,
      icon: Clock,
      gradient: 'from-cyan-900/30 to-cyan-800/20',
      border: 'border-cyan-700/30',
      iconBg: 'bg-cyan-500',
      valueColor: 'text-slate-300',
    },
  ]

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
    >
      {/* 顶部导航 */}
      <motion.div variants={itemVariants}>
        <Link
          to="/tasks"
          className="inline-flex items-center gap-2 text-slate-400 hover:text-slate-200 font-medium transition-colors group"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
          返回任务列表
        </Link>
      </motion.div>

      {/* 任务标题卡片 */}
      <motion.div
        variants={itemVariants}
        className="relative bg-slate-900/80 rounded-2xl border border-slate-700/50 shadow-xl overflow-hidden"
      >
        {/* 顶部渐变装饰条 */}
        <div className={`h-2 bg-gradient-to-r ${getStatusGradient(task.status)}`} />

        <div className="p-8">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-4 mb-4">
                <motion.div
                  whileHover={{ rotate: 10, scale: 1.1 }}
                  className={`p-3.5 bg-gradient-to-br ${getStatusGradient(task.status)} rounded-2xl shadow-lg`}
                >
                  <Rocket className="w-7 h-7 text-white" />
                </motion.div>
                <div className="flex-1">
                  <h1 className="text-2xl font-bold text-slate-100 mb-2">
                    {task.name || '未命名任务'}
                  </h1>
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className={`px-4 py-1.5 rounded-full text-sm font-semibold border ${getStatusColor(task.status)}`}>
                      {task.status === 'running' && <span className="inline-block w-2 h-2 bg-green-500 rounded-full mr-1.5 animate-pulse" />}
                      {getStatusLabel(task.status)}
                    </span>
                    <span className="px-3 py-1.5 text-xs font-medium text-slate-400 bg-slate-800 rounded-lg">
                      {task.algorithm?.toUpperCase() || 'N/A'}
                    </span>
                    {scenarioName && (
                      <span className="px-3 py-1.5 text-xs font-medium text-cyan-400 bg-cyan-900/20 rounded-lg font-mono border border-cyan-700/30">
                        {scenarioName}
                      </span>
                    )}
                    <span className="text-xs text-slate-500 font-mono">#{task.id}</span>
                  </div>
                </div>
              </div>
              {task.description && (
                <p className="text-slate-400 text-base leading-relaxed max-w-3xl ml-[4.5rem]">{task.description}</p>
              )}
            </div>

            {/* 控制按钮 */}
            <div className="flex items-center gap-3 flex-wrap">
              {(task.status === 'pending' || task.status === 'failed' || task.status === 'cancelled') && (
                <motion.button
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => startMutation.mutate()}
                  disabled={startMutation.isPending}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl font-semibold shadow-lg shadow-green-500/25 hover:shadow-xl disabled:opacity-50 transition-all"
                >
                  {startMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                  {task.status === 'pending' ? '启动训练' : '重新启动'}
                </motion.button>
              )}
              {task.status === 'paused' && (
                <motion.button
                  whileHover={{ scale: 1.03, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => resumeMutation.mutate()}
                  disabled={resumeMutation.isPending}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl font-semibold shadow-lg shadow-green-500/25 hover:shadow-xl disabled:opacity-50 transition-all"
                >
                  {resumeMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                  恢复训练
                </motion.button>
              )}
              {task.status === 'running' && (
                <>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => pauseMutation.mutate()}
                    disabled={pauseMutation.isPending}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-yellow-500 to-amber-600 text-white rounded-xl font-semibold shadow-lg shadow-yellow-500/25 disabled:opacity-50 transition-all"
                  >
                    {pauseMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Clock className="w-5 h-5" />}
                    暂停
                  </motion.button>
                  <motion.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => stopMutation.mutate()}
                    disabled={stopMutation.isPending}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl font-semibold shadow-lg shadow-red-500/25 disabled:opacity-50 transition-all"
                  >
                    <Square className="w-5 h-5" />
                    停止
                  </motion.button>
                </>
              )}
            </div>
          </div>

          {/* 关键指标行 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {metricCards.map((card, index) => {
              const Icon = card.icon
              return (
                <motion.div
                  key={card.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 + index * 0.1 }}
                  className={`bg-gradient-to-br ${card.gradient} rounded-xl p-5 border ${card.border} shadow-lg flex flex-col h-full`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`p-2 ${card.iconBg} rounded-lg shadow-md`}>
                        <Icon className="w-4 h-4 text-white" />
                      </div>
                      <p className="text-sm font-semibold text-slate-400">{card.label}</p>
                    </div>
                  </div>
                  <p className={`text-2xl leading-none font-bold tabular-nums ${card.valueColor}`}>{card.value}</p>
                  {(card.hasProgress || card.subValue) && (
                    <div className="mt-auto pt-3">
                      {card.hasProgress && (
                        <div className="w-full bg-slate-700/50 rounded-full h-2 overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, calculatedProgress)}%` }}
                            transition={{ duration: 1, ease: 'easeOut' }}
                            className={`h-full rounded-full ${
                              task.status === 'running' ? 'bg-gradient-to-r from-green-500 to-green-600' :
                              task.status === 'completed' ? 'bg-gradient-to-r from-blue-500 to-blue-600' :
                              'bg-gradient-to-r from-slate-500 to-slate-600'
                            }`}
                          />
                        </div>
                      )}
                      {card.subValue && (
                        <p className={`text-xs text-slate-500 font-medium ${card.hasProgress ? 'mt-2' : ''}`}>{card.subValue}</p>
                      )}
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>
      </motion.div>

      {/* 资源监控（仅运行时） */}
      {task.status === 'running' && (
        <motion.div variants={itemVariants}>
          <ResourceMonitor taskId={Number(taskId)} />
        </motion.div>
      )}

      {/* 标签页 */}
      <motion.div variants={itemVariants} className="bg-slate-900/80 rounded-2xl border border-slate-700/50 shadow-xl overflow-hidden">
        <div className="bg-slate-800/50 border-b border-slate-700/50">
          <div
            className="flex gap-1 p-2 overflow-x-auto md:grid md:overflow-visible"
            style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
          >
            {tabs.map(tab => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <motion.button
                  key={tab.id}
                  whileHover={{ scale: isActive ? 1 : 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-5 py-3 text-sm font-medium transition-all md:w-full md:min-w-0 md:px-3 ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-lg shadow-cyan-500/25 scale-[1.02]'
                      : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-200'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </motion.button>
              )
            })}
          </div>
        </div>

        <div className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {/* 训练指标 */}
              {activeTab === 'metrics' && <TrainingMetrics taskId={Number(taskId)} taskStatus={task.status} />}

              {/* 实时日志 */}
              {activeTab === 'logs' && <LogStream taskId={Number(taskId)} taskStatus={task.status} />}

              {/* 检查点 */}
              {activeTab === 'checkpoints' && <CheckpointManager taskId={Number(taskId)} taskStatus={task.status} />}

              {/* 评估渲染 */}
              {activeTab === 'eval-render' && <EvalRenderer taskId={Number(taskId)} />}

              {/* 战术统计 */}
              {activeTab === 'tactics-stats' && <TacticsStats taskId={Number(taskId)} />}

              {/* 战场统计 */}
              {activeTab === 'battle-stats' && <BattleStats taskId={Number(taskId)} />}

              {/* 配置详情 */}
              {activeTab === 'config' && (
                <div className="space-y-6">
                  {/* 基本配置信息 */}
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    {scenarioName && (
                      <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                        <p className="text-xs text-cyan-400 font-semibold mb-1 uppercase tracking-wide">场景配置</p>
                        <p className="font-mono text-sm text-slate-200 break-all">{scenarioName}</p>
                      </div>
                    )}
                    <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                      <p className="text-xs text-slate-500 font-semibold mb-1 uppercase tracking-wide">算法</p>
                      <p className="font-bold text-slate-200">{task.algorithm?.toUpperCase()}</p>
                    </div>
                    <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50">
                      <p className="text-xs text-slate-500 font-semibold mb-1 uppercase tracking-wide">总回合数</p>
                      <p className="font-bold text-slate-200">{task.total_episodes}</p>
                    </div>
                  </div>

                  {/* 训练配置分组展示 */}
                  {task.config && (() => {
                    const cfg = task.config as Record<string, any>

                    // Tailwind 静态类名映射（动态拼接类名不会被 JIT 编译）
                    const colorStyles: Record<string, { border: string; bg: string; text: string }> = {
                      blue:   { border: 'border-blue-700/30',   bg: 'bg-blue-900/20',   text: 'text-blue-400' },
                      purple: { border: 'border-purple-700/30', bg: 'bg-purple-900/20', text: 'text-purple-400' },
                      green:  { border: 'border-green-700/30',  bg: 'bg-green-900/20',  text: 'text-green-400' },
                      orange: { border: 'border-orange-700/30', bg: 'bg-orange-900/20', text: 'text-orange-400' },
                    }

                    const groups: Array<{ title: string; color: string; items: Array<[string, any]> }> = []

                    const basicKeys = ['num_env_steps', 'seed', 'lr', 'gamma', 'buffer_size', 'ppo_epoch', 'clip_param', 'entropy_coef', 'num_mini_batch', 'hidden_size', 'n_rollout_threads', 'n_training_threads', 'cuda']
                    const basicItems = basicKeys.filter(k => cfg[k] !== undefined).map(k => [k, cfg[k]] as [string, any])
                    if (basicItems.length > 0) groups.push({ title: '基础训练参数', color: 'blue', items: basicItems })

                    const spKeys = ['use_selfplay', 'selfplay_algorithm', 'n_choose_opponents', 'init_elo', 'max_pool_size', 'elo_k_factor', 'selfplay_dual_policy', 'alternate_training']
                    const spItems = spKeys.filter(k => cfg[k] !== undefined).map(k => [k, cfg[k]] as [string, any])
                    if (spItems.length > 0) groups.push({ title: '自对弈配置', color: 'purple', items: spItems })

                    const netKeys = ['use_attention', 'use_recurrent_policy', 'recurrent_hidden_size', 'recurrent_hidden_layers', 'data_chunk_length', 'burn_in_length', 'attention_d_model', 'attention_heads', 'attention_layers']
                    const netItems = netKeys.filter(k => cfg[k] !== undefined).map(k => [k, cfg[k]] as [string, any])
                    if (netItems.length > 0) groups.push({ title: '网络配置', color: 'green', items: netItems })

                    const advKeys = ['enable_sensor_system', 'use_sensor_obs', 'enable_situation_awareness', 'use_situation_obs', 'enable_tactics_module', 'tactics_mode', 'use_formation_obs', 'use_comm_obs', 'use_tactical_obs', 'use_formation_rewards', 'enable_command_decision']
                    const advItems = advKeys.filter(k => cfg[k] !== undefined).map(k => [k, cfg[k]] as [string, any])
                    if (advItems.length > 0) groups.push({ title: '高级功能', color: 'orange', items: advItems })

                    return (
                      <div className="space-y-4">
                        {groups.map(g => {
                          const cs = colorStyles[g.color] || colorStyles.blue
                          return (
                            <div key={g.title} className={`rounded-xl border ${cs.border} overflow-hidden`}>
                              <div className={`px-5 py-3 ${cs.bg} font-semibold ${cs.text} text-sm`}>{g.title}</div>
                              <div className="p-4 grid grid-cols-2 md:grid-cols-3 gap-3 bg-slate-800/30">
                                {g.items.map(([key, val]) => (
                                  <div key={key} className="bg-slate-800/50 rounded-xl px-3 py-2.5 border border-slate-700/50">
                                    <p className="text-xs text-slate-500 font-mono">{key}</p>
                                    <p className="text-sm font-semibold text-slate-300 mt-0.5 break-all">
                                      {typeof val === 'boolean' ? (val ? '是' : '否') : String(val)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })()}

                  {/* 原始 JSON */}
                  <div className="bg-slate-900 rounded-xl p-6 overflow-auto max-h-[400px] border border-slate-700 shadow-lg">
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-sm font-semibold text-slate-400">原始配置 JSON</span>
                    </div>
                    <pre className="text-sm font-mono text-cyan-400 whitespace-pre-wrap">
                      {JSON.stringify(task.config, null, 2)}
                    </pre>
                  </div>
                </div>
              )}

              {/* 战场态势 */}
              {activeTab === 'battlefield' && (
                <div className="space-y-6">
                  <div className="bg-slate-800/50 rounded-2xl p-6 border border-slate-700/50 shadow-lg">
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-gradient-to-br from-purple-600 to-violet-600 rounded-xl shadow-lg">
                          <Map className="w-5 h-5 text-white" />
                        </div>
                        <div>
                          <h3 className="text-xl font-bold text-slate-100">3D 战场预设演示</h3>
                          <p className="text-xs text-slate-400 mt-0.5">选择预设场景查看 3D 战场效果，支持鼠标交互</p>
                        </div>
                      </div>
                      <motion.button
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => navigate(`/battlefield?taskId=${taskId}`)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-violet-600 text-white rounded-xl font-medium text-sm shadow-lg shadow-purple-500/25 hover:shadow-xl transition-all"
                      >
                        <Map className="w-4 h-4" />
                        进入完整战场
                        <ChevronRight className="w-4 h-4" />
                      </motion.button>
                    </div>
                    <Scene3DDemo />
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </motion.div>
    </motion.div>
  )
}
