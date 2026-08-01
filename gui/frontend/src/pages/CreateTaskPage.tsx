/**
 * 创建训练任务页面
 * 向导式配置训练参数
 */
import { useState, useMemo, useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import yaml from 'js-yaml'
import {
  ArrowLeft,
  ChevronRight,
  Play,
  Settings,
  Cpu,
  Zap,
  FileText,
  CheckCircle,
  Loader2,
  Info,
  FolderOpen,
  ChevronDown,
  ChevronUp,
  Shield,
  Radio,
  Target,
  Crosshair,
  Users,
  Sparkles,
  Rocket,
  AlertTriangle,
  Brain,
} from 'lucide-react'
import toast from 'react-hot-toast'
import scenarioService, { type ScenarioFile } from '@/services/scenarioService'
import { trainingService } from '@/services/trainingService'
import {
  type TrainingConfig,
  ALGORITHM_OPTIONS,
  BATTLE_MODE_OPTIONS,
  SELFPLAY_ALGORITHM_OPTIONS,
  ACTIVATION_OPTIONS,
  LR_SCHEDULE_OPTIONS,
  DEFAULT_TRAINING_CONFIG,
  inferTaskTypeFromScenario,
  scenarioNeedsMultiAgent,
  scenarioHasWeapon,
  recommendAlgorithm,
  isOffPolicyAlgorithm,
  isOnPolicyAlgorithm,
  validateTrainingConfig,
  normalizeAdvancedFeatureConfig,
  buildAdvancedFeatureOverrides,
  getTaskAdvancedSectionVisibility,
  getTaskAdvancedOverrideKeysForVisibility,
  filterTaskAdvancedOverrideKeysByScenario,
  pickTaskAdvancedValuesFromScenario,
} from '@/types/training'

// ============================================================
//                        类型定义
// ============================================================

type BattleMode = 'selfplay' | 'baseline' | 'shared'

// ============================================================
//                        步骤定义
// ============================================================

const STEPS = [
  { id: 1, name: '选择场景', icon: FileText, description: '选择训练场景配置' },
  { id: 2, name: '算法配置', icon: Settings, description: '选择算法和对战方式' },
  { id: 3, name: '超参数', icon: Zap, description: '配置训练超参数' },
  { id: 4, name: '计算资源', icon: Cpu, description: '配置计算资源' },
  { id: 5, name: '高级功能', icon: Sparkles, description: '可选高级功能配置' },
  { id: 6, name: '确认创建', icon: CheckCircle, description: '检查配置并创建' },
]

// ============================================================
//                        主组件
// ============================================================

export default function CreateTaskPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryClient = useQueryClient()
  
  // 从URL参数获取预选场景
  const preselectedScenario = searchParams.get('scenario')
  
  // ==================== 状态 ====================
  const [currentStep, setCurrentStep] = useState(1)
  const [config, setConfig] = useState<TrainingConfig>({ ...DEFAULT_TRAINING_CONFIG })
  const [taskName, setTaskName] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [selectedScenario, setSelectedScenario] = useState<ScenarioFile | null>(null)
  const [battleMode, setBattleMode] = useState<BattleMode>('selfplay')
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['basic']))
  const [searchTerm, setSearchTerm] = useState('')
  const [filterType, setFilterType] = useState('')
  const [enableAdvancedFeatures, setEnableAdvancedFeatures] = useState(false)
  const [strictValidation, setStrictValidation] = useState(false)
  const [scenarioAdvancedConfig, setScenarioAdvancedConfig] = useState<Record<string, any> | null>(null)
  const [isLoadingScenarioAdvancedConfig, setIsLoadingScenarioAdvancedConfig] = useState(false)
  const [collapsedScenarioGroups, setCollapsedScenarioGroups] = useState<Set<string>>(new Set())
  const scenarioGroupsInitializedRef = useRef(false)
  
  // ==================== 查询场景列表 ====================
  const { data: scenarioFiles, isLoading: isLoadingScenarios } = useQuery({
    queryKey: ['scenario-files-for-training', filterType],
    queryFn: () => scenarioService.getScenarioFiles(filterType ? { scenario_type: filterType } : undefined),
    staleTime: 5 * 60 * 1000,
  })
  
  // ==================== 预选场景处理 ====================
  useEffect(() => {
    if (preselectedScenario && scenarioFiles) {
      const found = scenarioFiles.find(f => f.path === preselectedScenario)
      if (found) {
        setSelectedScenario(found)
      }
    }
  }, [preselectedScenario, scenarioFiles])
  
  // ==================== 过滤场景 ====================
  const filteredScenarios = useMemo(() => {
    if (!scenarioFiles) return []
    if (!searchTerm) return scenarioFiles
    
    const searchLower = searchTerm.toLowerCase()
    return scenarioFiles.filter(file =>
      file.name.toLowerCase().includes(searchLower) ||
      file.path.toLowerCase().includes(searchLower)
    )
  }, [scenarioFiles, searchTerm])
  
  // ==================== 场景分组 ====================
  const groupedScenarios = useMemo(() => {
    const groupMap = new Map<string, ScenarioFile[]>()

    filteredScenarios.forEach(file => {
      const topDir = file.path.split('/')[0]
      const key = file.path.includes('/') ? topDir : ''
      if (!groupMap.has(key)) {
        groupMap.set(key, [])
      }
      groupMap.get(key)!.push(file)
    })

    return [...groupMap.entries()]
      .sort(([a], [b]) => {
        if (!a) return -1
        if (!b) return 1
        return a.localeCompare(b, 'zh-CN', { numeric: true, sensitivity: 'base' })
      })
      .map(([path, files]) => ({
        path,
        files: [...files].sort((a, b) => a.path.localeCompare(b.path, 'zh-CN', { numeric: true, sensitivity: 'base' })),
      }))
  }, [filteredScenarios])

  useEffect(() => {
    const categories = groupedScenarios.map(group => group.path)
    if (categories.length === 0) return

    setCollapsedScenarioGroups(prev => {
      if (!scenarioGroupsInitializedRef.current) {
        scenarioGroupsInitializedRef.current = true
        return new Set(categories)
      }

      const validGroups = new Set<string>()
      categories.forEach(category => {
        if (prev.has(category)) {
          validGroups.add(category)
        }
      })
      return validGroups
    })
  }, [groupedScenarios])

  useEffect(() => {
    if (!selectedScenario) return
    const category = selectedScenario.path.includes('/') ? selectedScenario.path.split('/')[0] : ''
    setCollapsedScenarioGroups(prev => {
      if (!prev.has(category)) return prev
      const next = new Set(prev)
      next.delete(category)
      return next
    })
  }, [selectedScenario?.path])
  
  // ==================== 场景变化时自动调整 ====================
  useEffect(() => {
    if (selectedScenario) {
      const scenarioPath = selectedScenario.path
      
      const recommended = recommendAlgorithm(scenarioPath)
      const hasWeapon = scenarioHasWeapon(scenarioPath)
      setConfig(prev => ({
        ...prev,
        scenario_name: scenarioPath.replace(/\.yaml$/, ''),
        algorithm_name: recommended,
        // 武器场景自动推荐 use_prior
        use_prior: hasWeapon ? true : prev.use_prior,
      }))
      
      if (!taskName) {
        const parts = scenarioPath.split('/')
        const baseName = parts[parts.length - 1].replace(/\.yaml$/, '')
        setTaskName(`${baseName}_${new Date().toISOString().split('T')[0]}`)
      }
    }
  }, [selectedScenario, taskName])

  useEffect(() => {
    const scenarioPath = selectedScenario?.path
    if (!scenarioPath) {
      setScenarioAdvancedConfig(null)
      setIsLoadingScenarioAdvancedConfig(false)
      return
    }

    let cancelled = false
    const loadScenarioConfig = async () => {
      setIsLoadingScenarioAdvancedConfig(true)
      try {
        const data = await scenarioService.getFileContent(scenarioPath)
        const parsed = yaml.load(data.content)
        const parsedConfig = parsed && typeof parsed === 'object'
          ? parsed as Record<string, any>
          : null
        if (cancelled) return

        setScenarioAdvancedConfig(parsedConfig)
        if (parsedConfig) {
          const preset = pickTaskAdvancedValuesFromScenario(parsedConfig)
          setConfig(prev => ({ ...prev, ...preset }))
        }
      } catch {
        if (!cancelled) {
          setScenarioAdvancedConfig(null)
        }
      } finally {
        if (!cancelled) {
          setIsLoadingScenarioAdvancedConfig(false)
        }
      }
    }

    void loadScenarioConfig()
    return () => {
      cancelled = true
    }
  }, [selectedScenario?.path])

  const advancedSectionVisibility = useMemo(
    () => getTaskAdvancedSectionVisibility(scenarioAdvancedConfig, selectedScenario?.path || config.scenario_name),
    [scenarioAdvancedConfig, selectedScenario?.path, config.scenario_name],
  )

  const rawAllowedAdvancedOverrideKeys = useMemo(
    () => getTaskAdvancedOverrideKeysForVisibility(advancedSectionVisibility),
    [advancedSectionVisibility],
  )

  const allowedAdvancedOverrideKeys = useMemo(
    () => filterTaskAdvancedOverrideKeysByScenario(rawAllowedAdvancedOverrideKeys, scenarioAdvancedConfig),
    [rawAllowedAdvancedOverrideKeys, scenarioAdvancedConfig],
  )

  const allowedAdvancedOverrideKeySet = useMemo(
    () => new Set(allowedAdvancedOverrideKeys),
    [allowedAdvancedOverrideKeys],
  )

  const hasTaskLevelAdvancedSections = useMemo(
    () => allowedAdvancedOverrideKeys.length > 0,
    [allowedAdvancedOverrideKeys],
  )
  
  // ==================== 对战方式变化 ====================
  useEffect(() => {
    if (battleMode === 'selfplay') {
      setConfig(prev => ({ ...prev, use_selfplay: true }))
    } else if (battleMode === 'baseline') {
      setConfig(prev => ({ ...prev, use_selfplay: false }))
    } else {
      setConfig(prev => ({ ...prev, use_selfplay: false }))
    }
  }, [battleMode])
  
  
  // ==================== 创建任务 ====================
  const resolvedTrainingConfig = useMemo(() => {
    let nextConfig: TrainingConfig = {
      ...config,
      enable_advanced_features_override: enableAdvancedFeatures,
    }

    if (enableAdvancedFeatures) {
      nextConfig = normalizeAdvancedFeatureConfig(nextConfig)
      nextConfig.env_config_overrides = buildAdvancedFeatureOverrides(nextConfig, allowedAdvancedOverrideKeys)
    } else {
      nextConfig.env_config_overrides = undefined
    }

    if (nextConfig.alternate_training && !nextConfig.selfplay_dual_policy) {
      nextConfig.selfplay_dual_policy = true
    }

    if (nextConfig.algorithm_name === 'masac' || nextConfig.algorithm_name === 'matd3') {
      nextConfig.use_per = false
      nextConfig.use_n_step = false
    }

    return nextConfig
  }, [config, enableAdvancedFeatures, allowedAdvancedOverrideKeys])

  const configValidation = useMemo(
    () => validateTrainingConfig(resolvedTrainingConfig),
    [resolvedTrainingConfig],
  )

  const shouldBlockCreate = useMemo(
    () => configValidation.errors.length > 0 || (strictValidation && configValidation.warnings.length > 0),
    [configValidation, strictValidation],
  )

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!selectedScenario) throw new Error('请选择场景')
      if (!taskName.trim()) throw new Error('请输入任务名称')
      
      // 校验配置
      const validation = configValidation
      if (validation.errors.length > 0) {
        throw new Error(validation.errors[0])
      }
      if (strictValidation && validation.warnings.length > 0) {
        throw new Error(`严格校验未通过：${validation.warnings[0]}`)
      }

      // 自动修正：交替训练需要双策略池
      const finalConfig = { ...resolvedTrainingConfig }
      
      return trainingService.createTask({
        name: taskName.trim(),
        algorithm: finalConfig.algorithm_name,
        description: taskDescription || undefined,
        total_episodes: Math.round(finalConfig.num_env_steps / 1000),
        config: finalConfig,
      })
    },
    onSuccess: () => {
      toast.success('训练任务创建成功')
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      navigate('/tasks')
    },
    onError: (error: any) => {
      toast.error('创建失败: ' + (error?.response?.data?.detail || error?.message || '未知错误'))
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

  const toggleScenarioGroup = (category: string) => {
    setCollapsedScenarioGroups(prev => {
      const next = new Set(prev)
      if (next.has(category)) {
        next.delete(category)
      } else {
        next.add(category)
      }
      return next
    })
  }
  
  const handleNext = () => {
    if (currentStep === 1 && !selectedScenario) {
      toast.error('请选择一个场景')
      return
    }
    if (currentStep === 2 && !config.algorithm_name) {
      toast.error('请选择算法')
      return
    }
    
    let nextStep = currentStep + 1
    
    if (nextStep === 5 && (!enableAdvancedFeatures || !hasTaskLevelAdvancedSections)) {
      nextStep = 6
    }
    
    if (nextStep <= STEPS.length) {
      setCurrentStep(nextStep)
    }
  }
  
  const handlePrevious = () => {
    let prevStep = currentStep - 1
    
    if (prevStep === 5 && (!enableAdvancedFeatures || !hasTaskLevelAdvancedSections)) {
      prevStep = 4
    }
    
    if (prevStep >= 1) {
      setCurrentStep(prevStep)
    }
  }
  
  const isMultiAgentScenario = () => {
    if (!selectedScenario) return false
    return scenarioNeedsMultiAgent(selectedScenario.path)
  }

  // ==================== 渲染步骤内容 ====================
  
  // 步骤1: 选择场景
  const renderStep1 = () => {
    const getScenarioTags = (path: string) => {
      const tags: Array<{ label: string; color: string }> = []
      const lowerPath = path.toLowerCase()
      if (lowerPath.includes('hierarchy')) tags.push({ label: '分层', color: 'bg-purple-100 text-purple-700 border-purple-200' })
      if (lowerPath.includes('shootmissile') || lowerPath.includes('shoot')) tags.push({ label: '导弹', color: 'bg-orange-100 text-orange-700 border-orange-200' })
      if (lowerPath.includes('selfplay')) tags.push({ label: '自对弈', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' })
      if (lowerPath.includes('baseline')) tags.push({ label: '基线', color: 'bg-blue-100 text-blue-700 border-blue-200' })
      if (lowerPath.includes('fullfeature')) tags.push({ label: '全功能', color: 'bg-amber-100 text-amber-700 border-amber-200' })
      return tags
    }
    const categoryMeta: Record<string, { icon: string; label: string; color: string }> = {
      '1': { icon: '🎯', label: '单机控制', color: 'from-teal-500 to-cyan-600' },
      '1v1': { icon: '⚔️', label: '1v1 对抗', color: 'from-blue-500 to-indigo-600' },
      '2v2': { icon: '👥', label: '2v2 对抗', color: 'from-violet-500 to-purple-600' },
      '3v2': { icon: '🎲', label: '3v2 不对称', color: 'from-orange-500 to-red-600' },
      '3v3': { icon: '🔥', label: '3v3 对抗', color: 'from-rose-500 to-pink-600' },
      '3v5': { icon: '💥', label: '3v5 不对称', color: 'from-amber-500 to-orange-600' },
    }
    return (
    <div className="space-y-5">
      {/* 搜索和筛选 */}
      <div className="flex gap-3">
        <div className="flex-1 relative">
          <input type="text" placeholder="搜索场景名称或路径..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2.5 pl-10 bg-white/80 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all" />
          <FolderOpen className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        </div>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)}
          className="px-4 py-2.5 bg-white/80 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all text-sm">
          <option value="">全部类型</option>
          <option value="1">单机控制</option>
          <option value="1v1">1v1 对抗</option>
          <option value="2v2">2v2 对抗</option>
          <option value="3v2">3v2 对抗</option>
          <option value="3v3">3v3 对抗</option>
          <option value="3v5">3v5 对抗</option>
        </select>
      </div>

      {/* 场景列表 */}
      <div className="h-[420px] overflow-y-auto rounded-xl bg-white/40 border border-gray-200">
        {isLoadingScenarios ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
            <p className="text-gray-500 text-sm">加载场景列表...</p>
          </div>
        ) : groupedScenarios.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-400">
            <FolderOpen className="w-14 h-14 mb-3" />
            <p className="font-medium text-gray-500">没有找到场景文件</p>
            <p className="text-sm mt-1">尝试调整搜索条件</p>
          </div>
        ) : (
          <div>
            {groupedScenarios.map(({ path: category, files }) => {
              const meta = categoryMeta[category] || { icon: '📦', label: category, color: 'from-gray-500 to-gray-600' }
              return (
              <div key={category || '__root__'}>
                <button
                  type="button"
                  onClick={() => toggleScenarioGroup(category)}
                  className="w-full px-4 py-2.5 bg-white/70 backdrop-blur-sm font-semibold text-gray-700 sticky top-0 z-10 border-b border-gray-100 flex items-center justify-between hover:bg-white/90 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <span className={`w-6 h-6 rounded-lg bg-gradient-to-br ${meta.color} flex items-center justify-center text-white text-xs`}>
                      {files.length}
                    </span>
                    <span className="text-sm">{category ? `${meta.icon} ${meta.label}` : '📁 根目录'}</span>
                  </div>
                  {collapsedScenarioGroups.has(category) ? (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronUp className="w-4 h-4 text-gray-500" />
                  )}
                </button>
                {!collapsedScenarioGroups.has(category) && (
                  <div className="p-2 space-y-1">
                  {files.map(file => {
                    const tags = getScenarioTags(file.path)
                    const isSelected = selectedScenario?.path === file.path
                    return (
                    <div key={file.path} onClick={() => setSelectedScenario(file)}
                      className={`px-3 py-2.5 cursor-pointer rounded-xl transition-all duration-200 group ${
                        isSelected
                          ? 'bg-gradient-to-r from-blue-50 to-indigo-50 ring-2 ring-blue-500/30 shadow-sm'
                          : 'hover:bg-white/80 hover:shadow-sm'
                      }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className={`text-sm font-semibold transition-colors ${isSelected ? 'text-blue-700' : 'text-gray-800 group-hover:text-blue-600'}`}>
                              {file.name.replace('.yaml', '')}
                            </p>
                            {tags.map((tag, i) => (
                              <span key={i} className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium border ${tag.color}`}>{tag.label}</span>
                            ))}
                          </div>
                          <p className="text-[11px] text-gray-400 font-mono mt-0.5 truncate">{file.path}</p>
                        </div>
                        <div className={`ml-2 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                          isSelected ? 'border-blue-500 bg-blue-500' : 'border-gray-300 group-hover:border-blue-300'}`}>
                          {isSelected && <CheckCircle className="w-3.5 h-3.5 text-white" />}
                        </div>
                      </div>
                    </div>
                  )})}
                  </div>
                )}
              </div>
            )})}
          </div>
        )}
      </div>

      {/* 选中场景信息 */}
      {selectedScenario && (
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200/60 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg shadow-blue-500/20">
                <CheckCircle className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="font-bold text-gray-900">{selectedScenario.name.replace('.yaml', '')}</p>
                <p className="text-xs text-blue-600 font-mono mt-0.5">{selectedScenario.path}</p>
              </div>
            </div>
            <div className="text-right px-3 py-2 bg-white/80 rounded-lg border border-blue-200/60">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide">推荐算法</p>
              <p className="font-bold text-blue-700 text-lg">{recommendAlgorithm(selectedScenario.path).toUpperCase()}</p>
            </div>
          </div>
          {scenarioNeedsMultiAgent(selectedScenario.path) && (
            <div className="mt-3 pt-3 border-t border-blue-200/60 flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-500" />
              <span className="text-sm text-blue-700">多智能体场景，建议使用 MAPPO 算法</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
  }
  
  // 步骤2: 算法配置
  const renderStep2 = () => {
    const algoIcons: Record<string, string> = {
      ppo: '🎯', mappo: '🤝', sac: '🌊', td3: '⚡', masac: '🌀', matd3: '💫',
    }
    const battleIcons: Record<string, string> = {
      selfplay: '🔄', baseline: '🤖', shared: '🔗',
    }

    return (
    <div className="space-y-8">
      {/* 任务信息 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-500" />
            任务名称 <span className="text-red-500">*</span>
          </label>
          <input type="text" value={taskName} onChange={(e) => setTaskName(e.target.value)} placeholder="输入任务名称"
            className="w-full px-4 py-2.5 bg-white/80 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all" />
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-2">任务描述</label>
          <input type="text" value={taskDescription} onChange={(e) => setTaskDescription(e.target.value)} placeholder="可选：描述训练目标..."
            className="w-full px-4 py-2.5 bg-white/80 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all" />
        </div>
      </div>

      {/* 算法选择 */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <Settings className="w-4 h-4 text-blue-500" />
          选择算法
        </label>
        <div className="grid grid-cols-3 gap-3">
          {ALGORITHM_OPTIONS.map(opt => {
            const isActive = config.algorithm_name === opt.value
            return (
            <button
              key={opt.value}
              onClick={() => setConfig(prev => ({
                ...prev,
                algorithm_name: opt.value,
                use_recurrent_policy: prev.use_recurrent_policy,
                use_per: (opt.value === 'masac' || opt.value === 'matd3') ? false : prev.use_per,
                use_n_step: (opt.value === 'masac' || opt.value === 'matd3') ? false : prev.use_n_step,
              }))}
              className={`group p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                isActive
                  ? 'border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-md ring-2 ring-blue-500/20'
                  : 'border-gray-200 bg-white hover:border-blue-300 hover:shadow-sm hover:-translate-y-0.5'
              }`}>
              <div className={`text-2xl mb-2 transition-transform ${isActive ? 'scale-110' : 'group-hover:scale-105'}`}>
                {algoIcons[opt.value] || '🧪'}
              </div>
              <div className={`font-semibold ${isActive ? 'text-blue-700' : 'text-gray-900'}`}>{opt.label}</div>
              <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
              {opt.forMultiAgent && (
                <span className="inline-block mt-2 text-[10px] px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded-md border border-indigo-200 font-medium">多智能体</span>
              )}
            </button>
          )})}
        </div>
      </div>

      {/* 对战方式 */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-emerald-500" />
          对战方式
        </label>
        <div className="grid grid-cols-3 gap-3">
          {BATTLE_MODE_OPTIONS.map(opt => {
            const isActive = battleMode === opt.value
            return (
            <button key={opt.value} onClick={() => setBattleMode(opt.value)}
              className={`group p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                isActive
                  ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-green-50 shadow-md ring-2 ring-emerald-500/20'
                  : 'border-gray-200 bg-white hover:border-emerald-300 hover:shadow-sm hover:-translate-y-0.5'
              }`}>
              <div className={`text-2xl mb-2 transition-transform ${isActive ? 'scale-110' : 'group-hover:scale-105'}`}>
                {battleIcons[opt.value] || '⚙️'}
              </div>
              <div className={`font-semibold ${isActive ? 'text-emerald-700' : 'text-gray-900'}`}>{opt.label}</div>
              <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
            </button>
          )})}
        </div>
      </div>

      {/* 自对弈配置 */}
      {battleMode === 'selfplay' && (
        <div className="p-5 bg-white/60 rounded-xl border border-purple-200">
          <h4 className="font-semibold text-purple-800 mb-4 flex items-center gap-2">
            <Radio className="w-4 h-4 text-purple-500" />
            自对弈配置
          </h4>
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-purple-700 mb-2">自对弈算法</label>
              <div className="grid grid-cols-3 gap-2">
                {SELFPLAY_ALGORITHM_OPTIONS.map(opt => {
                  const isActive = config.selfplay_algorithm === opt.value
                  return (
                  <button key={opt.value} onClick={() => setConfig(prev => ({ ...prev, selfplay_algorithm: opt.value }))}
                    className={`p-3 rounded-xl border-2 text-left text-sm transition-all duration-200 ${
                      isActive
                        ? 'border-purple-500 bg-gradient-to-r from-purple-50 to-violet-50 shadow-sm'
                        : 'border-purple-200 bg-white hover:border-purple-300 hover:bg-purple-50/50'
                    }`}>
                    <div className={`font-semibold ${isActive ? 'text-purple-800' : 'text-gray-700'}`}>{opt.label}</div>
                    <div className="text-[11px] text-gray-500 mt-1">{opt.description}</div>
                  </button>
                )})}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-purple-600 mb-1">初始 ELO</label>
                <input type="number" value={config.init_elo || 1000} onChange={(e) => setConfig(prev => ({ ...prev, init_elo: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 bg-white/80 border border-purple-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500/30 focus:border-purple-400 transition-all" />
              </div>
              <div>
                <label className="block text-xs font-medium text-purple-600 mb-1">对手数量</label>
                <input type="number" min="1" value={config.n_choose_opponents || 1} onChange={(e) => setConfig(prev => ({ ...prev, n_choose_opponents: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 bg-white/80 border border-purple-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500/30 focus:border-purple-400 transition-all" />
              </div>
              <div>
                <label className="block text-xs font-medium text-purple-600 mb-1">策略池大小</label>
                <input type="number" min="0" value={config.max_pool_size || 0} onChange={(e) => setConfig(prev => ({ ...prev, max_pool_size: parseInt(e.target.value) }))} placeholder="0=无限"
                  className="w-full px-3 py-2 bg-white/80 border border-purple-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500/30 focus:border-purple-400 transition-all" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )}
  
  // 步骤3: 超参数（任务创建常用参数 + 关键依赖校验）
  const renderStep3 = () => {
    const algo = config.algorithm_name
    const isPPO = isOnPolicyAlgorithm(algo)
    const isOffP = isOffPolicyAlgorithm(algo)
    const isSAC = algo === 'sac' || algo === 'masac'
    const isTD3 = algo === 'td3' || algo === 'matd3'
    const isSingleAgentOffP = algo === 'sac' || algo === 'td3'
    const isMultiAgentOffP = algo === 'masac' || algo === 'matd3'

    // 通用输入框组件
    const NumField = ({ label, configKey, step, min, hint }: { label: string; configKey: keyof TrainingConfig; step?: number; min?: number; hint?: string }) => (
      <div>
        <label className="block text-xs text-gray-600 mb-1">{label}</label>
        <input type="number" step={step} min={min} value={(config as any)[configKey] ?? ''} onChange={(e) => { const v = step && step < 1 ? parseFloat(e.target.value) : parseInt(e.target.value); setConfig(prev => ({ ...prev, [configKey]: isNaN(v) ? undefined : v })) }} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        {hint && <p className="text-[10px] text-gray-400 mt-0.5">{hint}</p>}
      </div>
    )
    const BoolField = ({ label, configKey, defaultVal }: { label: string; configKey: keyof TrainingConfig; defaultVal?: boolean }) => (
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={(config as any)[configKey] ?? defaultVal ?? false} onChange={(e) => setConfig(prev => ({ ...prev, [configKey]: e.target.checked }))} className="rounded" />
        <span className="text-sm text-gray-700">{label}</span>
      </label>
    )
    const Section = ({ id, title, children, show = true }: { id: string; title: string; children: React.ReactNode; show?: boolean }) => {
      if (!show) return null
      return (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <button onClick={() => toggleSection(id)} className="w-full p-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100">
            <span className="font-medium text-sm">{title}</span>
            {expandedSections.has(id) ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {expandedSections.has(id) && <div className="p-4 space-y-3">{children}</div>}
        </div>
      )
    }

    return (
    <div className="space-y-3">
      {/* 基本参数 */}
      <Section id="basic" title="基本参数">
        <div className="grid grid-cols-3 gap-3">
          <NumField label="总训练步数" configKey="num_env_steps" hint={`${(config.num_env_steps / 1e6).toFixed(1)}M`} />
          <NumField label="随机种子" configKey="seed" />
          <div>
            <label className="block text-xs text-gray-600 mb-1">实验名称</label>
            <input type="text" value={config.experiment_name || ''} onChange={(e) => setConfig(prev => ({ ...prev, experiment_name: e.target.value }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          </div>
        </div>
      </Section>

      {/* 优化器 */}
      <Section id="optimizer" title="优化器配置">
        <div className="grid grid-cols-3 gap-3">
          <NumField label="学习率 (lr)" configKey="lr" step={0.0001} />
          <NumField label="Critic 学习率" configKey="critic_lr" step={0.0001} hint="留空则使用 lr" />
          <div>
            <label className="block text-xs text-gray-600 mb-1">学习率调度</label>
            <select value={config.lr_schedule || 'none'} onChange={(e) => setConfig(prev => ({ ...prev, lr_schedule: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              {LR_SCHEDULE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
        {config.lr_schedule && config.lr_schedule !== 'none' && (
          <div className="grid grid-cols-4 gap-3 mt-2 p-3 bg-blue-50 rounded-lg">
            <NumField label="最终学习率" configKey="final_lr" step={0.000001} />
            <NumField label="预热步数" configKey="warmup_steps" />
            {config.lr_schedule === 'step' && <NumField label="阶梯步长" configKey="lr_step_size" />}
            {(config.lr_schedule === 'step' || config.lr_schedule === 'exponential') && <NumField label="衰减因子" configKey="lr_gamma" step={0.01} />}
          </div>
        )}
      </Section>

      {/* PPO 参数 */}
      <Section id="ppo" title="PPO / MAPPO 参数" show={isPPO}>
        <div className="grid grid-cols-4 gap-3">
          <NumField label="折扣因子 (γ)" configKey="gamma" step={0.01} />
          <NumField label="缓冲区大小" configKey="buffer_size" />
          <NumField label="PPO Epoch" configKey="ppo_epoch" />
          <NumField label="Mini-batch 数" configKey="num_mini_batch" min={1} />
          <NumField label="裁剪参数" configKey="clip_param" step={0.01} />
          <NumField label="熵系数" configKey="entropy_coef" step={0.001} />
          <NumField label="价值损失系数" configKey="value_loss_coef" step={0.1} />
          <NumField label="梯度裁剪范数" configKey="max_grad_norm" step={0.1} />
        </div>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <NumField label="GAE λ" configKey="gae_lambda" step={0.01} />
        </div>
        <div className="flex flex-wrap gap-4 mt-2">
          <BoolField label="使用 GAE" configKey="use_gae" defaultVal={true} />
          <BoolField label="考虑时间截断 (use_proper_time_limits)" configKey="use_proper_time_limits" />
          <BoolField label="值裁剪损失" configKey="use_clipped_value_loss" />
          <BoolField label="梯度范数裁剪" configKey="use_max_grad_norm" defaultVal={true} />
          <BoolField label="值归一化 (PopArt)" configKey="use_value_normalization" defaultVal={true} />
        </div>
        {/* 熵/裁剪衰减 */}
        <div className="mt-3 p-3 bg-gray-50 rounded-lg space-y-2">
          <p className="text-xs font-medium text-gray-500">调度衰减（可选）</p>
          <div className="flex flex-wrap gap-4">
            <BoolField label="熵系数衰减" configKey="entropy_coef_decay" />
            <BoolField label="裁剪参数衰减" configKey="clip_decay" />
          </div>
          {config.entropy_coef_decay && (
            <div className="grid grid-cols-2 gap-3 mt-1">
              <NumField label="最终熵系数" configKey="final_entropy_coef" step={0.001} />
              <div>
                <label className="block text-xs text-gray-600 mb-1">衰减方式</label>
                <select value={config.entropy_decay_schedule || 'linear'} onChange={(e) => setConfig(prev => ({ ...prev, entropy_decay_schedule: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                  <option value="linear">线性</option><option value="cosine">余弦</option><option value="constant">恒定</option>
                </select>
              </div>
            </div>
          )}
          {config.clip_decay && (
            <div className="grid grid-cols-2 gap-3 mt-1">
              <NumField label="最终裁剪参数" configKey="final_clip_param" step={0.01} />
              <div>
                <label className="block text-xs text-gray-600 mb-1">衰减方式</label>
                <select value={config.clip_decay_schedule || 'linear'} onChange={(e) => setConfig(prev => ({ ...prev, clip_decay_schedule: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                  <option value="linear">线性</option><option value="cosine">余弦</option><option value="constant">恒定</option>
                </select>
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* SAC 参数 */}
      <Section id="sac" title="SAC 参数" show={isSAC}>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="折扣因子 (γ)" configKey="gamma" step={0.01} />
          <NumField label="熵温度学习率" configKey="alpha_lr" step={0.0001} />
          <NumField label="初始熵温度" configKey="init_alpha" step={0.01} />
        </div>
        <div className="mt-2"><BoolField label="自动熵温度调节" configKey="auto_entropy_tuning" defaultVal={true} /></div>
      </Section>

      {/* TD3 参数 */}
      <Section id="td3" title="TD3 参数" show={isTD3}>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="折扣因子 (γ)" configKey="gamma" step={0.01} />
          <NumField label="策略延迟倍数" configKey="policy_delay" min={1} />
          <NumField label="目标策略噪声" configKey="target_noise" step={0.01} />
          <NumField label="噪声裁剪上限" configKey="noise_clip" step={0.01} />
          <NumField label="探索噪声 std" configKey="exploration_noise" step={0.01} />
        </div>
      </Section>

      {/* Off-policy 通用 */}
      <Section id="offpolicy" title="Off-policy 通用参数" show={isOffP}>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="经验池大小" configKey="offpolicy_buffer_size" hint={`${((config.offpolicy_buffer_size || 1e6) / 1e6).toFixed(1)}M`} />
          <NumField label="Batch 大小" configKey="batch_size" />
          <NumField label="软更新系数 (τ)" configKey="tau" step={0.001} />
          <NumField label="预热步数" configKey="learning_starts" />
          <NumField label="梯度步数/env步" configKey="gradient_steps" min={1} />
          <NumField label="训练频率" configKey="train_freq" min={1} />
          <NumField label="目标网络更新间隔" configKey="target_update_interval" min={1} />
        </div>
        {isSingleAgentOffP && (
          <div className="flex flex-wrap gap-4 mt-2">
            <BoolField label="优先经验回放 (PER)" configKey="use_per" />
            <BoolField label="N-step 回报" configKey="use_n_step" />
          </div>
        )}
        {isMultiAgentOffP && (
          <div className="mt-2 p-3 bg-amber-50 rounded-lg text-xs text-amber-700 border border-amber-200">
            当前 MASAC/MATD3 训练链路暂不支持 PER/N-step，已自动禁用。
          </div>
        )}
        {isSingleAgentOffP && config.use_per && (
          <div className="grid grid-cols-3 gap-3 mt-2 p-3 bg-yellow-50 rounded-lg">
            <NumField label="PER α" configKey="per_alpha" step={0.1} />
            <NumField label="PER β" configKey="per_beta" step={0.1} />
            <NumField label="PER β 增量" configKey="per_beta_increment" step={0.001} />
          </div>
        )}
        {isSingleAgentOffP && config.use_n_step && (
          <div className="mt-2 w-1/3"><NumField label="N-step 步数" configKey="n_steps" min={2} /></div>
        )}
      </Section>

      {/* 网络配置 */}
      <Section id="network" title="网络架构">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-gray-600 mb-1">隐藏层大小</label>
            <input type="text" value={config.hidden_size || '128 128'} onChange={(e) => setConfig(prev => ({ ...prev, hidden_size: e.target.value }))} placeholder="如: 128 128" className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">动作层隐藏大小</label>
            <input type="text" value={config.act_hidden_size || '128 128'} onChange={(e) => setConfig(prev => ({ ...prev, act_hidden_size: e.target.value }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">激活函数</label>
            <select value={config.activation_id ?? 1} onChange={(e) => setConfig(prev => ({ ...prev, activation_id: parseInt(e.target.value) as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              {ACTIVATION_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <NumField label="输出层增益 (gain)" configKey="gain" step={0.01} />
        </div>
        <div className="flex flex-wrap gap-4 mt-2">
          <BoolField label="特征归一化 (LayerNorm)" configKey="use_feature_normalization" />
          <BoolField label="循环策略 (RNN)" configKey="use_recurrent_policy" defaultVal={true} />
          <BoolField label="Transformer 注意力" configKey="use_attention" />
          <BoolField label="先验知识 (use_prior)" configKey="use_prior" />
          {selectedScenario && scenarioHasWeapon(selectedScenario.path) && !config.use_prior && (
            <span className="text-xs text-orange-600 flex items-center gap-1"><AlertTriangle className="w-3 h-3" />当前场景含武器，建议启用</span>
          )}
        </div>
        {config.use_prior && (
          <div className="grid grid-cols-2 gap-3 mt-2">
            <NumField label="先验 Ego 维度" configKey="prior_ego_dim" min={1} />
            <NumField label="先验 Other 维度" configKey="prior_other_dim" min={1} />
          </div>
        )}
      </Section>

      {/* RNN 参数 */}
      <Section id="rnn" title="循环策略 (RNN) 参数" show={config.use_recurrent_policy !== false}>
        <div className="grid grid-cols-3 gap-3">
          <NumField label="循环隐藏层大小" configKey="recurrent_hidden_size" />
          <NumField label="循环层数" configKey="recurrent_hidden_layers" min={1} />
          <NumField label="数据块长度" configKey="data_chunk_length" min={1} />
        </div>
        <div className="grid grid-cols-3 gap-3 mt-2">
          <NumField label="Burn-in 长度" configKey="burn_in_length" min={0} />
        </div>
      </Section>

      {/* Transformer 注意力参数 */}
      <Section id="attention" title="Transformer 注意力参数" show={config.use_attention === true}>
        <div className="grid grid-cols-4 gap-3">
          <NumField label="模型维度 (d_model)" configKey="attention_d_model" />
          <NumField label="注意力头数" configKey="attention_heads" min={1} />
          <NumField label="编码器层数" configKey="attention_layers" min={1} />
          <NumField label="FFN 维度" configKey="attention_ffn_dim" />
          <NumField label="Dropout" configKey="attention_dropout" step={0.01} />
          <NumField label="自身特征维度" configKey="attention_ego_dim" />
          <NumField label="其他实体维度" configKey="attention_other_dim" />
          <NumField label="Token 类型数" configKey="attention_n_types" min={3} />
          <NumField label="Pad 哨兵值" configKey="attention_pad_sentinel" step={0.01} />
          <NumField label="阵营标记索引" configKey="attention_side_flag_index" />
          <NumField label="友方标记值" configKey="attention_ally_flag_value" step={0.1} />
          <NumField label="敌方标记值" configKey="attention_enemy_flag_value" step={0.1} />
        </div>
        <div className="grid grid-cols-3 gap-3 mt-2">
          <div>
            <label className="block text-xs text-gray-600 mb-1">导弹 Token</label>
            <select value={config.attention_has_missile || 'auto'} onChange={(e) => setConfig(prev => ({ ...prev, attention_has_missile: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              <option value="auto">自动检测</option><option value="true">有</option><option value="false">无</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">位置编码类型</label>
            <select value={config.attention_pos_encoding_type || 'learnable'} onChange={(e) => setConfig(prev => ({ ...prev, attention_pos_encoding_type: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              <option value="learnable">可学习</option><option value="sinusoidal">正弦</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">输出聚合</label>
            <select value={config.attention_output_mode || 'cls'} onChange={(e) => setConfig(prev => ({ ...prev, attention_output_mode: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              <option value="cls">CLS Token</option><option value="mean">均值池化</option><option value="concat">拼接</option><option value="attn_pool">注意力池化</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-600 mb-1">Critic 输出模式</label>
            <select value={config.attention_critic_output_mode || 'mean'} onChange={(e) => setConfig(prev => ({ ...prev, attention_critic_output_mode: e.target.value as any }))} className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
              <option value="flatten">展平</option><option value="mean">均值</option><option value="attn_pool">注意力池化</option><option value="first">首位</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-4 mt-2">
          <BoolField label="位置编码" configKey="attention_use_pos_encoding" defaultVal={true} />
          <BoolField label="相对位置偏置" configKey="attention_use_relative_pos" />
          <BoolField label="友敌类型区分" configKey="attention_use_side_aware" defaultVal={true} />
        </div>
      </Section>

    </div>
  )}
  
  // 步骤4: 计算资源
  const renderStep4 = () => (
    <div className="space-y-6">
      {/* GPU配置 */}
      <div className="p-4 bg-white/60 rounded-xl border border-gray-200">
        <h4 className="font-medium text-gray-900 mb-4">GPU 配置</h4>
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            checked={config.cuda ?? true}
            onChange={(e) => setConfig(prev => ({ ...prev, cuda: e.target.checked }))}
            className="w-5 h-5 rounded"
          />
          <div>
            <span className="text-gray-900 font-medium">使用 GPU</span>
            <p className="text-xs text-gray-500">启用 CUDA 加速训练</p>
          </div>
        </label>
      </div>
      
      {/* 并行配置 */}
      <div className="p-4 bg-white/60 rounded-xl border border-gray-200">
        <h4 className="font-medium text-gray-900 mb-4">并行配置</h4>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-2">训练线程数</label>
            <input
              type="number"
              min="1"
              value={config.n_training_threads || 1}
              onChange={(e) => setConfig(prev => ({ ...prev, n_training_threads: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">PyTorch 训练线程</p>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-2">并行环境数</label>
            <input
              type="number"
              min="1"
              value={config.n_rollout_threads || 4}
              onChange={(e) => setConfig(prev => ({ ...prev, n_rollout_threads: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">同时运行的环境实例</p>
          </div>
        </div>
      </div>
      
      {/* 日志配置 */}
      <div className="p-4 bg-white/60 rounded-xl border border-gray-200">
        <h4 className="font-medium text-gray-900 mb-4">日志与保存</h4>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm text-gray-600 mb-2">保存间隔</label>
            <input
              type="number"
              min="1"
              value={config.save_interval || 1}
              onChange={(e) => setConfig(prev => ({ ...prev, save_interval: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">每N轮保存</p>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-2">日志间隔</label>
            <input
              type="number"
              min="1"
              value={config.log_interval || 5}
              onChange={(e) => setConfig(prev => ({ ...prev, log_interval: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">每N轮打印</p>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-2">评估间隔</label>
            <input
              type="number"
              min="1"
              value={config.eval_interval || 25}
              onChange={(e) => setConfig(prev => ({ ...prev, eval_interval: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">每N轮评估</p>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-2">Web回调间隔</label>
            <input
              type="number"
              min="1"
              value={config.web_callback_interval || 10}
              onChange={(e) => setConfig(prev => ({ ...prev, web_callback_interval: parseInt(e.target.value) }))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-400 mt-1">每N步回调状态</p>
          </div>
        </div>
        
        <div className="mt-4 space-y-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.use_eval || false}
              onChange={(e) => setConfig(prev => ({ ...prev, use_eval: e.target.checked }))}
              className="rounded"
            />
            <span className="text-sm text-gray-700">启用评估</span>
          </label>
          {config.use_eval && (
            <div className="grid grid-cols-2 gap-4 ml-6 p-3 bg-blue-50 rounded-lg">
              <div>
                <label className="block text-sm text-gray-600 mb-1">评估回合数</label>
                <input
                  type="number"
                  min="1"
                  value={config.eval_episodes || 32}
                  onChange={(e) => setConfig(prev => ({ ...prev, eval_episodes: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-400 mt-1">每次评估运行的回合数</p>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">评估并行环境数</label>
                <input
                  type="number"
                  min="1"
                  value={config.n_eval_rollout_threads || 1}
                  onChange={(e) => setConfig(prev => ({ ...prev, n_eval_rollout_threads: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-400 mt-1">评估时的并行环境数</p>
              </div>
            </div>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.use_swanlab || false}
              onChange={(e) => setConfig(prev => ({ ...prev, use_swanlab: e.target.checked }))}
              className="rounded"
            />
            <span className="text-sm text-gray-700">启用 SwanLab 日志</span>
          </label>
          {config.use_swanlab && (
            <div className="ml-6">
              <label className="block text-sm text-gray-600 mb-1">SwanLab 模式</label>
              <select
                value={config.swanlab_mode || 'cloud'}
                onChange={(e) => setConfig(prev => ({ ...prev, swanlab_mode: e.target.value as any }))}
                className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="cloud">云端 (cloud)</option>
                <option value="local">本地 (local)</option>
                <option value="disabled">禁用 (disabled)</option>
              </select>
            </div>
          )}
        </div>
      </div>
      
      {/* 高级功能开关 */}
      <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Sparkles className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <h4 className="font-medium text-gray-900">高级功能配置</h4>
              <p className="text-xs text-gray-500 mt-0.5">
                传感器系统、编队协同、战术库等高级功能
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={enableAdvancedFeatures}
              disabled={!hasTaskLevelAdvancedSections}
              onChange={(e) => setEnableAdvancedFeatures(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-disabled:opacity-50 peer-disabled:cursor-not-allowed peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
          </label>
        </div>
        {!enableAdvancedFeatures && hasTaskLevelAdvancedSections && (
          <p className="text-xs text-purple-600 mt-3 flex items-center gap-1">
            <Info className="w-3 h-3" />
            启用后可在下一步配置传感器、战术库等高级功能
          </p>
        )}
        {!hasTaskLevelAdvancedSections && !isLoadingScenarioAdvancedConfig && (
          <p className="text-xs text-amber-700 mt-3 flex items-center gap-1">
            <Info className="w-3 h-3" />
            当前场景高级参数已在配置文件中完成，任务层无可配置项
          </p>
        )}
      </div>
    </div>
  )
  
  // 步骤5: 高级功能配置
  const renderStep5 = () => {
    if (isLoadingScenarioAdvancedConfig) {
      return (
        <div className="p-6 rounded-xl border border-gray-200 bg-white/70 text-sm text-gray-600 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          正在读取场景高级配置...
        </div>
      )
    }

    if (!hasTaskLevelAdvancedSections) {
      return (
        <div className="p-6 rounded-xl border border-amber-200 bg-amber-50/80 text-sm text-amber-800">
          当前场景高级参数已在配置文件中完成，任务层无可配置项。
        </div>
      )
    }

    const scenarioSensorEnabled = advancedSectionVisibility.sensor
    const scenarioSituationEnabled = advancedSectionVisibility.situation
    const scenarioCommandEnabled = isMultiAgentScenario() && advancedSectionVisibility.command
    const scenarioTacticsEnabled = advancedSectionVisibility.tactics
    const scenarioFormationRewardEnabled = isMultiAgentScenario() && advancedSectionVisibility.formationReward
    const scenarioShapleyEnabled = advancedSectionVisibility.shapley
    const hasTaskKey = (key: string) => allowedAdvancedOverrideKeySet.has(key)
    const sensorFieldsVisible = hasTaskKey('use_sensor_obs') || hasTaskKey('sensor_fusion_enabled') || hasTaskKey('radar_detection_range')
    const situationFieldsVisible = hasTaskKey('use_situation_obs')
    const commandFieldsVisible = hasTaskKey('enable_auto_command_execution') || hasTaskKey('enable_task_formation_policy')
    const tacticsFieldsVisible = hasTaskKey('tactics_mode') || hasTaskKey('tactics_update_interval')
    const tacticsAdvancedFieldsVisible =
      hasTaskKey('tactics_fixed') ||
      hasTaskKey('tactics_recommend_top_k') ||
      hasTaskKey('tactic_switch_cooldown') ||
      hasTaskKey('force_switch_on_threat') ||
      hasTaskKey('enable_battlefield_assessment') ||
      hasTaskKey('enable_tactic_discovery') ||
      hasTaskKey('use_custom_tactics')
    const observationFieldsVisible = hasTaskKey('use_tactical_obs') || hasTaskKey('use_formation_obs') || hasTaskKey('use_comm_obs')
    const formationRewardFieldsVisible =
      hasTaskKey('FormationKeepingReward_scale') ||
      hasTaskKey('LeadershipReward_scale') ||
      hasTaskKey('CoordinatedAttackReward_scale') ||
      hasTaskKey('CommunicationReward_scale')
    const shapleyFieldsVisible =
      hasTaskKey('shapley_num_samples') ||
      hasTaskKey('shapley_obs_dim') ||
      hasTaskKey('shapley_batch_size') ||
      hasTaskKey('shapley_max_history') ||
      hasTaskKey('shapley_value_source') ||
      hasTaskKey('shapley_use_running_baseline')

    return (
    <div className="space-y-4">
      {/* 传感器系统 */}
      {advancedSectionVisibility.sensor && sensorFieldsVisible && (
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('sensor')}
          className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-blue-50 to-transparent hover:from-blue-100"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Shield className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-left">
              <span className="font-medium text-gray-900">传感器系统</span>
              <p className="text-xs text-gray-500 mt-0.5">雷达探测与传感器融合</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={scenarioSensorEnabled}
                disabled
                readOnly
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
            {expandedSections.has('sensor') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </div>
        </button>
        {expandedSections.has('sensor') && scenarioSensorEnabled && (
          <div className="p-4 border-t border-gray-100 bg-blue-50/30 space-y-3">
            {hasTaskKey('use_sensor_obs') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_sensor_obs ?? true}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_sensor_obs: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">使用传感器观测数据</span>
              </label>
            )}
            {hasTaskKey('sensor_fusion_enabled') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.sensor_fusion_enabled || false}
                  onChange={(e) => setConfig(prev => ({ ...prev, sensor_fusion_enabled: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">启用传感器融合</span>
              </label>
            )}
            {hasTaskKey('radar_detection_range') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-600 mb-1">雷达探测距离 (m)</label>
                  <input
                    type="number"
                    value={config.radar_detection_range || 80000}
                    onChange={(e) => setConfig(prev => ({ ...prev, radar_detection_range: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* 态势感知 */}
      {advancedSectionVisibility.situation && situationFieldsVisible && (
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('situation')}
          className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-green-50 to-transparent hover:from-green-100"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <Crosshair className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-left">
              <span className="font-medium text-gray-900">态势感知</span>
              <p className="text-xs text-gray-500 mt-0.5">战场态势评估与分析</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={scenarioSituationEnabled}
                disabled
                readOnly
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
            </label>
            {expandedSections.has('situation') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </div>
        </button>
        {expandedSections.has('situation') && scenarioSituationEnabled && (
          <div className="p-4 border-t border-gray-100 bg-green-50/30 space-y-3">
            {hasTaskKey('use_situation_obs') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_situation_obs ?? true}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_situation_obs: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">使用态势观测 (+4维观测空间)</span>
              </label>
            )}
          </div>
        )}
      </div>
      )}

      {/* 编队指挥 - 仅多机场景显示 */}
      {isMultiAgentScenario() && advancedSectionVisibility.command && commandFieldsVisible && (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => toggleSection('command')}
            className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-purple-50 to-transparent hover:from-purple-100"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <Radio className="w-5 h-5 text-purple-600" />
              </div>
              <div className="text-left">
                <span className="font-medium text-gray-900">编队指挥决策</span>
                <p className="text-xs text-gray-500 mt-0.5">长机指挥与僚机协同</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={scenarioCommandEnabled}
                  disabled
                  readOnly
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
              {expandedSections.has('command') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
            </div>
          </button>
          {expandedSections.has('command') && scenarioCommandEnabled && (
            <div className="p-4 border-t border-gray-100 bg-purple-50/30 space-y-3">
              {hasTaskKey('enable_auto_command_execution') && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.enable_auto_command_execution ?? true}
                    onChange={(e) => setConfig(prev => ({ ...prev, enable_auto_command_execution: e.target.checked }))}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">僚机自动执行任务指令</span>
                </label>
              )}
              {hasTaskKey('enable_task_formation_policy') && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.enable_task_formation_policy ?? true}
                    onChange={(e) => setConfig(prev => ({ ...prev, enable_task_formation_policy: e.target.checked }))}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">任务驱动编队策略</span>
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {/* 战术库 */}
      {advancedSectionVisibility.tactics && tacticsFieldsVisible && (
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('tactics')}
          className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-orange-50 to-transparent hover:from-orange-100"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-orange-100 rounded-lg">
              <Target className="w-5 h-5 text-orange-600" />
            </div>
            <div className="text-left">
              <span className="font-medium text-gray-900">战术库</span>
              <p className="text-xs text-gray-500 mt-0.5">战术动作推荐与执行</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                checked={scenarioTacticsEnabled}
                disabled
                readOnly
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-600"></div>
            </label>
            {expandedSections.has('tactics') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </div>
        </button>
        {expandedSections.has('tactics') && scenarioTacticsEnabled && (
          <div className="p-4 border-t border-gray-100 bg-orange-50/30 space-y-3">
            {hasTaskKey('tactics_mode') && (
              <div>
                <label className="block text-xs text-gray-600 mb-1">战术模式</label>
                <select
                  value={config.tactics_mode || 'recommend'}
                  onChange={(e) => setConfig(prev => ({ ...prev, tactics_mode: e.target.value as any }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="recommend">推荐模式 - 智能推荐战术</option>
                  <option value="fixed">固定模式 - 使用预设战术</option>
                  <option value="phase">阶段模式 - 按战斗阶段切换</option>
                </select>
              </div>
            )}
            {hasTaskKey('tactics_update_interval') && (
              <div>
                <label className="block text-xs text-gray-600 mb-1">战术更新间隔 (秒)</label>
                <input
                  type="number"
                  step="0.1"
                  value={config.tactics_update_interval || 1.0}
                  onChange={(e) => setConfig(prev => ({ ...prev, tactics_update_interval: parseFloat(e.target.value) }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* 观察空间扩展 */}
      {advancedSectionVisibility.observation && observationFieldsVisible && (
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('obs_ext')}
          className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-transparent hover:from-indigo-100"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-100 rounded-lg">
              <Sparkles className="w-5 h-5 text-indigo-600" />
            </div>
            <div className="text-left">
              <span className="font-medium text-gray-900">观察空间扩展</span>
              <p className="text-xs text-gray-500 mt-0.5">增加额外观测维度</p>
            </div>
          </div>
          {expandedSections.has('obs_ext') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
        </button>
        {expandedSections.has('obs_ext') && (
          <div className="p-4 border-t border-gray-100 bg-indigo-50/30 space-y-2">
            {hasTaskKey('use_tactical_obs') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_tactical_obs || false}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_tactical_obs: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">战术观察 (+6维)</span>
              </label>
            )}
            {hasTaskKey('use_formation_obs') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_formation_obs || false}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_formation_obs: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">编队观察 (+8维)</span>
              </label>
            )}
            {hasTaskKey('use_comm_obs') && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_comm_obs || false}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_comm_obs: e.target.checked }))}
                  className="rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">通信观察 (+6维)</span>
              </label>
            )}
          </div>
        )}
      </div>
      )}

      {/* 编队奖励 - 仅多机场景显示 */}
      {isMultiAgentScenario() && advancedSectionVisibility.formationReward && formationRewardFieldsVisible && (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => toggleSection('formation_reward')}
            className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-yellow-50 to-transparent hover:from-yellow-100"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Users className="w-5 h-5 text-yellow-600" />
              </div>
              <div className="text-left">
                <span className="font-medium text-gray-900">编队奖励</span>
                <p className="text-xs text-gray-500 mt-0.5">协同作战奖励函数</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={scenarioFormationRewardEnabled}
                  disabled
                  readOnly
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-yellow-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-yellow-500"></div>
              </label>
              {expandedSections.has('formation_reward') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
            </div>
          </button>
          {expandedSections.has('formation_reward') && scenarioFormationRewardEnabled && (
            <div className="p-4 border-t border-gray-100 bg-yellow-50/30">
              <div className="grid grid-cols-2 gap-3">
                {hasTaskKey('FormationKeepingReward_scale') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">编队保持奖励</label>
                    <input
                      type="number"
                      step="0.01"
                      value={config.FormationKeepingReward_scale || 0.1}
                      onChange={(e) => setConfig(prev => ({ ...prev, FormationKeepingReward_scale: parseFloat(e.target.value) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                )}
                {hasTaskKey('LeadershipReward_scale') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">长机指挥奖励</label>
                    <input
                      type="number"
                      step="0.01"
                      value={config.LeadershipReward_scale || 0.15}
                      onChange={(e) => setConfig(prev => ({ ...prev, LeadershipReward_scale: parseFloat(e.target.value) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                )}
                {hasTaskKey('CoordinatedAttackReward_scale') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">协同攻击奖励</label>
                    <input
                      type="number"
                      step="0.01"
                      value={config.CoordinatedAttackReward_scale || 0.2}
                      onChange={(e) => setConfig(prev => ({ ...prev, CoordinatedAttackReward_scale: parseFloat(e.target.value) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                )}
                {hasTaskKey('CommunicationReward_scale') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">通信协作奖励</label>
                    <input
                      type="number"
                      step="0.01"
                      value={config.CommunicationReward_scale || 0.1}
                      onChange={(e) => setConfig(prev => ({ ...prev, CommunicationReward_scale: parseFloat(e.target.value) }))}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 自对弈进阶 */}
      {config.use_selfplay && (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => toggleSection('selfplay_adv')}
            className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-pink-50 to-transparent hover:from-pink-100"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-pink-100 rounded-lg"><Sparkles className="w-5 h-5 text-pink-600" /></div>
              <div className="text-left">
                <span className="font-medium text-gray-900">自对弈进阶</span>
                <p className="text-xs text-gray-500 mt-0.5">ELO、双策略池、交替训练、PFSP参数</p>
              </div>
            </div>
            {expandedSections.has('selfplay_adv') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </button>
          {expandedSections.has('selfplay_adv') && (
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-gray-600 mb-1">ELO K因子</label>
                  <input type="number" step={1} value={config.elo_k_factor || 32} onChange={(e) => setConfig(prev => ({ ...prev, elo_k_factor: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">胜负判断阈值</label>
                  <input type="number" step={10} value={config.win_threshold || 100} onChange={(e) => setConfig(prev => ({ ...prev, win_threshold: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs text-gray-600 mb-1">对手多样性间隔</label>
                  <input type="number" min={0} value={config.opponent_diversity || 0} onChange={(e) => setConfig(prev => ({ ...prev, opponent_diversity: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  <p className="text-[10px] text-gray-400">0=无约束</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={config.dynamic_k_factor || false} onChange={(e) => setConfig(prev => ({ ...prev, dynamic_k_factor: e.target.checked }))} className="rounded" />
                  <span className="text-sm text-gray-700">动态K因子</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={config.selfplay_dual_policy || false} onChange={(e) => setConfig(prev => ({ ...prev, selfplay_dual_policy: e.target.checked }))} className="rounded" />
                  <span className="text-sm text-gray-700">双策略池</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={config.alternate_training || false} onChange={(e) => setConfig(prev => ({ ...prev, alternate_training: e.target.checked, selfplay_dual_policy: e.target.checked ? true : prev.selfplay_dual_policy }))} className="rounded" />
                  <span className="text-sm text-gray-700">交替训练</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={config.use_diverse_pruning ?? true} onChange={(e) => setConfig(prev => ({ ...prev, use_diverse_pruning: e.target.checked }))} className="rounded" />
                  <span className="text-sm text-gray-700">多样性修剪</span>
                </label>
              </div>
              {config.dynamic_k_factor && (
                <div className="w-1/3">
                  <label className="block text-xs text-gray-600 mb-1">K因子衰减率</label>
                  <input type="number" step={0.01} value={config.k_factor_decay || 0.95} onChange={(e) => setConfig(prev => ({ ...prev, k_factor_decay: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {config.selfplay_dual_policy && (
                <div className="grid grid-cols-3 gap-3 p-3 bg-pink-50 rounded-lg">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">训练侧</label>
                    <select value={config.selfplay_train_side || 'ego'} onChange={(e) => setConfig(prev => ({ ...prev, selfplay_train_side: e.target.value as any }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                      <option value="ego">Ego（己方）</option>
                      <option value="enm">Enemy（敌方）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Ego 初始 ELO</label>
                    <input type="number" value={config.init_elo_ego ?? ''} placeholder="同 init_elo" onChange={(e) => setConfig(prev => ({ ...prev, init_elo_ego: e.target.value ? parseFloat(e.target.value) : null }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Enemy 初始 ELO</label>
                    <input type="number" value={config.init_elo_enm ?? ''} placeholder="同 init_elo" onChange={(e) => setConfig(prev => ({ ...prev, init_elo_enm: e.target.value ? parseFloat(e.target.value) : null }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                </div>
              )}
              {config.alternate_training && (
                <div className="w-1/3">
                  <label className="block text-xs text-gray-600 mb-1">交替间隔 (轮)</label>
                  <input type="number" min={1} value={config.alternate_interval || 50} onChange={(e) => setConfig(prev => ({ ...prev, alternate_interval: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {config.selfplay_algorithm === 'pfsp' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">PFSP λ (温度)</label>
                    <input type="number" step={0.1} value={config.pfsp_lam || 1.0} onChange={(e) => setConfig(prev => ({ ...prev, pfsp_lam: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                    <p className="text-[10px] text-gray-400">越大越均匀</p>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">PFSP s (缩放)</label>
                    <input type="number" step={10} value={config.pfsp_s || 100} onChange={(e) => setConfig(prev => ({ ...prev, pfsp_s: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                </div>
              )}
              {config.use_diverse_pruning && (
                <div className="w-1/3">
                  <label className="block text-xs text-gray-600 mb-1">多样性保留比例</label>
                  <input type="number" step={0.05} min={0} max={1} value={config.prune_diversity_ratio || 0.3} onChange={(e) => setConfig(prev => ({ ...prev, prune_diversity_ratio: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 战术模块进阶 */}
      {scenarioTacticsEnabled && tacticsAdvancedFieldsVisible && (
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <button
            onClick={() => toggleSection('tactics_adv')}
            className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-amber-50 to-transparent hover:from-amber-100"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg"><Target className="w-5 h-5 text-amber-600" /></div>
              <div className="text-left">
                <span className="font-medium text-gray-900">战术模块进阶</span>
                <p className="text-xs text-gray-500 mt-0.5">固定战术、推荐数、冷却、发现</p>
              </div>
            </div>
            {expandedSections.has('tactics_adv') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </button>
          {expandedSections.has('tactics_adv') && (
            <div className="p-4 space-y-3">
              {config.tactics_mode === 'fixed' && hasTaskKey('tactics_fixed') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">固定战术 ID</label>
                  <input type="text" value={config.tactics_fixed || ''} onChange={(e) => setConfig(prev => ({ ...prev, tactics_fixed: e.target.value || null }))} placeholder="输入战术 ID" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                {hasTaskKey('tactics_recommend_top_k') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">推荐 Top-K</label>
                    <input type="number" min={1} value={config.tactics_recommend_top_k || 1} onChange={(e) => setConfig(prev => ({ ...prev, tactics_recommend_top_k: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                )}
                {hasTaskKey('tactic_switch_cooldown') && (
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">切换冷却 (秒)</label>
                    <input type="number" step={0.5} value={config.tactic_switch_cooldown || 3} onChange={(e) => setConfig(prev => ({ ...prev, tactic_switch_cooldown: parseFloat(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-4">
                {hasTaskKey('force_switch_on_threat') && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={config.force_switch_on_threat ?? true} onChange={(e) => setConfig(prev => ({ ...prev, force_switch_on_threat: e.target.checked }))} className="rounded" />
                    <span className="text-sm text-gray-700">导弹告警时强制切换规避</span>
                  </label>
                )}
                {hasTaskKey('enable_battlefield_assessment') && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={config.enable_battlefield_assessment ?? true} onChange={(e) => setConfig(prev => ({ ...prev, enable_battlefield_assessment: e.target.checked }))} className="rounded" />
                    <span className="text-sm text-gray-700">战场评估</span>
                  </label>
                )}
                {hasTaskKey('enable_tactic_discovery') && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={config.enable_tactic_discovery || false} onChange={(e) => setConfig(prev => ({ ...prev, enable_tactic_discovery: e.target.checked }))} className="rounded" />
                    <span className="text-sm text-gray-700">自动战术发现</span>
                  </label>
                )}
                {hasTaskKey('use_custom_tactics') && (
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={config.use_custom_tactics || false} onChange={(e) => setConfig(prev => ({ ...prev, use_custom_tactics: e.target.checked }))} className="rounded" />
                    <span className="text-sm text-gray-700">加载自定义战术</span>
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 可解释性分析 */}
      {advancedSectionVisibility.shapley && shapleyFieldsVisible && (
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('explainability')}
          className="w-full p-4 flex items-center justify-between bg-gradient-to-r from-cyan-50 to-transparent hover:from-cyan-100"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 bg-cyan-100 rounded-lg"><Brain className="w-5 h-5 text-cyan-600" /></div>
            <div className="text-left">
              <span className="font-medium text-gray-900">可解释性分析</span>
              <p className="text-xs text-gray-500 mt-0.5">Shapley 值特征归因分析</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative inline-flex items-center cursor-pointer" onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" checked={scenarioShapleyEnabled} disabled readOnly className="sr-only peer" />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-cyan-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-600"></div>
            </label>
            {expandedSections.has('explainability') ? <ChevronUp className="w-5 h-5 text-gray-400" /> : <ChevronDown className="w-5 h-5 text-gray-400" />}
          </div>
        </button>
        {expandedSections.has('explainability') && scenarioShapleyEnabled && (
          <div className="p-4 space-y-3 bg-cyan-50/30">
            <div className="grid grid-cols-3 gap-3">
              {hasTaskKey('shapley_num_samples') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">蒙特卡洛样本数</label>
                  <input type="number" min={10} value={config.shapley_num_samples || 100} onChange={(e) => setConfig(prev => ({ ...prev, shapley_num_samples: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {hasTaskKey('shapley_obs_dim') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">观测维度</label>
                  <input type="number" value={config.shapley_obs_dim || 21} onChange={(e) => setConfig(prev => ({ ...prev, shapley_obs_dim: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {hasTaskKey('shapley_batch_size') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">批量大小</label>
                  <input type="number" value={config.shapley_batch_size || 32} onChange={(e) => setConfig(prev => ({ ...prev, shapley_batch_size: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {hasTaskKey('shapley_max_history') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">最大历史记录</label>
                  <input type="number" value={config.shapley_max_history || 100} onChange={(e) => setConfig(prev => ({ ...prev, shapley_max_history: parseInt(e.target.value) }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                </div>
              )}
              {hasTaskKey('shapley_value_source') && (
                <div>
                  <label className="block text-xs text-gray-600 mb-1">值函数来源</label>
                  <select value={config.shapley_value_source || 'critic'} onChange={(e) => setConfig(prev => ({ ...prev, shapley_value_source: e.target.value as any }))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm">
                    <option value="critic">Critic (状态值)</option>
                    <option value="actor">Actor (动作选择)</option>
                  </select>
                </div>
              )}
            </div>
            {hasTaskKey('shapley_use_running_baseline') && (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={config.shapley_use_running_baseline ?? true} onChange={(e) => setConfig(prev => ({ ...prev, shapley_use_running_baseline: e.target.checked }))} className="rounded" />
                <span className="text-sm text-gray-700">运行均值基线</span>
              </label>
            )}
          </div>
        )}
      </div>
      )}

      {/* 提示信息 */}
      <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-700">
            <p className="font-medium mb-1">关于高级功能</p>
            <ul className="list-disc list-inside space-y-1 text-blue-600">
              <li>高级功能会增加训练复杂度，建议先在简单场景测试</li>
              <li>任务仅覆盖任务层参数，场景配置文件中的场景层开关保持优先</li>
              <li>多机场景特有功能仅在选择相应场景时显示</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
  }
  
  // 步骤6: 确认创建
  const renderStep6 = () => {
    const taskType = selectedScenario ? inferTaskTypeFromScenario(config.scenario_name) : 'unknown'
    
    const enabledAdvancedFeatures = []
    if (config.enable_sensor_system) enabledAdvancedFeatures.push('传感器系统')
    if (config.enable_situation_awareness) enabledAdvancedFeatures.push('态势感知')
    if (config.enable_command_decision) enabledAdvancedFeatures.push('编队指挥')
    if (config.enable_tactics_module) enabledAdvancedFeatures.push('战术库')
    if (config.use_formation_rewards) enabledAdvancedFeatures.push('编队奖励')
    if (config.use_tactical_obs || config.use_formation_obs || config.use_comm_obs) enabledAdvancedFeatures.push('观察扩展')
    if (config.enable_shapley_analysis) enabledAdvancedFeatures.push('Shapley 分析')
    if (config.use_prior) enabledAdvancedFeatures.push('先验知识')

    return (
      <div className="space-y-5">
        {/* 配置摘要 */}
        <div className="bg-white/60 rounded-xl p-6 border border-gray-200">
          <h3 className="font-bold text-gray-900 mb-5 flex items-center gap-2">
            <div className="p-2 bg-gradient-to-br from-emerald-500 to-green-600 rounded-xl shadow-lg shadow-emerald-500/20">
              <CheckCircle className="w-5 h-5 text-white" />
            </div>
            配置摘要
          </h3>

          {/* 核心参数网格 */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { label: '任务名称', value: taskName || '未命名', color: 'blue' },
              { label: '算法', value: config.algorithm_name.toUpperCase(), color: 'indigo' },
              { label: '对战方式', value: battleMode === 'selfplay' ? '🔄 自对弈' : battleMode === 'baseline' ? '🤖 对战基线' : '🔗 共享策略', color: 'emerald' },
              { label: '总训练步数', value: `${(config.num_env_steps / 1_000_000).toFixed(1)}M`, color: 'orange' },
              { label: '并行环境', value: `${config.n_rollout_threads} 个`, color: 'cyan' },
              { label: '学习率', value: `${config.lr}`, color: 'purple' },
            ].map((item, i) => (
              <div key={i} className={`p-3 bg-gradient-to-br from-${item.color}-50 to-white rounded-xl border border-${item.color}-100`}>
                <p className={`text-[10px] font-medium text-${item.color}-600 uppercase tracking-wide`}>{item.label}</p>
                <p className="font-bold text-gray-900 mt-1 text-sm">{item.value}</p>
              </div>
            ))}
          </div>

          {/* 场景路径 */}
          <div className="mt-4 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200/60 flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg flex-shrink-0">
              <FolderOpen className="w-4 h-4 text-blue-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-blue-600 font-medium uppercase tracking-wide">场景配置</p>
              <p className="font-mono text-blue-800 text-sm truncate">{config.scenario_name}</p>
            </div>
            <div className="ml-auto px-2 py-1 bg-white/80 rounded-lg border border-blue-200/60">
              <p className="text-[10px] text-gray-500">类型</p>
              <p className="font-mono text-xs font-semibold text-gray-700">{taskType}</p>
            </div>
          </div>

          {/* 高级功能标签 */}
          {enabledAdvancedFeatures.length > 0 && (
            <div className="mt-4 p-3 bg-gradient-to-r from-purple-50 to-violet-50 rounded-xl border border-purple-200/60">
              <p className="text-[10px] text-purple-600 font-medium mb-2 uppercase tracking-wide">已启用功能</p>
              <div className="flex flex-wrap gap-1.5">
                {enabledAdvancedFeatures.map((feature, i) => (
                  <span key={i} className="px-2.5 py-1 bg-white/80 text-purple-700 rounded-lg text-xs font-medium border border-purple-200/60">
                    {feature}
                  </span>
                ))}
              </div>
            </div>
          )}

          {taskDescription && (
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-[10px] text-gray-500 font-medium uppercase tracking-wide">描述</p>
              <p className="text-gray-700 mt-1 text-sm">{taskDescription}</p>
            </div>
          )}
        </div>

        {/* 验证错误 */}
        {configValidation.errors.length > 0 && (
          <div className="p-4 bg-red-50/80 rounded-xl border border-red-200/60">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-red-100 rounded-lg flex-shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
              </div>
              <div className="text-sm">
                <p className="font-semibold text-red-800 mb-1">配置错误</p>
                <ul className="space-y-1 text-red-600">
                  {configValidation.errors.map((err, i) => <li key={i} className="flex items-start gap-1.5"><span className="mt-1.5 w-1 h-1 rounded-full bg-red-400 flex-shrink-0" />{err}</li>)}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* 验证警告 */}
        {configValidation.warnings.length > 0 && (
          <div className="p-4 bg-amber-50/80 rounded-xl border border-amber-200/60">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-amber-100 rounded-lg flex-shrink-0 mt-0.5">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-sm">
                <p className="font-semibold text-amber-800 mb-1">配置建议</p>
                <ul className="space-y-1 text-amber-700">
                  {configValidation.warnings.map((warn, i) => <li key={i} className="flex items-start gap-1.5"><span className="mt-1.5 w-1 h-1 rounded-full bg-amber-400 flex-shrink-0" />{warn}</li>)}
                </ul>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 bg-white/70 rounded-xl border border-gray-200">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={strictValidation}
              onChange={(e) => setStrictValidation(e.target.checked)}
              className="rounded"
            />
            启用严格校验（存在配置建议时也阻止创建）
          </label>
          {strictValidation && configValidation.warnings.length > 0 && (
            <p className="text-xs text-amber-700 mt-2">
              当前有 {configValidation.warnings.length} 条配置建议，严格校验已启用，修复后才可创建。
            </p>
          )}
        </div>

        {/* 创建后提示 */}
        <div className="p-4 bg-gradient-to-r from-emerald-50 to-green-50 rounded-xl border border-emerald-200/60">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-emerald-100 rounded-lg flex-shrink-0">
              <Info className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-sm text-emerald-700">
              <p className="font-semibold mb-1">创建后</p>
              <ul className="space-y-1 text-emerald-600">
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-400" />任务将以"等待中"状态创建</li>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-400" />您可以在任务列表中启动训练</li>
                <li className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-400" />训练日志和模型将保存到服务器</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    )
  }
  
  // ==================== 主渲染 ====================
  const currentStepInfo = STEPS[currentStep - 1]
  const totalSteps = enableAdvancedFeatures ? STEPS.length : STEPS.length - 1
  const displayStep = (!enableAdvancedFeatures && currentStep === 6) ? 5 : (currentStep > 5 && !enableAdvancedFeatures ? currentStep - 1 : currentStep)
  const visibleSteps = STEPS.filter((step) => enableAdvancedFeatures || step.id !== 5)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6"
      >
        {/* ===== 顶部导航 ===== */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between mb-6"
        >
          <div className="flex items-center gap-4">
            <motion.button
              whileHover={{ scale: 1.05, x: -2 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => navigate('/tasks')}
              className="p-2.5 hover:bg-white/80 rounded-xl transition-all text-gray-500 hover:text-gray-700 hover:shadow-sm"
            >
              <ArrowLeft className="w-5 h-5" />
            </motion.button>
            <div>
              <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <motion.div
                  whileHover={{ rotate: 10, scale: 1.1 }}
                  className="p-2.5 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl shadow-lg shadow-blue-500/25"
                >
                  <Rocket className="w-5 h-5 text-white" />
                </motion.div>
                创建训练任务
              </h1>
            </div>
          </div>
          <div className="text-sm text-gray-500 bg-white/70 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/80">
            步骤 <span className="font-bold text-blue-600 text-base">{displayStep}</span> / {totalSteps}
          </div>
        </motion.div>

        {/* ===== 步骤指示器 ===== */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-6 bg-white/70 backdrop-blur-xl rounded-2xl p-4 border border-white/80 shadow-lg"
        >
          <div className="flex items-center justify-between">
            {visibleSteps.map((step, index) => {
              const isActive = currentStep === step.id
              const isCompleted = currentStep > step.id
              const isAccessible = isCompleted || isActive
              const Icon = step.icon

              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1 group relative">
                    <motion.button
                      whileHover={isAccessible ? { scale: 1.1 } : {}}
                      whileTap={isAccessible ? { scale: 0.95 } : {}}
                      onClick={() => isAccessible && setCurrentStep(step.id)}
                      disabled={!isAccessible}
                      title={step.description}
                      className={`
                        relative flex items-center justify-center w-12 h-12 rounded-2xl transition-all duration-300
                        ${isActive
                          ? 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/30 scale-110'
                          : isCompleted
                          ? 'bg-gradient-to-br from-emerald-500 to-green-600 text-white cursor-pointer hover:shadow-md'
                          : 'bg-gray-100 text-gray-400'}
                      `}
                    >
                      {isCompleted && !isActive ? <CheckCircle className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                      {isActive && <span className="absolute inset-0 rounded-2xl animate-ping bg-blue-400/20" />}
                    </motion.button>
                    <p className={`text-xs mt-2 text-center font-medium transition-colors ${
                      isActive ? 'text-blue-600' : isCompleted ? 'text-emerald-600' : 'text-gray-400'}`}>
                      {step.name}
                    </p>
                    {/* Tooltip */}
                    <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                      <div className="bg-gray-800 text-white text-[10px] px-2 py-1 rounded-md whitespace-nowrap shadow-lg">
                        {step.description}
                      </div>
                    </div>
                  </div>
                  {index < visibleSteps.length - 1 && (
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      className={`flex-1 h-1 mx-2 rounded-full transition-colors duration-300 origin-left ${
                        currentStep > step.id ? 'bg-gradient-to-r from-emerald-500 to-green-500' : 'bg-gray-200'}`}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </motion.div>

        {/* ===== 步骤内容 ===== */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white/70 backdrop-blur-xl rounded-2xl border border-white/80 shadow-lg p-6 mb-6"
        >
          <div className="mb-6 pb-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <motion.div
                key={currentStep}
                initial={{ scale: 0.8, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                className={`p-2.5 rounded-xl shadow-lg ${
                  currentStep === 6
                    ? 'bg-gradient-to-br from-emerald-500 to-green-600 shadow-emerald-500/25'
                    : 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-blue-500/25'
                }`}
              >
                {(() => { const Icon = currentStepInfo.icon; return <Icon className="w-5 h-5 text-white" /> })()}
              </motion.div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">{currentStepInfo.name}</h2>
                <p className="text-sm text-gray-500">{currentStepInfo.description}</p>
              </div>
            </div>
          </div>
          
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {currentStep === 1 && renderStep1()}
              {currentStep === 2 && renderStep2()}
              {currentStep === 3 && renderStep3()}
              {currentStep === 4 && renderStep4()}
              {currentStep === 5 && renderStep5()}
              {currentStep === 6 && renderStep6()}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* ===== 底部导航 ===== */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="flex items-center justify-between bg-white/70 backdrop-blur-xl rounded-2xl border border-white/80 shadow-lg p-4"
        >
          <motion.button
            whileHover={{ scale: 1.03, x: -2 }}
            whileTap={{ scale: 0.97 }}
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl flex items-center gap-2 font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
          >
            <ArrowLeft className="w-4 h-4" />
            上一步
          </motion.button>

          <div className="hidden sm:flex items-center gap-1.5">
            {visibleSteps.map((_, i) => (
              <motion.div
                key={i}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: i * 0.05 }}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i + 1 === displayStep ? 'w-8 bg-gradient-to-r from-blue-500 to-indigo-500' : i + 1 < displayStep ? 'w-2 bg-emerald-500' : 'w-2 bg-gray-300'}`}
              />
            ))}
          </div>

          {(currentStep < STEPS.length && (enableAdvancedFeatures || currentStep < 5)) ? (
            <motion.button
              whileHover={{ scale: 1.03, y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleNext}
              className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl flex items-center gap-2 font-medium shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/30 transition-all duration-200"
            >
              下一步
              <ChevronRight className="w-4 h-4" />
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.03, y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || shouldBlockCreate}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white rounded-xl flex items-center gap-2 font-semibold shadow-lg shadow-emerald-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  创建中...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  创建任务
                </>
              )}
            </motion.button>
          )}
        </motion.div>
      </motion.div>
    </div>
  )
}
