import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { WS_BASE_URL } from '@/lib/backendUrl'
import { trainingService } from '@/services/trainingService'
import { formatElapsedTime as formatElapsedTimeFn } from '@/utils/date'
import { getTaskProgressPercent, formatProgressPercent } from '@/utils/training'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  Search,
  Filter,
  Trash2,
  Eye,
  Edit2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Activity,
  Rocket,
  CheckCircle2,
  XCircle,
  X,
  Play,
  Square,
  Copy,
  Pause,
  Clock,
  AlertTriangle,
} from 'lucide-react'
import toast from 'react-hot-toast'
import type { TrainingTask } from '@/types'

// 动画数字组件
function AnimatedNumber({ value, duration = 500 }: { value: number; duration?: number }) {
  const [displayValue, setDisplayValue] = useState(0)
  const displayValueRef = useRef(0)

  useEffect(() => {
    displayValueRef.current = displayValue
  }, [displayValue])

  useEffect(() => {
    let startTime: number
    let animationFrame: number
    const startValue = displayValueRef.current

    const animate = (currentTime: number) => {
      if (!startTime) startTime = currentTime
      const progress = Math.min((currentTime - startTime) / duration, 1)
      const easeProgress = 1 - Math.pow(1 - progress, 4)
      setDisplayValue(Math.round(startValue + (value - startValue) * easeProgress))

      if (progress < 1) {
        animationFrame = requestAnimationFrame(animate)
      }
    }

    animationFrame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(animationFrame)
  }, [value, duration])

  return <span>{displayValue}</span>
}

// 动画变体
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 100, damping: 15 },
  },
}

const cardHoverVariants = {
  rest: { scale: 1, y: 0 },
  hover: { scale: 1.02, y: -4, transition: { type: 'spring' as const, stiffness: 400, damping: 17 } },
}

export default function TasksPage() {
  const navigate = useNavigate()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [algorithmFilter, setAlgorithmFilter] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortBy, setSortBy] = useState<string>('created_at')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [deleteTask, setDeleteTask] = useState<TrainingTask | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  const queryClient = useQueryClient()

  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['tasks', statusFilter, page, pageSize],
    queryFn: () =>
      trainingService.getTasks({
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        size: pageSize,
      }),
    refetchInterval: 5000,
  })

  const tasks = tasksData?.items || []
  const total = tasksData?.total || 0

  // WebSocket 实时更新运行中任务
  const wsRef = useRef<WebSocket | null>(null)
  const runningTaskIds = useMemo(() => tasks.filter(t => t.status === 'running').map(t => t.id), [tasks])

  useEffect(() => {
    if (runningTaskIds.length === 0) {
      if (wsRef.current) { wsRef.current.close(); wsRef.current = null }
      return
    }
    const token = localStorage.getItem('access_token')
    if (!token) return

    const wsUrl = `${WS_BASE_URL}/api/v1/ws/training/global/stream?token=${encodeURIComponent(token)}`

    try {
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg.type === 'status' && msg.task_id && runningTaskIds.includes(msg.task_id)) {
            queryClient.setQueryData(['tasks', statusFilter, page, pageSize], (old: any) => {
              if (!old) return old
              return {
                ...old,
                items: old.items.map((t: TrainingTask) =>
                  t.id === msg.task_id
                    ? { ...t, status: msg.data?.status ?? t.status, progress_percent: msg.data?.progress_percent ?? t.progress_percent, current_episode: msg.data?.current_episode ?? t.current_episode }
                    : t
                ),
              }
            })
          }
        } catch { /* ignore parse errors */ }
      }
      ws.onerror = () => {}
      ws.onclose = () => { wsRef.current = null }
    } catch { /* ignore */ }

    return () => { if (wsRef.current) { wsRef.current.close(); wsRef.current = null } }
  }, [runningTaskIds.join(','), queryClient, statusFilter, page, pageSize])

  // 删除任务
  const deleteMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.deleteTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setDeleteTask(null)
      toast.success('任务删除成功')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '删除任务失败')
    },
  })

  // 启动任务
  const startMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.startTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      toast.success('任务启动成功')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '启动任务失败')
    },
  })

  // 停止任务
  const stopMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.stopTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      toast.success('任务已停止')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '停止任务失败')
    },
  })

  // 克隆任务
  const [cloneTask, setCloneTask] = useState<TrainingTask | null>(null)
  const [cloneName, setCloneName] = useState('')
  
  const cloneMutation = useMutation({
    mutationFn: (data: any) => trainingService.createTask(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      setCloneTask(null)
      setCloneName('')
      toast.success('任务克隆成功')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '克隆任务失败')
    },
  })

  const handleClone = (task: TrainingTask) => {
    setCloneName(`${task.name || '未命名任务'}_副本`)
    setCloneTask(task)
  }

  const confirmClone = () => {
    if (!cloneTask || !cloneName.trim()) {
      toast.error('请输入新任务名称')
      return
    }

    const cloneData = {
      name: cloneName.trim(),
      algorithm: cloneTask.algorithm,
      description: cloneTask.description ? `${cloneTask.description} (克隆自任务 #${cloneTask.id})` : `克隆自任务 #${cloneTask.id}`,
      config: cloneTask.config,
    }

    cloneMutation.mutate(cloneData)
  }

  const handleStart = (task: TrainingTask) => {
    if (task.status === 'running') {
      toast.error('任务已在运行中')
      return
    }
    startMutation.mutate(task.id)
  }

  const handleStop = (task: TrainingTask) => {
    if (task.status !== 'running') {
      toast.error('只有运行中的任务才能停止')
      return
    }
    if (!confirm(`确定要停止任务 "${task.name || '未命名任务'}" 吗？停止后任务将无法恢复。`)) {
      return
    }
    stopMutation.mutate(task.id)
  }

  const totalPages = tasksData?.pages || Math.ceil(total / pageSize)

  // 客户端搜索过滤 + 排序
  const filteredTasks = useMemo(() => {
    let result = tasks
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      result = result.filter((task) => {
        const taskName = (task.name || '').toLowerCase()
        const description = (task.description || '').toLowerCase()
        return taskName.includes(searchLower) || description.includes(searchLower)
      })
    }
    if (algorithmFilter !== 'all') {
      result = result.filter((task) => task.algorithm?.toLowerCase() === algorithmFilter)
    }
    result = [...result].sort((a, b) => {
      let aVal: any, bVal: any
      if (sortBy === 'name') {
        aVal = (a.name || '').toLowerCase()
        bVal = (b.name || '').toLowerCase()
      } else if (sortBy === 'avg_reward') {
        aVal = a.avg_reward ?? -Infinity
        bVal = b.avg_reward ?? -Infinity
      } else if (sortBy === 'progress') {
        aVal = getTaskProgressPercent(a)
        bVal = getTaskProgressPercent(b)
      } else if (sortBy === 'win_rate') {
        aVal = a.win_rate ?? -1
        bVal = b.win_rate ?? -1
      } else {
        aVal = a.created_at || ''
        bVal = b.created_at || ''
      }
      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1
      return 0
    })
    return result
  }, [tasks, searchTerm, algorithmFilter, sortBy, sortOrder])

  // 统计数据
  const stats = useMemo(() => {
    return {
      total: total,
      pending: tasks.filter((t) => t.status === 'pending').length,
      running: tasks.filter((t) => t.status === 'running').length,
      completed: tasks.filter((t) => t.status === 'completed').length,
      failed: tasks.filter((t) => t.status === 'failed').length,
      paused: tasks.filter((t) => t.status === 'paused').length,
    }
  }, [tasks, total])

  const getStatusColor = (status: TrainingTask['status']) => {
    const colors: Record<string, string> = {
      pending: 'bg-gray-100 text-gray-700 border-gray-200',
      starting: 'bg-cyan-100 text-cyan-700 border-cyan-200',
      running: 'bg-green-100 text-green-700 border-green-200',
      paused: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      completed: 'bg-blue-100 text-blue-700 border-blue-200',
      failed: 'bg-red-100 text-red-700 border-red-200',
      cancelled: 'bg-gray-100 text-gray-700 border-gray-200',
    }
    return colors[status] || colors.pending
  }

  const getStatusLabel = (status: TrainingTask['status']) => {
    const labels: Record<string, string> = {
      pending: '等待中',
      starting: '启动中',
      running: '运行中',
      paused: '已暂停',
      completed: '已完成',
      failed: '失败',
      cancelled: '已取消',
    }
    return labels[status] || status
  }

  const handleDelete = (task: TrainingTask) => {
    if (task.status === 'running') {
      toast.error('无法删除正在运行的任务，请先停止任务')
      return
    }
    setDeleteTask(task)
  }

  const confirmDelete = () => {
    if (!deleteTask) return
    deleteMutation.mutate(deleteTask.id)
  }

  const handleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  // 暂停任务
  const pauseMutation = useMutation({
    mutationFn: (taskId: number) => trainingService.pauseTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      toast.success('任务已暂停')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || '暂停任务失败')
    },
  })

  // 计算运行时长
  const getElapsedTime = (task: TrainingTask): string => {
    return formatElapsedTimeFn(task.started_at, task.finished_at)
  }

  // 获取可用算法列表
  const availableAlgorithms = useMemo(() => {
    const algos = new Set<string>()
    tasks.forEach(t => {
      if (t.algorithm) algos.add(t.algorithm.toLowerCase())
    })
    return Array.from(algos).sort()
  }, [tasks])

  const hasActiveFilters = statusFilter !== 'all' || algorithmFilter !== 'all' || pageSize !== 20
  const resetFilters = useCallback(() => {
    setStatusFilter('all')
    setAlgorithmFilter('all')
    setPageSize(20)
    setPage(1)
  }, [])

  // 状态筛选配置 — 与 ModelsPage 设备类型切换保持一致
  const statusTabs = useMemo(() => [
    { id: 'all', name: '全部', icon: Rocket, color: 'text-cyan-400', count: stats.total },
    { id: 'running', name: '运行中', icon: Activity, color: 'text-emerald-400', count: stats.running, pulse: true },
    { id: 'paused', name: '已暂停', icon: Pause, color: 'text-amber-400', count: stats.paused },
    { id: 'completed', name: '已完成', icon: CheckCircle2, color: 'text-blue-400', count: stats.completed },
    { id: 'failed', name: '失败', icon: XCircle, color: 'text-rose-400', count: stats.failed },
  ], [stats])

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 bg-slate-900 min-h-screen"
    >
      {/* 搜索和过滤 */}
      <motion.div
        variants={itemVariants}
        className="bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl shadow-cyan-500/5 mb-8 sticky top-4 z-30"
      >
        <div className="p-4">
          <div className="flex flex-col md:flex-row gap-4 justify-between">
            <div className="flex flex-1 gap-4 flex-wrap">
              <div className="relative flex-1 min-w-[260px] max-w-md group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
                <input
                  type="text"
                  placeholder="搜索任务名称或描述..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 border border-slate-600/50 rounded-xl focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 transition-all outline-none bg-slate-900/50 text-slate-200 placeholder:text-slate-500"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all ${
                  showFilters
                    ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                    : 'text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                }`}
              >
                <Filter className="w-4 h-4" />
                筛选
              </motion.button>
            </div>

            <div className="flex items-center gap-3">
              {/* 状态筛选图标 — 与 ModelsPage 设备类型切换保持一致 */}
              <div className="flex items-center gap-1 bg-slate-900/50 p-1.5 rounded-xl border border-slate-600/30">
                {statusTabs.map((tab) => {
                  const Icon = tab.icon
                  const isActive = statusFilter === tab.id
                  return (
                    <motion.button
                      key={tab.id}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => { setStatusFilter(tab.id === 'all' ? 'all' : tab.id); setPage(1) }}
                      className={`relative p-2 rounded-lg transition-all duration-200 ${
                        isActive
                          ? `${tab.color} drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]`
                          : 'text-slate-500 hover:text-slate-300 hover:bg-slate-700/30'
                      }`}
                      title={`${tab.name}${tab.count ? ` (${tab.count})` : ''}`}
                    >
                      <Icon className={`w-5 h-5 ${tab.pulse && isActive ? 'animate-pulse' : ''}`} />
                      {tab.count > 0 && !isActive && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 bg-cyan-500 text-slate-900 text-[10px] font-bold rounded-full flex items-center justify-center">
                          {tab.count}
                        </span>
                      )}
                    </motion.button>
                  )
                })}
              </div>

              {/* 创建任务按钮 */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate('/tasks/create')}
                className="flex items-center gap-2 px-4 py-2.5 text-cyan-400 hover:text-cyan-300 transition-all"
              >
                <Plus className="w-5 h-5" />
                创建任务
              </motion.button>
            </div>
          </div>

          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex flex-wrap gap-3 items-center">
                    <select
                      value={statusFilter}
                      onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
                      className="px-4 py-2.5 border border-slate-600/50 rounded-xl text-sm focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none bg-slate-900/50 text-slate-200 cursor-pointer"
                    >
                      <option value="all">全部状态</option>
                      <option value="pending">等待中</option>
                      <option value="running">运行中</option>
                      <option value="completed">已完成</option>
                      <option value="paused">已暂停</option>
                      <option value="failed">失败</option>
                      <option value="cancelled">已取消</option>
                    </select>
                    <select
                      value={algorithmFilter}
                      onChange={(e) => { setAlgorithmFilter(e.target.value); setPage(1) }}
                      className="px-4 py-2.5 border border-slate-600/50 rounded-xl text-sm focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none bg-slate-900/50 text-slate-200 cursor-pointer"
                    >
                      <option value="all">全部算法</option>
                      {availableAlgorithms.map(algo => (
                        <option key={algo} value={algo}>{algo.toUpperCase()}</option>
                      ))}
                    </select>
                    <select
                      value={pageSize}
                      onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
                      className="px-4 py-2.5 border border-slate-600/50 rounded-xl text-sm focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 outline-none bg-slate-900/50 text-slate-200 cursor-pointer"
                    >
                      <option value="10">10/页</option>
                      <option value="20">20/页</option>
                      <option value="50">50/页</option>
                      <option value="100">100/页</option>
                    </select>

                    {hasActiveFilters && (
                      <div className="flex items-center gap-3 ml-auto">
                        <span className="text-sm text-slate-500">已启用筛选</span>
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={resetFilters}
                          className="px-3 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-1.5"
                        >
                          <X className="w-4 h-4" />
                          清除
                        </motion.button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      {/* 任务列表 */}
      <motion.div variants={itemVariants} className="bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 shadow-xl overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-24">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center"
            >
              <div className="relative w-16 h-16 mx-auto mb-4">
                <div className="absolute inset-0 rounded-full border-4 border-slate-700" />
                <div className="absolute inset-0 rounded-full border-4 border-cyan-500 border-t-transparent animate-spin" />
                <Rocket className="absolute inset-0 m-auto w-6 h-6 text-cyan-400" />
              </div>
              <p className="text-slate-400 font-medium">正在加载任务数据...</p>
            </motion.div>
          </div>
        ) : filteredTasks.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-24 px-6"
          >
            <motion.div
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              className="w-24 h-24 bg-gradient-to-br from-cyan-500/20 to-purple-500/20 rounded-3xl flex items-center justify-center mx-auto mb-6 border border-slate-700"
            >
              <Rocket className="w-12 h-12 text-cyan-400" />
            </motion.div>
            <h3 className="text-xl font-bold text-slate-200 mb-2">
              {searchTerm || statusFilter !== 'all' || algorithmFilter !== 'all' ? '没有找到匹配的任务' : '还没有训练任务'}
            </h3>
            <p className="text-slate-500 mb-8 max-w-md mx-auto">
              {searchTerm || statusFilter !== 'all' || algorithmFilter !== 'all'
                ? '尝试调整搜索条件或筛选器'
                : '创建您的第一个训练任务，开始使用系统进行协同作战仿真训练'}
            </p>
            {!searchTerm && statusFilter === 'all' && algorithmFilter === 'all' && (
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => navigate('/tasks/create')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-cyan-600 text-white rounded-xl font-semibold shadow-lg shadow-cyan-500/25 hover:shadow-xl transition-all"
              >
                <Plus className="w-5 h-5" />
                创建训练任务
              </motion.button>
            )}
          </motion.div>
        ) : (
          /* 表格视图 */
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-700/50">
                <thead className="bg-slate-700/50">
                  <tr>
                    <th
                      className="px-5 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer hover:text-cyan-400 transition-colors"
                      onClick={() => handleSort('name')}
                    >
                      <div className="flex items-center gap-2">
                        任务名称
                        <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'name' ? 'text-cyan-400' : 'text-slate-500'}`} />
                      </div>
                    </th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">状态</th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">算法</th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer hover:text-cyan-400 transition-colors" onClick={() => handleSort('progress')}>
                      <div className="flex items-center gap-2">
                        进度
                        <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'progress' ? 'text-cyan-400' : 'text-slate-500'}`} />
                      </div>
                    </th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5" />
                        运行时长
                      </div>
                    </th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider cursor-pointer hover:text-cyan-400 transition-colors" onClick={() => handleSort('created_at')}>
                      <div className="flex items-center gap-2">
                        创建时间
                        <ArrowUpDown className={`w-3.5 h-3.5 ${sortBy === 'created_at' ? 'text-cyan-400' : 'text-slate-500'}`} />
                      </div>
                    </th>
                    <th className="px-4 py-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/50">
                  {filteredTasks.map((task, index) => {
                    const progress = getTaskProgressPercent(task)
                    const progressLabel = formatProgressPercent(progress)

                    return (
                    <motion.tr
                      key={task.id}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.02 }}
                      className="hover:bg-slate-700/30 transition-colors bg-slate-800/40"
                    >
                      <td className="px-5 py-4">
                        <Link to={`/tasks/${task.id}`} className="group">
                          <div className="text-sm font-semibold text-slate-200 group-hover:text-cyan-400 transition-colors">
                            {task.name || '未命名任务'}
                          </div>
                          {task.description && (
                            <div className="text-xs text-slate-500 truncate max-w-xs mt-0.5">
                              {task.description}
                            </div>
                          )}
                        </Link>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 inline-flex items-center text-xs leading-5 font-semibold rounded-lg border ${
                          task.status === 'running' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' :
                          task.status === 'completed' ? 'bg-blue-500/20 text-blue-400 border-blue-500/30' :
                          task.status === 'failed' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                          task.status === 'paused' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                          'bg-slate-700/50 text-slate-400 border-slate-600'
                        }`}>
                          {task.status === 'running' && <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full mr-1.5 animate-pulse" />}
                          {getStatusLabel(task.status)}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 text-xs font-medium text-cyan-400 bg-cyan-500/10 rounded-lg border border-cyan-500/20">
                          {task.algorithm?.toUpperCase() || 'N/A'}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2 min-w-[100px]">
                          <div className="flex-1 bg-slate-700/50 rounded-full h-2 overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${progress}%` }}
                              transition={{ duration: 0.8, ease: 'easeOut' }}
                              className={`h-full rounded-full ${
                                task.status === 'running' ? 'bg-gradient-to-r from-emerald-400 to-emerald-500' :
                                task.status === 'completed' ? 'bg-gradient-to-r from-blue-400 to-blue-500' :
                                task.status === 'failed' ? 'bg-gradient-to-r from-red-400 to-red-500' :
                                'bg-slate-500'
                              }`}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-400 min-w-[30px] text-right">
                            {progressLabel}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="text-sm text-slate-400 font-medium">
                          {getElapsedTime(task)}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-xs text-slate-500">{formatDate(task.created_at)}</div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-0.5">
                          <Link to={`/tasks/${task.id}`} className="p-1.5 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-all" title="查看详情"><Eye className="w-4 h-4" /></Link>
                          {(task.status === 'pending' || task.status === 'failed' || task.status === 'cancelled') && (
                            <button onClick={() => handleStart(task)} disabled={startMutation.isPending} className="p-1.5 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-all disabled:opacity-40" title={task.status === 'pending' ? '启动训练' : '重新启动'}><Play className="w-4 h-4" /></button>
                          )}
                          {task.status === 'paused' && (
                            <button onClick={() => { trainingService.resumeTask(task.id).then(() => { queryClient.invalidateQueries({ queryKey: ['tasks'] }); toast.success('任务已恢复') }).catch(() => toast.error('恢复失败')) }} className="p-1.5 text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-lg transition-all" title="恢复训练"><Play className="w-4 h-4" /></button>
                          )}
                          {task.status === 'running' && (
                            <>
                              <button onClick={() => pauseMutation.mutate(task.id)} disabled={pauseMutation.isPending} className="p-1.5 text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition-all disabled:opacity-40" title="暂停训练"><Pause className="w-4 h-4" /></button>
                              <button onClick={() => handleStop(task)} disabled={stopMutation.isPending} className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all disabled:opacity-40" title="停止训练"><Square className="w-4 h-4" /></button>
                            </>
                          )}
                          {task.status === 'pending' && (
                            <button onClick={() => navigate(`/tasks/create?taskId=${task.id}`)} className="p-1.5 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-all" title="编辑配置"><Edit2 className="w-4 h-4" /></button>
                          )}
                          {task.status !== 'running' && (
                            <>
                              <button onClick={() => handleClone(task)} className="p-1.5 text-cyan-400 hover:text-cyan-300 hover:bg-cyan-500/10 rounded-lg transition-all" title="克隆任务"><Copy className="w-4 h-4" /></button>
                              <button onClick={() => handleDelete(task)} className="p-1.5 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all" title="删除"><Trash2 className="w-4 h-4" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* 分页 */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-slate-700/50 bg-slate-800/40 flex items-center justify-between">
                <div className="text-sm text-slate-400">
                  显示第 <span className="font-bold text-slate-200">{(page - 1) * pageSize + 1}</span> 到{' '}
                  <span className="font-bold text-slate-200">{Math.min(page * pageSize, total)}</span> 条，共{' '}
                  <span className="font-bold text-slate-200">{total}</span> 条
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-2.5 border border-slate-600/50 rounded-xl hover:bg-slate-700/50 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-slate-400"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum
                      if (totalPages <= 5) {
                        pageNum = i + 1
                      } else if (page <= 3) {
                        pageNum = i + 1
                      } else if (page >= totalPages - 2) {
                        pageNum = totalPages - 4 + i
                      } else {
                        pageNum = page - 2 + i
                      }
                      return (
                        <button
                          key={pageNum}
                          onClick={() => setPage(pageNum)}
                          className={`px-3.5 py-2 text-sm font-medium rounded-xl transition-all ${
                            page === pageNum
                              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-lg shadow-cyan-500/10'
                              : 'text-slate-400 hover:bg-slate-700/50 border border-transparent'
                          }`}
                        >
                          {pageNum}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-2.5 border border-slate-600/50 rounded-xl hover:bg-slate-700/50 disabled:opacity-40 disabled:cursor-not-allowed transition-all text-slate-400"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* 删除确认对话框 */}
      <AnimatePresence>
        {deleteTask && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50"
            onClick={() => setDeleteTask(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-slate-800 rounded-2xl border border-slate-700/50 shadow-2xl max-w-md w-full mx-4 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-8">
                <div className="w-16 h-16 bg-red-500/20 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto mb-5">
                  <AlertTriangle className="w-8 h-8 text-red-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-200 mb-3 text-center">确认删除</h2>
                <p className="text-slate-400 text-center mb-8">
                  您确定要删除任务 <strong className="text-slate-300">"{deleteTask.name || '未命名任务'}"</strong> 吗？
                  <br />
                  <span className="text-sm">此操作无法撤销。</span>
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setDeleteTask(null)}
                    className="flex-1 px-5 py-3 text-slate-300 bg-slate-700 rounded-xl hover:bg-slate-600 font-medium transition-all"
                  >
                    取消
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={confirmDelete}
                    disabled={deleteMutation.isPending}
                    className="flex-1 px-5 py-3 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl font-medium shadow-lg shadow-red-500/25 disabled:opacity-50 transition-all"
                  >
                    {deleteMutation.isPending ? '删除中...' : '确认删除'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 克隆任务对话框 */}
      <AnimatePresence>
        {cloneTask && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50"
            onClick={() => { setCloneTask(null); setCloneName('') }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl max-w-md w-full mx-4 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-8">
                <div className="w-16 h-16 bg-cyan-500/20 border border-cyan-500/30 rounded-2xl flex items-center justify-center mx-auto mb-5">
                  <Copy className="w-8 h-8 text-cyan-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-200 mb-3 text-center">克隆任务</h2>
                <p className="text-slate-400 text-center mb-6">
                  克隆任务 <strong className="text-slate-300">"{cloneTask.name || '未命名任务'}"</strong>
                </p>
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-slate-300 mb-2">
                    新任务名称 <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={cloneName}
                    onChange={(e) => setCloneName(e.target.value)}
                    placeholder="请输入新任务名称"
                    className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-500/50 focus:bg-slate-900 text-slate-200 placeholder:text-slate-600 transition-all"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') confirmClone()
                      else if (e.key === 'Escape') { setCloneTask(null); setCloneName('') }
                    }}
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setCloneTask(null); setCloneName('') }}
                    className="flex-1 px-5 py-3 text-slate-300 bg-slate-700 rounded-xl hover:bg-slate-600 font-medium transition-all"
                  >
                    取消
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={confirmClone}
                    disabled={cloneMutation.isPending || !cloneName.trim()}
                    className="flex-1 px-5 py-3 bg-gradient-to-r from-cyan-500 to-cyan-600 text-white rounded-xl font-medium shadow-lg shadow-cyan-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {cloneMutation.isPending ? '克隆中...' : '确认克隆'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
