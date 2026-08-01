/**
 * 创建训练任务模态框
 * 向导式配置训练参数 - 优化版
 */
import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import yaml from 'js-yaml'
import {
  X,
  ChevronRight,
  ChevronLeft,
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
  Brain,
  AlertTriangle,
  Clock,
  Star,
  Rocket,
  Search,
  Map,
} from 'lucide-react'
import toast from 'react-hot-toast'
import scenarioService, { type ScenarioFile } from '@/services/scenarioService'
import { trainingService } from '@/services/trainingService'
import {
  type TrainingConfig,
  ALGORITHM_OPTIONS,
  BATTLE_MODE_OPTIONS,
  SELFPLAY_ALGORITHM_OPTIONS,
  DEFAULT_TRAINING_CONFIG,
  inferTaskTypeFromScenario,
  scenarioNeedsMultiAgent,
  recommendAlgorithm,
  validateTrainingConfig,
  normalizeAdvancedFeatureConfig,
  buildAdvancedFeatureOverrides,
  getTaskAdvancedSectionVisibility,
  getTaskAdvancedOverrideKeysForVisibility,
  filterTaskAdvancedOverrideKeysByScenario,
  pickTaskAdvancedValuesFromScenario,
} from '@/types/training'
import { ScenarioVisualPreview, type AircraftPosition } from '@/components/scenarios'
import ScenarioWizard from './ScenarioWizard'
import { type ScenarioWizardConfig, generateTaskLabel } from '@/types/scenarioWizard'

// ============================================================
//                     本地存储键名
// ============================================================
const RECENT_SCENARIOS_KEY = 'cac_recent_scenarios'
const MAX_RECENT_SCENARIOS = 5

// ============================================================
//                        类型定义
// ============================================================

interface CreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess?: (taskId?: number) => void
  initialScenarioPath?: string | null
}

type BattleMode = 'selfplay' | 'baseline' | 'shared'

// ============================================================
//                        步骤定义
// ============================================================

const STEPS = [
  { id: 1, name: '选择场景', icon: FileText, description: '选择训练场景配置' },
  { id: 2, name: '算法配置', icon: Settings, description: '选择算法和对战方式' },
  { id: 3, name: '超参数', icon: Zap, description: '配置训练超参数' },
  { id: 4, name: '计算资源', icon: Cpu, description: '配置计算资源' },
  { id: 5, name: '高级功能', icon: Settings, description: '可选高级功能配置' },
  { id: 6, name: '确认创建', icon: CheckCircle, description: '检查配置并创建' },
]

// ============================================================
//                        主组件
// ============================================================

export default function CreateTaskModal({
  isOpen,
  onClose,
  onSuccess,
  initialScenarioPath = null,
}: CreateTaskModalProps) {
  const queryClient = useQueryClient()
  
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
  
  // 新增状态
  const [quickStartMode, setQuickStartMode] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [previewContent, setPreviewContent] = useState<string | null>(null)
  const [recentScenarios, setRecentScenarios] = useState<string[]>([])
  const [showScenarioWizard, setShowScenarioWizard] = useState(false)
  const [customScenarioConfig, setCustomScenarioConfig] = useState<ScenarioWizardConfig | null>(null)
  const [collapsedScenarioGroups, setCollapsedScenarioGroups] = useState<Set<string>>(new Set())
  const scenarioGroupsInitializedRef = useRef(false)
  
  // ==================== 加载最近使用的场景 ====================
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RECENT_SCENARIOS_KEY)
      if (saved) {
        setRecentScenarios(JSON.parse(saved))
      }
    } catch {
      // 忽略错误
    }
  }, [])
  
  // ==================== 保存最近使用的场景 ====================
  const saveRecentScenario = useCallback((path: string) => {
    setRecentScenarios(prev => {
      const filtered = prev.filter(p => p !== path)
      const updated = [path, ...filtered].slice(0, MAX_RECENT_SCENARIOS)
      try {
        localStorage.setItem(RECENT_SCENARIOS_KEY, JSON.stringify(updated))
      } catch {
        // 忽略错误
      }
      return updated
    })
  }, [])
  
  // ==================== 查询场景列表 ====================
  const { data: scenarioFiles, isLoading: isLoadingScenarios } = useQuery({
    queryKey: ['scenario-files-for-training', filterType],
    queryFn: () => scenarioService.getScenarioFiles(filterType ? { scenario_type: filterType } : undefined),
    enabled: isOpen,
    staleTime: 5 * 60 * 1000,
  })
  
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
    const groupMap = new globalThis.Map<string, ScenarioFile[]>()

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
      
      // 自动推荐算法
      const recommended = recommendAlgorithm(scenarioPath)
      setConfig(prev => ({
        ...prev,
        scenario_name: scenarioPath.replace(/\.yaml$/, ''),
        algorithm_name: recommended,
      }))
      
      // 自动生成任务名
      if (!taskName) {
        const parts = scenarioPath.split('/')
        const baseName = parts[parts.length - 1].replace(/\.yaml$/, '')
        setTaskName(`${baseName}_${new Date().toISOString().split('T')[0]}`)
      }
      
      // 加载预览内容
      loadScenarioPreview(scenarioPath)
    }
  }, [selectedScenario, taskName])
  
  // ==================== 加载场景预览 ====================
  const loadScenarioPreview = async (path: string) => {
    setIsLoadingScenarioAdvancedConfig(true)
    try {
      const data = await scenarioService.getFileContent(path)
      setPreviewContent(data.content)
      const parsed = yaml.load(data.content)
      const parsedConfig = parsed && typeof parsed === 'object'
        ? parsed as Record<string, any>
        : null
      setScenarioAdvancedConfig(parsedConfig)
      if (parsedConfig) {
        const preset = pickTaskAdvancedValuesFromScenario(parsedConfig)
        setConfig(prev => ({ ...prev, ...preset }))
      }
    } catch {
      setPreviewContent(null)
      setScenarioAdvancedConfig(null)
    } finally {
      setIsLoadingScenarioAdvancedConfig(false)
    }
  }
  
  // ==================== 解析预览数据 ====================
  const previewAircrafts = useMemo((): AircraftPosition[] => {
    if (!previewContent) return []
    
    const aircrafts: AircraftPosition[] = []
    try {
      const configMatch = previewContent.match(/aircraft_configs:\s*\{([\s\S]*?)\n\}/m)
      if (!configMatch) return aircrafts
      
      const configStr = configMatch[1]
      const aircraftMatches = configStr.matchAll(/([AB]\d+):\s*\{([\s\S]*?)(?=\n\s+[AB]\d+:|$)/g)
      
      for (const match of aircraftMatches) {
        const id = match[1]
        const acConfig = match[2]
        
        const colorMatch = acConfig.match(/color:\s*(\w+)/)
        const coalition = colorMatch?.[1] as 'Red' | 'Blue' || (id.startsWith('A') ? 'Red' : 'Blue')
        
        const lonMatch = acConfig.match(/ic_long_gc_deg:\s*([\d.-]+)/)
        const latMatch = acConfig.match(/ic_lat_geod_deg:\s*([\d.-]+)/)
        const altMatch = acConfig.match(/ic_h_sl_ft:\s*([\d.-]+)/)
        const headingMatch = acConfig.match(/ic_psi_true_deg:\s*([\d.-]+)/)
        
        if (lonMatch && latMatch) {
          aircrafts.push({
            id,
            coalition,
            longitude: parseFloat(lonMatch[1]),
            latitude: parseFloat(latMatch[1]),
            altitude: altMatch ? parseFloat(altMatch[1]) * 0.3048 : 6000,
            heading: headingMatch ? parseFloat(headingMatch[1]) : 0,
          })
        }
      }
    } catch (e) {
      console.error('Failed to parse preview:', e)
    }
    
    return aircrafts
  }, [previewContent])
  
  const previewCenter = useMemo((): [number, number, number] => {
    if (!previewContent) return [120, 60, 0]
    const match = previewContent.match(/battle_field_center:\s*\[([\d.-]+),\s*([\d.-]+),\s*([\d.-]+)\]/)
    if (match) {
      return [parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3])]
    }
    return [120, 60, 0]
  }, [previewContent])
  
  // ==================== 最近使用的场景文件 ====================
  const recentScenarioFiles = useMemo(() => {
    if (!scenarioFiles) return []
    return recentScenarios
      .map(path => scenarioFiles.find(f => f.path === path))
      .filter((f): f is ScenarioFile => f !== undefined)
  }, [scenarioFiles, recentScenarios])

  useEffect(() => {
    if (!isOpen || !scenarioFiles || !initialScenarioPath) return
    const matchedScenario = scenarioFiles.find(file => file.path === initialScenarioPath)
    if (!matchedScenario) return
    setSelectedScenario(prev => prev?.path === matchedScenario.path ? prev : matchedScenario)
  }, [initialScenarioPath, isOpen, scenarioFiles])
  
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

      const validation = configValidation
      if (validation.errors.length > 0) {
        throw new Error(validation.errors[0])
      }
      if (strictValidation && validation.warnings.length > 0) {
        throw new Error(`严格校验未通过：${validation.warnings[0]}`)
      }
      
      // 保存到最近使用
      saveRecentScenario(selectedScenario.path)
      
      const finalConfig = { ...resolvedTrainingConfig }
      return trainingService.createTask({
        name: taskName.trim(),
        algorithm: finalConfig.algorithm_name,
        description: taskDescription || undefined,
        config: finalConfig,
      })
    },
    onSuccess: (createdTask) => {
      toast.success('训练任务创建成功')
      queryClient.invalidateQueries({ queryKey: ['tasks'] })
      onSuccess?.(createdTask?.id)
      handleClose()
    },
    onError: (error: any) => {
      toast.error('创建失败: ' + (error?.response?.data?.detail || error?.message || '未知错误'))
    },
  })
  
  // ==================== 快速启动 ====================
  const handleQuickStart = () => {
    if (!selectedScenario) {
      toast.error('请先选择一个场景')
      return
    }
    
    // 使用推荐配置
    const recommended = recommendAlgorithm(selectedScenario.path)
    const parts = selectedScenario.path.split('/')
    const baseName = parts[parts.length - 1].replace(/\.yaml$/, '')
    
    setTaskName(`${baseName}_${new Date().toISOString().split('T')[0]}`)
    setConfig(prev => ({
      ...prev,
      algorithm_name: recommended,
      scenario_name: selectedScenario.path.replace(/\.yaml$/, ''),
    }))
    
    // 直接跳到最后一步
    setQuickStartMode(true)
    setCurrentStep(6)
  }
  
  // ==================== 辅助函数 ====================
  const handleClose = () => {
    setCurrentStep(1)
    setConfig({ ...DEFAULT_TRAINING_CONFIG })
    setTaskName('')
    setTaskDescription('')
    setSelectedScenario(null)
    setBattleMode('selfplay')
    setSearchTerm('')
    setQuickStartMode(false)
    setStrictValidation(false)
    setShowPreview(false)
    setPreviewContent(null)
    setScenarioAdvancedConfig(null)
    setIsLoadingScenarioAdvancedConfig(false)
    setCollapsedScenarioGroups(new Set())
    scenarioGroupsInitializedRef.current = false
    onClose()
  }
  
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
    // 验证当前步骤
    if (currentStep === 1 && !selectedScenario) {
      toast.error('请选择一个场景')
      return
    }
    if (currentStep === 2 && !config.algorithm_name) {
      toast.error('请选择算法')
      return
    }
    
    let nextStep = currentStep + 1
    
    // 如果不启用高级功能，跳过步骤5
    if (nextStep === 5 && (!enableAdvancedFeatures || !hasTaskLevelAdvancedSections)) {
      nextStep = 6
    }
    
    if (nextStep <= STEPS.length) {
      setCurrentStep(nextStep)
    }
  }
  
  const handlePrevious = () => {
    let prevStep = currentStep - 1
    
    // 如果不启用高级功能，跳过步骤5
    if (prevStep === 5 && (!enableAdvancedFeatures || !hasTaskLevelAdvancedSections)) {
      prevStep = 4
    }
    
    if (prevStep >= 1) {
      setCurrentStep(prevStep)
    }
  }
  
  // 判断是否为多机场景
  const isMultiAgentScenario = () => {
    if (!selectedScenario) return false
    const path = selectedScenario.path.toLowerCase()
    return path.includes('2v2') || path.includes('3v2') || path.includes('3v3') || 
           path.includes('3v5') || path.includes('4v4')
  }
  
  
  // ==================== 渲染步骤内容 ====================
  
  // 步骤1: 选择场景
  const renderStep1 = () => {
    // 获取场景类型标签
    const getScenarioTags = (path: string) => {
      const tags: Array<{ label: string; color: string }> = []
      const lowerPath = path.toLowerCase()
      
      if (lowerPath.includes('hierarchy')) {
        tags.push({ label: '分层控制', color: 'bg-purple-100 text-purple-700' })
      }
      if (lowerPath.includes('shootmissile') || lowerPath.includes('shoot')) {
        tags.push({ label: '导弹', color: 'bg-orange-100 text-orange-700' })
      }
      if (lowerPath.includes('selfplay')) {
        tags.push({ label: '自对弈', color: 'bg-green-100 text-green-700' })
      }
      if (lowerPath.includes('baseline')) {
        tags.push({ label: '基线', color: 'bg-blue-100 text-blue-700' })
      }
      if (lowerPath.includes('fullfeature')) {
        tags.push({ label: '全功能', color: 'bg-yellow-100 text-yellow-700' })
      }
      
      return tags
    }
    
    return (
    <div className="space-y-4">
      {/* 自定义场景入口 */}
      <div className="p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-200 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-100 rounded-lg">
              <Settings className="w-5 h-5 text-indigo-600" />
            </div>
            <div>
              <p className="font-semibold text-indigo-800">自定义场景配置</p>
              <p className="text-xs text-indigo-600">通过向导按维度组合创建自定义场景</p>
            </div>
          </div>
          <button
            onClick={() => setShowScenarioWizard(true)}
            className="px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-xl flex items-center gap-2 text-sm font-medium shadow-sm transition-all"
          >
            <Sparkles className="w-4 h-4" />
            打开向导
          </button>
        </div>
        {customScenarioConfig && (
          <div className="mt-3 pt-3 border-t border-indigo-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-500" />
                <span className="text-sm text-indigo-700">
                  已配置: <strong>{generateTaskLabel(customScenarioConfig)}</strong>
                </span>
              </div>
              <button
                onClick={() => setCustomScenarioConfig(null)}
                className="text-xs text-indigo-500 hover:text-indigo-700"
              >
                清除
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 或者选择现有场景 */}
      <div className="flex items-center gap-3 text-sm text-gray-500">
        <div className="flex-1 h-px bg-gray-200" />
        <span>或选择现有场景配置</span>
        <div className="flex-1 h-px bg-gray-200" />
      </div>

      {/* 快速启动提示 */}
      {selectedScenario && (
        <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <Rocket className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="font-semibold text-green-800">快速启动</p>
                <p className="text-xs text-green-600">使用推荐配置一键创建训练任务</p>
              </div>
            </div>
            <button
              onClick={handleQuickStart}
              className="px-4 py-2 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white rounded-xl flex items-center gap-2 text-sm font-medium shadow-sm transition-all"
            >
              <Play className="w-4 h-4" />
              快速启动
            </button>
          </div>
        </div>
      )}

      {/* 最近使用的场景 */}
      {recentScenarioFiles.length > 0 && !searchTerm && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Clock className="w-4 h-4" />
            <span className="font-medium">最近使用</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentScenarioFiles.map(file => (
              <button
                key={file.path}
                onClick={() => setSelectedScenario(file)}
                className={`
                  px-3 py-2 rounded-xl text-sm flex items-center gap-2 transition-all
                  ${selectedScenario?.path === file.path
                    ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md'
                    : 'bg-white border border-gray-200 text-gray-700 hover:border-blue-300 hover:bg-blue-50'
                  }
                `}
              >
                <Star className={`w-3.5 h-3.5 ${selectedScenario?.path === file.path ? 'text-yellow-300' : 'text-gray-400'}`} />
                {file.name.replace('.yaml', '')}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 搜索和筛选 */}
      <div className="flex gap-3">
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="搜索场景名称或路径..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2.5 pl-10 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-300 bg-gray-50/50"
          />
          <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        </div>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 bg-white"
        >
          <option value="">全部类型</option>
          <option value="1">单机控制</option>
          <option value="1v1">1v1对抗</option>
          <option value="2v2">2v2对抗</option>
          <option value="3v2">3v2对抗</option>
          <option value="3v3">3v3对抗</option>
          <option value="3v5">3v5对抗</option>
        </select>
        {selectedScenario && (
          <button
            onClick={() => setShowPreview(!showPreview)}
            className={`px-4 py-2.5 rounded-xl flex items-center gap-2 transition-all ${
              showPreview 
                ? 'bg-blue-100 text-blue-700 border border-blue-200' 
                : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
            }`}
          >
            <Map className="w-4 h-4" />
            预览
          </button>
        )}
      </div>

      {/* 可视化预览面板 */}
      {showPreview && selectedScenario && previewAircrafts.length > 0 && (
        <div className="p-4 bg-gradient-to-br from-slate-50 to-blue-50/30 rounded-xl border border-slate-200 animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2 mb-3">
            <Map className="w-5 h-5 text-blue-600" />
            <h4 className="font-medium text-gray-900">场景态势预览</h4>
          </div>
          <div className="flex justify-center">
            <ScenarioVisualPreview
              aircrafts={previewAircrafts}
              battleFieldCenter={previewCenter}
              size="medium"
              showGrid
              showLabels
              showAttackRange={selectedScenario.path.toLowerCase().includes('shoot')}
            />
          </div>
        </div>
      )}
      
      {/* 场景列表 */}
      <div className={`${showPreview ? 'h-[200px]' : 'h-[320px]'} overflow-y-auto border border-gray-200 rounded-xl bg-gray-50/50 transition-all`}>
        {isLoadingScenarios ? (
          <div className="flex flex-col items-center justify-center h-full">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-3" />
            <p className="text-gray-500">加载场景列表...</p>
          </div>
        ) : groupedScenarios.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <FolderOpen className="w-16 h-16 mb-3 text-gray-300" />
            <p className="font-medium">没有找到场景文件</p>
            <p className="text-sm mt-1">尝试调整搜索条件</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {groupedScenarios.map(({ path: category, files }) => (
              <div key={category || '__root__'}>
                <button
                  type="button"
                  onClick={() => toggleScenarioGroup(category)}
                  className="w-full px-4 py-3 bg-gradient-to-r from-gray-100 to-gray-50 font-semibold text-gray-700 sticky top-0 z-10 border-b border-gray-200 flex items-center justify-between hover:from-gray-200 hover:to-gray-100 transition-colors"
                >
                  <span>
                    {category === '1' ? '🎯 单机控制' :
                     category === '1v1' ? '⚔️ 1v1 对抗' :
                     category === '2v2' ? '👥 2v2 对抗' :
                     category === '3v2' ? '🎲 3v2 不对称' :
                     category === '3v3' ? '🔥 3v3 对抗' :
                     category ? `📦 ${category}` : '📁 根目录'}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="text-xs font-normal text-gray-500 bg-white px-2 py-0.5 rounded-full">
                      {files.length} 个场景
                    </span>
                    {collapsedScenarioGroups.has(category) ? (
                      <ChevronDown className="w-4 h-4 text-gray-500" />
                    ) : (
                      <ChevronUp className="w-4 h-4 text-gray-500" />
                    )}
                  </span>
                </button>
                {!collapsedScenarioGroups.has(category) && files.map(file => {
                  const tags = getScenarioTags(file.path)
                  const isSelected = selectedScenario?.path === file.path
                  
                  return (
                  <div
                    key={file.path}
                    onClick={() => setSelectedScenario(file)}
                    className={`px-4 py-3.5 cursor-pointer transition-all duration-200 ${
                      isSelected
                        ? 'bg-gradient-to-r from-blue-50 to-blue-100/50 border-l-4 border-blue-500'
                        : 'hover:bg-white border-l-4 border-transparent'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className={`font-semibold ${isSelected ? 'text-blue-700' : 'text-gray-900'}`}>
                            {file.name.replace('.yaml', '')}
                          </p>
                          {tags.map((tag, i) => (
                            <span key={i} className={`text-xs px-2 py-0.5 rounded-full font-medium ${tag.color}`}>
                              {tag.label}
                            </span>
                          ))}
                        </div>
                        <p className="text-xs text-gray-500 font-mono mt-1 truncate">{file.path}</p>
                      </div>
                      {isSelected && (
                        <div className="ml-3 p-1 bg-blue-500 rounded-full">
                          <CheckCircle className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </div>
                  </div>
                )})}
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* 选中的场景信息 */}
      {selectedScenario && (
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <CheckCircle className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <p className="font-semibold text-blue-900">{selectedScenario.name.replace('.yaml', '')}</p>
                <p className="text-xs text-blue-600 font-mono mt-0.5">{selectedScenario.path}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs text-blue-600">推荐算法</p>
              <p className="font-bold text-blue-800">{recommendAlgorithm(selectedScenario.path).toUpperCase()}</p>
            </div>
          </div>
          {scenarioNeedsMultiAgent(selectedScenario.path) && (
            <div className="mt-3 pt-3 border-t border-blue-200 flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-500" />
              <span className="text-sm text-blue-700">这是多智能体场景，建议使用 MAPPO 算法</span>
            </div>
          )}
          <p className="text-xs text-blue-600 mt-1">
            推荐算法: {recommendAlgorithm(selectedScenario.path).toUpperCase()}
            {scenarioNeedsMultiAgent(selectedScenario.path) && ' (多智能体场景)'}
          </p>
        </div>
      )}
    </div>
  )
  }
  
  // 步骤2: 算法配置
  const renderStep2 = () => (
    <div className="space-y-6">
      {/* 任务名称 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          任务名称 <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          value={taskName}
          onChange={(e) => setTaskName(e.target.value)}
          placeholder="输入任务名称"
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      
      {/* 任务描述 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">任务描述</label>
        <textarea
          value={taskDescription}
          onChange={(e) => setTaskDescription(e.target.value)}
          placeholder="可选：描述这个训练任务的目标..."
          rows={2}
          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        />
      </div>
      
      {/* 算法选择 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-3">选择算法</label>
        <div className="grid grid-cols-2 gap-3">
          {ALGORITHM_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setConfig(prev => ({
                ...prev,
                algorithm_name: opt.value,
                use_recurrent_policy: prev.use_recurrent_policy,
              }))}
              className={`p-4 rounded-lg border-2 text-left transition-all ${
                config.algorithm_name === opt.value
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="font-medium text-gray-900">{opt.label}</div>
              <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
            </button>
          ))}
        </div>
      </div>
      
      {/* 对战方式 */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-3">对战方式</label>
        <div className="grid grid-cols-3 gap-3">
          {BATTLE_MODE_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => setBattleMode(opt.value)}
              className={`p-4 rounded-lg border-2 text-left transition-all ${
                battleMode === opt.value
                  ? 'border-green-500 bg-green-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="font-medium text-gray-900">{opt.label}</div>
              <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
            </button>
          ))}
        </div>
      </div>
      
      {/* 自对弈配置 */}
      {battleMode === 'selfplay' && (
        <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
          <h4 className="font-medium text-purple-800 mb-3">自对弈配置</h4>
          <div className="space-y-3">
            <div>
              <label className="block text-sm text-purple-700 mb-2">自对弈算法</label>
              <div className="flex gap-2">
                {SELFPLAY_ALGORITHM_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setConfig(prev => ({ ...prev, selfplay_algorithm: opt.value }))}
                    className={`flex-1 p-3 rounded-lg border text-sm ${
                      config.selfplay_algorithm === opt.value
                        ? 'border-purple-500 bg-purple-100 text-purple-800'
                        : 'border-purple-200 text-purple-700 hover:bg-purple-50'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-xs mt-1 opacity-75">{opt.description}</div>
                  </button>
                ))}
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-purple-600 mb-1">初始ELO</label>
                <input
                  type="number"
                  value={config.init_elo || 1000}
                  onChange={(e) => setConfig(prev => ({ ...prev, init_elo: parseInt(e.target.value) }))}
                  className="w-full px-2 py-1 border border-purple-300 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-purple-600 mb-1">对手数量</label>
                <input
                  type="number"
                  min="1"
                  value={config.n_choose_opponents || 1}
                  onChange={(e) => setConfig(prev => ({ ...prev, n_choose_opponents: parseInt(e.target.value) }))}
                  className="w-full px-2 py-1 border border-purple-300 rounded text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-purple-600 mb-1">策略池大小</label>
                <input
                  type="number"
                  min="0"
                  value={config.max_pool_size || 0}
                  onChange={(e) => setConfig(prev => ({ ...prev, max_pool_size: parseInt(e.target.value) }))}
                  placeholder="0=无限"
                  className="w-full px-2 py-1 border border-purple-300 rounded text-sm"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
  
  // 步骤3: 超参数
  const renderStep3 = () => (
    <div className="space-y-4">
      {/* 基本参数 */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <button
          onClick={() => toggleSection('basic')}
          className="w-full p-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100"
        >
          <span className="font-medium">基本参数</span>
          {expandedSections.has('basic') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
        {expandedSections.has('basic') && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm text-gray-600 mb-1">总训练步数</label>
                <input
                  type="number"
                  value={config.num_env_steps}
                  onChange={(e) => setConfig(prev => ({ ...prev, num_env_steps: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-400 mt-1">{(config.num_env_steps / 1_000_000).toFixed(1)}M</p>
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">随机种子</label>
                <input
                  type="number"
                  value={config.seed || 1}
                  onChange={(e) => setConfig(prev => ({ ...prev, seed: parseInt(e.target.value) }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">实验名称</label>
                <input
                  type="text"
                  value={config.experiment_name || ''}
                  onChange={(e) => setConfig(prev => ({ ...prev, experiment_name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </div>
      
      {/* PPO参数 */}
      {(config.algorithm_name === 'ppo' || config.algorithm_name === 'mappo') && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <button
            onClick={() => toggleSection('ppo')}
            className="w-full p-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100"
          >
            <span className="font-medium">PPO 参数</span>
            {expandedSections.has('ppo') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>
          {expandedSections.has('ppo') && (
            <div className="p-4">
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">学习率</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={config.lr || 5e-4}
                    onChange={(e) => setConfig(prev => ({ ...prev, lr: parseFloat(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">折扣因子 (γ)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.gamma || 0.99}
                    onChange={(e) => setConfig(prev => ({ ...prev, gamma: parseFloat(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">缓冲区大小</label>
                  <input
                    type="number"
                    value={config.buffer_size || 200}
                    onChange={(e) => setConfig(prev => ({ ...prev, buffer_size: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">PPO Epoch</label>
                  <input
                    type="number"
                    value={config.ppo_epoch || 10}
                    onChange={(e) => setConfig(prev => ({ ...prev, ppo_epoch: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">裁剪参数</label>
                  <input
                    type="number"
                    step="0.01"
                    value={config.clip_param || 0.2}
                    onChange={(e) => setConfig(prev => ({ ...prev, clip_param: parseFloat(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">熵系数</label>
                  <input
                    type="number"
                    step="0.001"
                    value={config.entropy_coef || 0.01}
                    onChange={(e) => setConfig(prev => ({ ...prev, entropy_coef: parseFloat(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
              
              <div className="mt-4 flex flex-wrap gap-4">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={config.use_gae ?? true}
                    onChange={(e) => setConfig(prev => ({ ...prev, use_gae: e.target.checked }))}
                    className="rounded"
                  />
                  <span className="text-sm text-gray-700">使用 GAE</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}
      
      {/* 网络配置 */}
      <div className="border border-gray-200 rounded-lg overflow-hidden">
        <button
          onClick={() => toggleSection('network')}
          className="w-full p-4 flex items-center justify-between bg-gray-50 hover:bg-gray-100"
        >
          <span className="font-medium">网络配置</span>
          {expandedSections.has('network') ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
        {expandedSections.has('network') && (
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-600 mb-1">隐藏层大小</label>
                <input
                  type="text"
                  value={config.hidden_size || '128 128'}
                  onChange={(e) => setConfig(prev => ({ ...prev, hidden_size: e.target.value }))}
                  placeholder="如: 128 128"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm text-gray-600 mb-1">循环层大小</label>
                <input
                  type="number"
                  value={config.recurrent_hidden_size || 128}
                  onChange={(e) => setConfig(prev => ({ ...prev, recurrent_hidden_size: parseInt(e.target.value) }))}
                  disabled={config.use_recurrent_policy === false}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
            
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_recurrent_policy ?? true}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_recurrent_policy: e.target.checked }))}
                  className="rounded"
                />
                <span className="text-sm text-gray-700">
                  使用循环策略 (RNN)
                </span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={config.use_attention || false}
                  onChange={(e) => setConfig(prev => ({ ...prev, use_attention: e.target.checked }))}
                  className="rounded"
                />
                <span className="text-sm text-gray-700">使用注意力 (Transformer)</span>
              </label>
            </div>
          </div>
        )}
      </div>
      
    </div>
  )
  
  // 步骤4: 计算资源
  const renderStep4 = () => (
    <div className="space-y-6">
      {/* GPU配置 */}
      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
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
      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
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
      <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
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
        
        <div className="mt-4 space-y-2">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.use_eval || false}
              onChange={(e) => setConfig(prev => ({ ...prev, use_eval: e.target.checked }))}
              className="rounded"
            />
            <span className="text-sm text-gray-700">启用评估</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.use_swanlab || false}
              onChange={(e) => setConfig(prev => ({ ...prev, use_swanlab: e.target.checked }))}
              className="rounded"
            />
            <span className="text-sm text-gray-700">启用 SwanLab 日志</span>
          </label>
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
    
    // 统计启用的高级功能
    const enabledAdvancedFeatures = []
    if (config.enable_sensor_system) enabledAdvancedFeatures.push('传感器系统')
    if (config.enable_situation_awareness) enabledAdvancedFeatures.push('态势感知')
    if (config.enable_command_decision) enabledAdvancedFeatures.push('编队指挥')
    if (config.enable_tactics_module) enabledAdvancedFeatures.push('战术库')
    if (config.use_formation_rewards) enabledAdvancedFeatures.push('编队奖励')
    if (config.use_tactical_obs || config.use_formation_obs || config.use_comm_obs) enabledAdvancedFeatures.push('观察扩展')
    
    return (
      <div className="space-y-6">
        {/* 快速启动提示 */}
        {quickStartMode && (
          <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200 animate-in fade-in duration-300">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <Rocket className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <p className="font-semibold text-green-800">快速启动模式</p>
                <p className="text-xs text-green-600">已使用推荐配置，您可以直接创建任务或返回调整参数</p>
              </div>
            </div>
          </div>
        )}

        {/* 配置摘要 */}
        <div className="bg-gradient-to-br from-gray-50 to-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-600" />
            配置摘要
          </h3>
          
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">任务名称</p>
              <p className="font-semibold text-gray-900 mt-1">{taskName || '未命名'}</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">任务类型</p>
              <p className="font-mono text-gray-900 mt-1 text-xs">{taskType}</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">算法</p>
              <p className="font-semibold text-gray-900 mt-1">{config.algorithm_name.toUpperCase()}</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">对战方式</p>
              <p className="font-medium text-gray-900 mt-1">
                {battleMode === 'selfplay' ? '自对弈' : battleMode === 'baseline' ? '对战基线' : '共享策略'}
              </p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">总训练步数</p>
              <p className="font-semibold text-gray-900 mt-1">{(config.num_env_steps / 1_000_000).toFixed(1)}M</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-gray-500 text-xs">并行环境</p>
              <p className="font-semibold text-gray-900 mt-1">{config.n_rollout_threads} 个</p>
            </div>
          </div>
          
          {/* 场景路径 */}
          <div className="mt-4 p-3 bg-blue-50 rounded-lg">
            <p className="text-blue-600 text-xs font-medium">场景配置</p>
            <p className="font-mono text-blue-800 text-sm mt-1">{config.scenario_name}</p>
          </div>
          
          {/* 高级功能 */}
          {enabledAdvancedFeatures.length > 0 && (
            <div className="mt-4 p-3 bg-purple-50 rounded-lg">
              <p className="text-purple-600 text-xs font-medium mb-2">已启用的高级功能</p>
              <div className="flex flex-wrap gap-2">
                {enabledAdvancedFeatures.map((feature, i) => (
                  <span key={i} className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium">
                    {feature}
                  </span>
                ))}
              </div>
            </div>
          )}
          
          {taskDescription && (
            <div className="mt-4 pt-4 border-t border-gray-200">
              <p className="text-gray-500 text-xs font-medium">描述</p>
              <p className="text-gray-700 mt-1">{taskDescription}</p>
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
        
        {/* 提示信息 */}
        <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-200">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-blue-700">
              <p className="font-medium mb-1">创建后</p>
              <ul className="list-disc list-inside space-y-1 text-blue-600">
                <li>任务将以"等待中"状态创建</li>
                <li>您可以在任务列表中启动训练</li>
                <li>训练日志和模型将保存到服务器</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    )
  }
  
  // ==================== 渲染 ====================
  if (!isOpen) return null
  
  const currentStepInfo = STEPS[currentStep - 1]
  
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Play className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-gray-900">创建训练任务</h2>
              <p className="text-sm text-gray-500">步骤 {currentStep}/{STEPS.length}: {currentStepInfo.name}</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>
        
        {/* 步骤指示器 */}
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center justify-between">
            {STEPS.filter((step) => enableAdvancedFeatures || step.id !== 5).map((step, index, arr) => {
              const isActive = currentStep === step.id
              const isCompleted = currentStep > step.id
              const Icon = step.icon
              
              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <div
                      className={`flex items-center justify-center w-8 h-8 rounded-full border-2 transition-all ${
                        isActive
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : isCompleted
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'bg-white border-gray-300 text-gray-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className={`text-xs mt-1 ${isActive ? 'text-blue-600 font-medium' : 'text-gray-400'}`}>
                      {step.name}
                    </p>
                  </div>
                  {index < arr.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-1 ${isCompleted ? 'bg-green-500' : 'bg-gray-200'}`} />
                  )}
                </div>
              )
            })}
          </div>
        </div>
        
        {/* 内容区域 */}
        <div className="flex-1 overflow-y-auto p-6">
          {currentStep === 1 && renderStep1()}
          {currentStep === 2 && renderStep2()}
          {currentStep === 3 && renderStep3()}
          {currentStep === 4 && renderStep4()}
          {currentStep === 5 && renderStep5()}
          {currentStep === 6 && renderStep6()}
        </div>
        
        {/* 底部按钮 */}
        <div className="flex items-center justify-between p-4 border-t border-gray-200 bg-gray-50">
          <button
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            上一步
          </button>
          
          <span className="text-sm text-gray-500">
            {currentStep} / {enableAdvancedFeatures ? STEPS.length : STEPS.length - 1}
          </span>
          
          {(currentStep < STEPS.length && (enableAdvancedFeatures || currentStep < 5)) ? (
            <button
              onClick={handleNext}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2 transition-colors"
            >
              下一步
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending || shouldBlockCreate}
              className="px-5 py-2 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white rounded-lg flex items-center gap-2 disabled:opacity-50 transition-all shadow-lg hover:shadow-xl"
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
            </button>
          )}
        </div>
      </div>

      {/* 场景配置向导 */}
      <ScenarioWizard
        isOpen={showScenarioWizard}
        onClose={() => setShowScenarioWizard(false)}
        onComplete={(scenarioConfig) => {
          setCustomScenarioConfig(scenarioConfig)
          setShowScenarioWizard(false)
          // 自动生成任务名
          if (!taskName) {
            setTaskName(`${generateTaskLabel(scenarioConfig)}_${new Date().toISOString().split('T')[0]}`)
          }
        }}
      />
    </div>
  )
}
