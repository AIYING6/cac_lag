/**
 * 战术库页面
 * 提供战术的浏览、搜索、查看详情、创建和管理功能
 */
import { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Plus,
  Loader2,
  AlertCircle,
  LayoutGrid,
  List,
  Filter,
  X,
  Sword,
  Shield,
  Zap,
  Target,
  Eye,
  Users,
  Compass,
  Crosshair,
  TrendingUp,
  GitBranch,
  Copy,
  Trash2,
  Sparkles,
  Rocket,
  Terminal,
} from 'lucide-react'
import toast from 'react-hot-toast'
import tacticsService, {
  type Tactic,
  type TacticType,
  type TacticCreate,
  type TacticUpdate,
} from '@/services/tacticsService'
import { TacticCard, TacticDetailModal, TacticCreateEditModal } from '@/components/tactics'

// ============================================================
//                        类型定义
// ============================================================

type ViewMode = 'grid' | 'list'
type SortField = 'name' | 'elo_rating' | 'success_rate' | 'usage_count'
type SortOrder = 'asc' | 'desc'
type StatsScope = 'global' | 'recent'

// ============================================================
//                        常量定义
// ============================================================

// 战术类型筛选选项
const TYPE_FILTERS: { id: TacticType | 'all'; label: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
  { id: 'all' as any, label: '全部', icon: Sparkles, color: 'blue' },
  { id: 'OFFENSIVE', label: '进攻', icon: Sword, color: 'red' },
  { id: 'DEFENSIVE', label: '防御', icon: Shield, color: 'blue' },
  { id: 'EVASIVE', label: '规避', icon: Zap, color: 'yellow' },
  { id: 'COOPERATIVE', label: '协同', icon: Users, color: 'purple' },
  { id: 'RECONNAISSANCE', label: '侦察', icon: Eye, color: 'cyan' },
  { id: 'AMBUSH', label: '伏击', icon: Crosshair, color: 'orange' },
  { id: 'PINCER', label: '钳形', icon: Target, color: 'pink' },
  { id: 'DECOY', label: '诱饵', icon: Compass, color: 'yellow' },
  { id: 'SUPPORT', label: '支援', icon: Shield, color: 'green' },
  { id: 'DISENGAGE', label: '脱离', icon: TrendingUp, color: 'gray' },
]

// ============================================================
//                        动画数字组件
// ============================================================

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

function sortTactics(list: Tactic[], sortField: SortField, sortOrder: SortOrder) {
  const dir = sortOrder === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    const av = (a as any)[sortField]
    const bv = (b as any)[sortField]
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
    const as = String(av ?? '')
    const bs = String(bv ?? '')
    if (as < bs) return -1 * dir
    if (as > bs) return 1 * dir
    return 0
  })
}

// ============================================================
//                        主组件
// ============================================================

export default function TacticsPage() {
  const queryClient = useQueryClient()
  
  // 状态管理
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTypeFilter, setActiveTypeFilter] = useState<TacticType | 'all'>('all')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortField, setSortField] = useState<SortField>('elo_rating')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [showTypeFilters, setShowTypeFilters] = useState(false)
  const [statsScope, setStatsScope] = useState<StatsScope>('global')
  
  // 详情弹窗
  const [selectedTactic, setSelectedTactic] = useState<Tactic | null>(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  
  // 复制弹窗
  const [showDuplicateModal, setShowDuplicateModal] = useState(false)
  const [duplicateSource, setDuplicateSource] = useState<Tactic | null>(null)
  const [duplicateId, setDuplicateId] = useState('')
  const [duplicateName, setDuplicateName] = useState('')
  
  // 创建/编辑弹窗
  const [showCreateEditModal, setShowCreateEditModal] = useState(false)
  const [editingTactic, setEditingTactic] = useState<Tactic | null>(null)
  
  // 删除确认
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Tactic | null>(null)
  
  // 获取战术列表
  const {
    data: tactics = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['tactics', activeTypeFilter, searchTerm, sortField, sortOrder],
    queryFn: () => tacticsService.getTactics({
      type: activeTypeFilter !== 'all' ? activeTypeFilter : undefined,
      search: searchTerm || undefined,
      sort_by: sortField,
      sort_order: sortOrder,
    }),
  })
  
  // 获取战术统计
  const { data: stats } = useQuery({
    queryKey: ['tactics-stats', statsScope],
    queryFn: () => tacticsService.getTacticStats(statsScope),
  })

  const tacticsWithStats = useMemo(() => {
    const statsMap = stats?.per_tactic || {}
    if (!tactics.length) return tactics
    return tactics.map((t) => {
      const s = statsMap[t.tactic_id]
      if (!s) return t
      return {
        ...t,
        usage_count: Number(s.usage_count ?? t.usage_count),
        outcome_count: Number(s.outcome_count ?? t.outcome_count),
        success_rate: Number(s.success_rate ?? t.success_rate),
        average_reward: Number(s.average_reward ?? t.average_reward),
      }
    })
  }, [tactics, stats])

  const displayTactics = useMemo(
    () => sortTactics(tacticsWithStats, sortField, sortOrder),
    [tacticsWithStats, sortField, sortOrder],
  )

  useEffect(() => {
    if (!selectedTactic) return
    const updated = displayTactics.find((t) => t.tactic_id === selectedTactic.tactic_id)
    if (updated) {
      setSelectedTactic(updated)
    }
  }, [displayTactics, selectedTactic])
  
  // 复制战术
  const duplicateMutation = useMutation({
    mutationFn: ({ sourceId, newId, newName }: { sourceId: string; newId: string; newName: string }) =>
      tacticsService.duplicateTactic(sourceId, newId, newName),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tactics'] })
      queryClient.invalidateQueries({ queryKey: ['tactics-stats'] })
      toast.success('战术复制成功')
      setShowDuplicateModal(false)
      setDuplicateSource(null)
      setDuplicateId('')
      setDuplicateName('')
    },
    onError: (error: Error) => {
      toast.error(error.message || '复制失败')
    },
  })
  
  // 删除战术
  const deleteMutation = useMutation({
    mutationFn: (tacticId: string) => tacticsService.deleteTactic(tacticId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tactics'] })
      queryClient.invalidateQueries({ queryKey: ['tactics-stats'] })
      toast.success('战术已删除')
      setShowDeleteConfirm(false)
      setDeleteTarget(null)
    },
    onError: (error: Error) => {
      toast.error(error.message || '删除失败')
    },
  })
  
  // 部署/取消部署战术
  const deployMutation = useMutation({
    mutationFn: ({ tacticIds, deployed }: { tacticIds: string[]; deployed: boolean }) =>
      tacticsService.deployTactics(tacticIds, deployed),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['tactics'] })
      queryClient.invalidateQueries({ queryKey: ['tactics-stats'] })
      queryClient.invalidateQueries({ queryKey: ['deployed-tactics'] })
      toast.success(result.message || (result.deployed ? '战术已部署' : '已取消部署'))
    },
    onError: (error: Error) => {
      toast.error(error.message || '操作失败')
    },
  })

  // 获取已部署战术数量
  const { data: deployedData } = useQuery({
    queryKey: ['deployed-tactics'],
    queryFn: () => tacticsService.getDeployedTactics(),
  })

  // 获取训练命令
  const { data: trainingCmd } = useQuery({
    queryKey: ['training-command'],
    queryFn: () => tacticsService.getTrainingCommand(),
  })

  // 处理部署/取消部署
  const handleDeploy = (tactic: Tactic, deployed: boolean) => {
    deployMutation.mutate({ tacticIds: [tactic.tactic_id], deployed })
  }

  // 创建战术
  const createMutation = useMutation({
    mutationFn: (data: TacticCreate) => tacticsService.createTactic(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tactics'] })
      queryClient.invalidateQueries({ queryKey: ['tactics-stats'] })
      toast.success('战术创建成功')
      setShowCreateEditModal(false)
      setEditingTactic(null)
    },
    onError: (error: Error) => {
      toast.error(error.message || '创建失败')
    },
  })
  
  // 更新战术
  const updateMutation = useMutation({
    mutationFn: ({ tacticId, data }: { tacticId: string; data: TacticUpdate }) =>
      tacticsService.updateTactic(tacticId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tactics'] })
      queryClient.invalidateQueries({ queryKey: ['tactics-stats'] })
      toast.success('战术更新成功')
      setShowCreateEditModal(false)
      setEditingTactic(null)
    },
    onError: (error: Error) => {
      toast.error(error.message || '更新失败')
    },
  })
  
  // 处理保存（创建或更新）
  const handleSaveCreateEdit = (data: TacticCreate | TacticUpdate, tacticId?: string) => {
    if (tacticId) {
      updateMutation.mutate({ tacticId, data: data as TacticUpdate })
    } else {
      createMutation.mutate(data as TacticCreate)
    }
  }
  
  // 打开创建弹窗
  const handleOpenCreate = () => {
    setEditingTactic(null)
    setShowCreateEditModal(true)
  }
  
  // 打开编辑弹窗
  const handleOpenEdit = (tactic: Tactic) => {
    setEditingTactic(tactic)
    setShowCreateEditModal(true)
  }
  
  // 导出战术
  const handleExport = async (tactic: Tactic) => {
    try {
      const yaml = await tacticsService.exportTacticYaml(tactic.tactic_id)
      const blob = new Blob([yaml], { type: 'text/yaml' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${tactic.tactic_id}.yaml`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('战术已导出')
    } catch (error) {
      toast.error('导出失败')
    }
  }
  
  // 打开复制弹窗
  const handleOpenDuplicate = (tactic: Tactic) => {
    setDuplicateSource(tactic)
    setDuplicateId(`${tactic.tactic_id}_copy`)
    setDuplicateName(`${tactic.name} (副本)`)
    setShowDuplicateModal(true)
  }
  
  // 打开删除确认
  const handleOpenDelete = (tactic: Tactic) => {
    setDeleteTarget(tactic)
    setShowDeleteConfirm(true)
  }
  
  // 查看详情
  const handleViewDetail = (tactic: Tactic) => {
    setSelectedTactic(tactic)
    setShowDetailModal(true)
  }
  
  // 重置筛选
  const resetFilters = () => {
    setSearchTerm('')
    setActiveTypeFilter('all')
    setSortField('elo_rating')
    setSortOrder('desc')
  }
  
  // 是否有筛选条件
  const hasFilters = searchTerm || activeTypeFilter !== 'all'
  
  return (
    <div className="min-h-screen bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* 页面标题横幅 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 rounded-3xl shadow-2xl shadow-purple-500/20 p-8 text-white overflow-hidden mb-8"
        >
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute -top-1/2 -right-1/4 w-96 h-96 bg-white/10 rounded-full blur-3xl" />
            <div className="absolute -bottom-1/2 -left-1/4 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl" />
          </div>
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-4">
              <motion.div whileHover={{ rotate: 10, scale: 1.1 }} className="p-4 bg-white/20 backdrop-blur-sm rounded-2xl shadow-lg">
                <Sword className="w-8 h-8" />
              </motion.div>
              <div>
                <h1 className="text-3xl lg:text-4xl font-bold">战术库</h1>
                <p className="text-purple-100 mt-1 text-lg">管理和配置作战战术 · 共 {stats?.total_count || tactics.length} 个战术</p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-purple-700 rounded-xl font-bold hover:bg-purple-50 transition-all shadow-lg hover:shadow-xl self-start"
            >
              <Plus className="w-5 h-5" />
              创建战术
            </motion.button>
          </div>
        </motion.div>
        
        {/* 统计卡片 */}
        {stats && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm text-slate-500">
                数据范围：{statsScope === 'global' ? '全局' : '最近任务'}
                {statsScope === 'recent' && stats?.task_id ? ` · 任务 #${stats.task_id}` : ''}
              </div>
              <div className="inline-flex rounded-xl border border-slate-600/50 bg-slate-800/50 p-1 shadow-sm">
                <button
                  onClick={() => setStatsScope('global')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all ${
                    statsScope === 'global'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                  }`}
                >
                  全局
                </button>
                <button
                  onClick={() => setStatsScope('recent')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-lg transition-all ${
                    statsScope === 'recent'
                      ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700/50'
                  }`}
                >
                  最近任务
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: '总战术数', value: stats.total_count, icon: GitBranch, iconBg: 'bg-gradient-to-br from-cyan-500 to-cyan-600' },
              { label: '平均成功率', value: `${(stats.avg_success_rate * 100).toFixed(1)}%`, icon: TrendingUp, iconBg: 'bg-gradient-to-br from-emerald-500 to-emerald-600' },
              { label: '进攻战术', value: stats.by_type?.OFFENSIVE || 0, icon: Sword, iconBg: 'bg-gradient-to-br from-red-500 to-red-600' },
              { label: '协同战术', value: stats.by_type?.COOPERATIVE || 0, icon: Users, iconBg: 'bg-gradient-to-br from-purple-500 to-purple-600' },
            ].map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="h-full"
              >
                <motion.div
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  className="relative bg-slate-800/80 backdrop-blur-sm rounded-xl p-4 border border-slate-700/50 hover:border-slate-600/50 transition-all duration-300 group overflow-hidden h-full"
                >
                  {/* 顶部发光条 */}
                  <div className={`absolute top-0 left-0 right-0 h-0.5 ${stat.iconBg} opacity-60 group-hover:opacity-100 transition-opacity`} />

                  <div className="flex items-start gap-3">
                    <motion.div
                      whileHover={{ rotate: 5 }}
                      className={`p-2.5 rounded-lg ${stat.iconBg} text-white shadow-lg flex-shrink-0`}
                    >
                      <stat.icon className="w-5 h-5" />
                    </motion.div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-slate-400 mb-1">{stat.label}</p>
                      <p className="text-2xl font-bold text-slate-100">
                        {typeof stat.value === 'number' ? <AnimatedNumber value={stat.value} /> : stat.value}
                      </p>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            ))}
            </div>
          </div>
        )}
        
        {/* 部署状态面板 */}
        {(deployedData && deployedData.length > 0) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 bg-gradient-to-r from-violet-50 via-purple-50 to-indigo-50 rounded-2xl border border-violet-200/60 p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-violet-100 rounded-xl">
                  <Rocket className="w-5 h-5 text-violet-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-violet-900">训练部署</span>
                    <span className="px-2 py-0.5 bg-violet-100 text-violet-700 text-xs font-bold rounded-full">
                      {deployedData.length} 个战术
                    </span>
                  </div>
                  <p className="text-xs text-violet-600 mt-0.5">
                    已部署的战术将在下次训练启动时自动加载到仿真环境
                  </p>
                </div>
              </div>
              {trainingCmd && trainingCmd.command_args && (
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(trainingCmd.command_args)
                    toast.success('训练参数已复制到剪贴板')
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 bg-white/80 hover:bg-white text-violet-700 text-xs font-medium rounded-lg border border-violet-200 transition-colors"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  复制训练参数
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* 搜索和筛选栏 */}
        <div className="bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl shadow-cyan-500/5 mb-6 sticky top-4 z-30">
          <div className="p-4">
            <div className="flex flex-col md:flex-row gap-4 justify-between">
              {/* 左侧：搜索 + 筛选 */}
              <div className="flex flex-1 gap-4">
                <div className="relative flex-1 max-w-md group">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="搜索战术名称或描述..."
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
                  onClick={() => setShowTypeFilters(!showTypeFilters)}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all ${
                    showTypeFilters
                      ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                      : 'text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                  }`}
                >
                  <Filter className="w-4 h-4" />
                  筛选
                </motion.button>
              </div>

              {/* 右侧：视图 */}
              <div className="flex items-center gap-3">
                <div className="flex bg-slate-900/50 backdrop-blur-sm p-1.5 rounded-xl border border-slate-600/30">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-2 rounded-lg transition-all duration-200 ${
                      viewMode === 'grid'
                        ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                        : 'text-slate-500 hover:text-slate-300 hover:bg-slate-700/30'
                    }`}
                  >
                    <LayoutGrid className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setViewMode('list')}
                    className={`p-2 rounded-lg transition-all duration-200 ${
                      viewMode === 'list'
                        ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                        : 'text-slate-500 hover:text-slate-300 hover:bg-slate-700/30'
                    }`}
                  >
                    <List className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* 类型筛选标签（点击筛选展开） */}
            <AnimatePresence>
              {showTypeFilters && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 pt-4 border-t border-slate-700/50">
                    <div className="flex flex-wrap gap-2">
                      {TYPE_FILTERS.map((filter) => {
                        const isActive = activeTypeFilter === filter.id
                        return (
                          <button
                            key={filter.id}
                            onClick={() => setActiveTypeFilter(filter.id as any)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 ${
                              isActive
                                ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-lg shadow-cyan-500/10'
                                : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-300 bg-slate-800/50 border border-slate-700/50'
                            }`}
                          >
                            {filter.label}
                            {filter.id !== 'all' && filter.id !== undefined && stats?.by_type?.[filter.id as TacticType] !== undefined && (
                              <span className={`ml-1.5 ${isActive ? 'text-cyan-400/70' : 'text-slate-500'}`}>
                                {stats.by_type[filter.id as TacticType]}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          
          {/* 筛选状态提示 */}
          {hasFilters && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-700/50">
              <span className="text-sm text-slate-400">
                找到 <strong className="text-cyan-400">{displayTactics.length}</strong> 个战术
              </span>
              <button
                onClick={resetFilters}
                className="flex items-center gap-1 text-sm text-cyan-400 hover:text-cyan-300 font-medium"
              >
                <X className="w-4 h-4" />
                清除筛选
              </button>
            </div>
          )}
        </div>
        
        {/* 战术列表 */}
        {isLoading ? (
          <div className="flex items-center justify-center py-20 bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50">
            <div className="text-center">
              <Loader2 className="w-10 h-10 text-cyan-400 animate-spin mx-auto mb-4" />
              <p className="text-slate-400">加载战术库...</p>
            </div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center py-20 bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-red-500/30">
            <div className="text-center">
              <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-slate-200 mb-2">加载失败</h3>
              <p className="text-slate-400 mb-4">无法加载战术数据</p>
              <button
                onClick={() => refetch()}
                className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg transition-colors shadow-lg shadow-cyan-500/25"
              >
                重试
              </button>
            </div>
          </div>
        ) : displayTactics.length === 0 ? (
          <div className="flex items-center justify-center py-20 bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 border-dashed">
            <div className="text-center">
              <div className="w-20 h-20 bg-gradient-to-br from-cyan-500/20 to-purple-500/20 rounded-3xl flex items-center justify-center mx-auto mb-6 border border-slate-700">
                <Sword className="w-10 h-10 text-cyan-400" />
              </div>
              <h3 className="text-xl font-semibold text-slate-200 mb-2">
                {hasFilters ? '没有找到匹配的战术' : '暂无战术'}
              </h3>
              <p className="text-slate-400 mb-6 max-w-md">
                {hasFilters 
                  ? '尝试调整搜索条件或筛选器'
                  : '点击"创建战术"按钮开始创建您的第一个战术'
                }
              </p>
              {hasFilters && (
                <button
                  onClick={resetFilters}
                  className="px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white rounded-lg transition-colors shadow-lg shadow-cyan-500/25"
                >
                  清除筛选条件
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6"
          >
            {displayTactics.map((tactic) => (
              <TacticCard
                key={tactic.tactic_id}
                tactic={tactic}
                isSelected={selectedTactic?.tactic_id === tactic.tactic_id}
                onSelect={() => setSelectedTactic(tactic)}
                onView={() => handleViewDetail(tactic)}
                onEdit={() => handleOpenEdit(tactic)}
                onDuplicate={() => handleOpenDuplicate(tactic)}
                onDelete={() => handleOpenDelete(tactic)}
                onExport={() => handleExport(tactic)}
                onDeploy={(deployed) => handleDeploy(tactic, deployed)}
              />
            ))}
          </motion.div>
        ) : (
          <div className="space-y-3">
            {displayTactics.map((tactic) => (
              <TacticCard
                key={tactic.tactic_id}
                tactic={tactic}
                isCompact
                isSelected={selectedTactic?.tactic_id === tactic.tactic_id}
                onSelect={() => setSelectedTactic(tactic)}
                onView={() => handleViewDetail(tactic)}
              />
            ))}
          </div>
        )}
        
        {/* 详情弹窗 */}
        {selectedTactic && (
          <TacticDetailModal
            tactic={selectedTactic}
            isOpen={showDetailModal}
            onClose={() => {
              setShowDetailModal(false)
              setSelectedTactic(null)
            }}
            onEdit={() => {
              setShowDetailModal(false)
              handleOpenEdit(selectedTactic)
            }}
            onDuplicate={() => {
              setShowDetailModal(false)
              handleOpenDuplicate(selectedTactic)
            }}
            onExport={() => handleExport(selectedTactic)}
          />
        )}
        
        {/* 复制弹窗 */}
        {showDuplicateModal && duplicateSource && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowDuplicateModal(false)} />
            <div className="relative w-full max-w-md bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 fade-in duration-200">
              <h3 className="text-xl font-bold text-slate-200 mb-4 flex items-center gap-2">
                <Copy className="w-5 h-5 text-cyan-400" />
                复制战术
              </h3>
              
              <p className="text-sm text-slate-400 mb-6">
                基于 <strong className="text-slate-300">{duplicateSource.name}</strong> 创建新战术
              </p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">新战术ID</label>
                  <input
                    type="text"
                    value={duplicateId}
                    onChange={(e) => setDuplicateId(e.target.value)}
                    className="w-full px-4 py-2.5 border border-slate-600/50 bg-slate-900/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 text-slate-200"
                    placeholder="输入唯一标识符"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1">新战术名称</label>
                  <input
                    type="text"
                    value={duplicateName}
                    onChange={(e) => setDuplicateName(e.target.value)}
                    className="w-full px-4 py-2.5 border border-slate-600/50 bg-slate-900/50 rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500/50 text-slate-200"
                    placeholder="输入显示名称"
                  />
                </div>
              </div>
              
              <div className="flex items-center gap-3 mt-6">
                <button
                  onClick={() => setShowDuplicateModal(false)}
                  className="flex-1 px-4 py-2.5 bg-slate-700 text-slate-300 rounded-xl font-medium hover:bg-slate-600 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={() => {
                    if (!duplicateId || !duplicateName) {
                      toast.error('请填写完整信息')
                      return
                    }
                    duplicateMutation.mutate({
                      sourceId: duplicateSource.tactic_id,
                      newId: duplicateId,
                      newName: duplicateName,
                    })
                  }}
                  disabled={duplicateMutation.isPending}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-500 text-white rounded-xl font-medium hover:bg-cyan-600 transition-colors disabled:opacity-50 shadow-lg shadow-cyan-500/25"
                >
                  {duplicateMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  确认复制
                </button>
              </div>
            </div>
          </div>
        )}
        
        {/* 删除确认弹窗 */}
        {showDeleteConfirm && deleteTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm" onClick={() => setShowDeleteConfirm(false)} />
            <div className="relative w-full max-w-md bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 fade-in duration-200">
              <div className="text-center">
                <div className="w-16 h-16 bg-red-500/20 border border-red-500/30 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Trash2 className="w-8 h-8 text-red-400" />
                </div>
                <h3 className="text-xl font-bold text-slate-200 mb-2">确认删除</h3>
                <p className="text-slate-400 mb-6">
                  确定要删除战术 <strong className="text-slate-300">{deleteTarget.name}</strong> 吗？此操作不可撤销。
                </p>
                
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    className="flex-1 px-4 py-2.5 bg-slate-700 text-slate-300 rounded-xl font-medium hover:bg-slate-600 transition-colors"
                  >
                    取消
                  </button>
                  <button
                    onClick={() => deleteMutation.mutate(deleteTarget.tactic_id)}
                    disabled={deleteMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl font-medium hover:from-red-600 hover:to-red-700 transition-colors disabled:opacity-50 shadow-lg shadow-red-500/25"
                  >
                    {deleteMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    确认删除
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
        
        {/* 创建/编辑弹窗 */}
        <TacticCreateEditModal
          isOpen={showCreateEditModal}
          onClose={() => {
            setShowCreateEditModal(false)
            setEditingTactic(null)
          }}
          onSave={handleSaveCreateEdit}
          isSaving={createMutation.isPending || updateMutation.isPending}
          editTactic={editingTactic}
        />
      </div>
    </div>
  )
}
