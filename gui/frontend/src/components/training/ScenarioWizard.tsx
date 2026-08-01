/**
 * 场景配置向导组件
 * 基于维度组合的场景配置系统
 * 
 * 功能涵盖：
 * - 核心场景配置（类型、武器、控制、对战）
 * - 飞机高级配置（类型、编队、数据链）
 * - 高级功能（传感器、态势感知、战术库、路径规划）
 * - 完整奖励函数配置
 */
import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  X,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Play,
  Settings,
  Zap,
  Target,
  Users,
  Shield,
  Clock,
  CheckCircle,
  AlertTriangle,
  Info,
  Eye,
  Plane,
  Rocket,
  Radio,
  RotateCcw,
  Radar,
  Network,
  Compass,
  Route,
  Cpu,
  Crown,
  Bot,
  Link,
  Sparkles,
} from 'lucide-react'
import {
  type ScenarioWizardConfig,
  type InitialPosture,
  type AircraftType,
  type FormationRole,
  type DatalinkType,
  SCENE_TYPE_OPTIONS,
  WEAPON_TYPE_OPTIONS,
  CONTROL_STRUCTURE_OPTIONS,
  BATTLE_MODE_OPTIONS,
  BASELINE_AGENT_OPTIONS,
  SELFPLAY_ALGORITHM_OPTIONS,
  INITIAL_POSTURE_OPTIONS,
  MISSILE_MODEL_OPTIONS,
  AIRCRAFT_TYPE_OPTIONS,
  FORMATION_ROLE_OPTIONS,
  DATALINK_TYPE_OPTIONS,
  AIRCRAFT_MODEL_OPTIONS,
  TACTICS_MODE_OPTIONS,
  PATH_PLANNING_MODE_OPTIONS,
  DEFAULT_SCENARIO_CONFIG,
  DEFAULT_WEAPON_CONFIG,
  DEFAULT_ADVANCED_FEATURES_CONFIG,
  FULL_FEATURE_PRESET,
  applyConstraints,
  generateAircraftPositions,
  generateTaskLabel,
  inferTaskType,
  hasRadarGuidedMissiles,
  validateConfig,
} from '@/types/scenarioWizard'
import { ScenarioVisualPreview, type AircraftPosition } from '@/components/scenarios'

// ============================================================
//                        类型定义
// ============================================================

interface ScenarioWizardProps {
  isOpen: boolean
  onClose: () => void
  onComplete: (config: ScenarioWizardConfig) => void
}

// ============================================================
//                        步骤定义
// ============================================================

const STEPS = [
  { id: 1, name: '场景类型', icon: Target, description: '选择场景规模' },
  { id: 2, name: '武器/结构', icon: Rocket, description: '武器与控制方式' },
  { id: 3, name: '对战模式', icon: Users, description: '训练对战方式' },
  { id: 4, name: '飞机配置', icon: Plane, description: '配置飞机参数' },
  { id: 5, name: '高级功能', icon: Cpu, description: '传感器/通信/战术' },
  { id: 6, name: '奖励/终止', icon: Zap, description: '奖励与终止条件' },
  { id: 7, name: '确认创建', icon: CheckCircle, description: '检查并创建' },
]

// ============================================================
//                        主组件
// ============================================================

export default function ScenarioWizard({ isOpen, onClose, onComplete }: ScenarioWizardProps) {
  // ==================== 状态 ====================
  const [currentStep, setCurrentStep] = useState(1)
  const [config, setConfig] = useState<ScenarioWizardConfig>({ ...DEFAULT_SCENARIO_CONFIG })
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['basic']))
  const [showPreview, setShowPreview] = useState(false)
  const [selectedAircraftId, setSelectedAircraftId] = useState<string | null>(null)

  // ==================== 约束规则应用 ====================
  useEffect(() => {
    setConfig(prev => applyConstraints(prev))
  }, [config.sceneType, config.weaponType, config.controlStructure, config.battleMode])

  // ==================== 生成飞机配置 ====================
  useEffect(() => {
    if (config.aircrafts.length === 0 || 
        config.aircrafts.length !== config.redCount + config.blueCount) {
      const newAircrafts = generateAircraftPositions(config)
      setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
    }
  }, [config])

  // ==================== 预览数据 ====================
  const previewAircrafts = useMemo((): AircraftPosition[] => {
    return config.aircrafts.map(a => ({
      id: a.id,
      coalition: a.coalition,
      longitude: a.init_state.longitude,
      latitude: a.init_state.latitude,
      altitude: a.init_state.altitude_ft * 0.3048,
      heading: a.init_state.heading_deg,
    }))
  }, [config.aircrafts])

  // ==================== 验证 ====================
  const validationErrors = useMemo(() => validateConfig(config), [config])
  const radarGuidedMissileNeedsSensor = useMemo(
    () => hasRadarGuidedMissiles(config) && !config.advancedFeatures.sensor.enable_sensor_system,
    [config]
  )
  const taskLabel = useMemo(() => generateTaskLabel(config), [config])

  // ==================== 辅助函数 ====================
  const updateConfig = useCallback(<K extends keyof ScenarioWizardConfig>(
    key: K,
    value: ScenarioWizardConfig[K]
  ) => {
    setConfig(prev => ({ ...prev, [key]: value }))
  }, [])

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

  const handleClose = () => {
    setCurrentStep(1)
    setConfig({ ...DEFAULT_SCENARIO_CONFIG })
    setShowPreview(false)
    onClose()
  }

  const handleNext = () => {
    if (currentStep < STEPS.length) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleComplete = () => {
    if (validationErrors.length === 0) {
      onComplete(config)
      handleClose()
    }
  }

  const handleAircraftMove = (id: string, longitude: number, latitude: number) => {
    setConfig(prev => ({
      ...prev,
      aircrafts: prev.aircrafts.map(a =>
        a.id === id
          ? { ...a, init_state: { ...a.init_state, longitude, latitude } }
          : a
      ),
    }))
  }

  const regeneratePositions = () => {
    const newAircrafts = generateAircraftPositions(config)
    setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
  }

  // ==================== 渲染步骤1: 场景类型 ====================
  const renderStep1 = () => (
    <div className="space-y-6">
      {/* 场景类型选择 */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-3">
          选择场景类型
        </label>
        <div className="grid grid-cols-3 gap-4">
          {SCENE_TYPE_OPTIONS.map(opt => (
            <button
              key={opt.value}
              onClick={() => updateConfig('sceneType', opt.value)}
              className={`p-5 rounded-xl border-2 text-left transition-all hover:shadow-md ${
                config.sceneType === opt.value
                  ? 'border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-md'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
              }`}
            >
              <div className="text-2xl mb-2">{opt.icon}</div>
              <div className="font-semibold text-gray-900">{opt.label}</div>
              <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
            </button>
          ))}
        </div>
      </div>

      {/* 多机数量配置 */}
      {config.sceneType === 'NvM' && (
        <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
          <h4 className="font-medium text-purple-800 mb-4 flex items-center gap-2">
            <Users className="w-4 h-4" />
            配置对战双方数量
          </h4>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <label className="block text-sm text-red-600 font-medium mb-2">
                红方数量
              </label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => updateConfig('redCount', Math.max(1, config.redCount - 1))}
                  className="w-10 h-10 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 flex items-center justify-center font-bold"
                >
                  -
                </button>
                <span className="w-12 text-center text-2xl font-bold text-red-600">
                  {config.redCount}
                </span>
                <button
                  onClick={() => updateConfig('redCount', Math.min(5, config.redCount + 1))}
                  className="w-10 h-10 rounded-lg bg-red-100 text-red-600 hover:bg-red-200 flex items-center justify-center font-bold"
                >
                  +
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm text-blue-600 font-medium mb-2">
                蓝方数量
              </label>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => updateConfig('blueCount', Math.max(1, config.blueCount - 1))}
                  className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-200 flex items-center justify-center font-bold"
                >
                  -
                </button>
                <span className="w-12 text-center text-2xl font-bold text-blue-600">
                  {config.blueCount}
                </span>
                <button
                  onClick={() => updateConfig('blueCount', Math.min(5, config.blueCount + 1))}
                  className="w-10 h-10 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-200 flex items-center justify-center font-bold"
                >
                  +
                </button>
              </div>
            </div>
          </div>
          <p className="text-xs text-purple-600 mt-3">
            提示：飞机总数建议不超过 6 架，以保证训练效率
          </p>
        </div>
      )}

      {/* 推断的任务类型预览 */}
      <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-100 rounded-lg">
              <Target className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-green-600">当前配置将生成</p>
              <p className="font-bold text-green-800 text-lg">{taskLabel}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-green-600">任务类型ID</p>
            <p className="font-mono text-sm text-green-700">{inferTaskType(config)}</p>
          </div>
        </div>
      </div>
    </div>
  )

  // ==================== 渲染步骤2: 武器与结构 ====================
  const renderStep2 = () => {
    const isSingle = config.sceneType === 'single'
    return (
    <div className="space-y-6">
      {/* 武器类型选择 */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-3">
          武器配置
        </label>
        <div className="grid grid-cols-2 gap-4">
          {WEAPON_TYPE_OPTIONS.map(opt => {
            const disabled = isSingle && opt.value !== 'none'
            return (
              <button
                key={opt.value}
                onClick={() => updateConfig('weaponType', opt.value)}
                disabled={disabled}
                className={`p-5 rounded-xl border-2 text-left transition-all ${
                  config.weaponType === opt.value
                    ? 'border-orange-500 bg-gradient-to-br from-orange-50 to-amber-50 shadow-md'
                    : 'border-gray-200 bg-white'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:shadow-md hover:border-gray-300'}`}
              >
                <div className="text-2xl mb-2">{opt.icon}</div>
                <div className="font-semibold text-gray-900">{opt.label}</div>
                <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 有武器时的详细配置 */}
      {config.weaponType === 'armed' && (
        <div className="p-4 bg-gradient-to-r from-orange-50 to-amber-50 rounded-xl border border-orange-200">
          <h4 className="font-medium text-orange-800 mb-3 flex items-center gap-2">
            <Rocket className="w-4 h-4" />
            武器默认配置（可在飞机配置中单独调整）
          </h4>
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div className="p-3 bg-white/60 rounded-lg">
              <p className="text-orange-600 text-xs">导弹数量</p>
              <p className="font-bold text-orange-800">{DEFAULT_WEAPON_CONFIG.missile_count} 枚</p>
            </div>
            <div className="p-3 bg-white/60 rounded-lg">
              <p className="text-orange-600 text-xs">机炮弹药</p>
              <p className="font-bold text-orange-800">{DEFAULT_WEAPON_CONFIG.gun_rounds} 发</p>
            </div>
            <div className="p-3 bg-white/60 rounded-lg">
              <p className="text-orange-600 text-xs">干扰弹</p>
              <p className="font-bold text-orange-800">
                {DEFAULT_WEAPON_CONFIG.chaff_count + DEFAULT_WEAPON_CONFIG.flare_count} 枚
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 控制结构选择 */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-3">
          控制结构
        </label>
        <div className="grid grid-cols-2 gap-4">
          {CONTROL_STRUCTURE_OPTIONS.map(opt => {
            const disabled = isSingle && opt.value === 'hierarchical'
            return (
              <button
                key={opt.value}
                onClick={() => updateConfig('controlStructure', opt.value)}
                disabled={disabled}
                className={`p-5 rounded-xl border-2 text-left transition-all ${
                  config.controlStructure === opt.value
                    ? 'border-purple-500 bg-gradient-to-br from-purple-50 to-violet-50 shadow-md'
                    : 'border-gray-200 bg-white'
                } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:shadow-md hover:border-gray-300'}`}
              >
                <div className="text-2xl mb-2">{opt.icon}</div>
                <div className="font-semibold text-gray-900">{opt.label}</div>
                <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
              </button>
            )
          })}
        </div>
      </div>

      {isSingle && (
        <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs text-slate-600 flex items-start gap-2">
          <Info className="w-4 h-4 text-slate-500 mt-0.5 flex-shrink-0" />
          单机场景固定为无武器 + 直接控制，其他选项将自动禁用
        </div>
      )}

      {/* 分层控制说明 */}
      {config.controlStructure === 'hierarchical' && (
        <div className="p-4 bg-gradient-to-r from-purple-50 to-violet-50 rounded-xl border border-purple-200">
          <div className="flex items-start gap-3">
            <Info className="w-5 h-5 text-purple-600 mt-0.5 flex-shrink-0" />
            <div className="text-sm text-purple-700">
              <p className="font-medium mb-1">分层控制说明</p>
              <ul className="list-disc list-inside space-y-1 text-purple-600">
                <li>高层策略输出：目标高度、目标航向、目标速度</li>
                <li>底层控制器自动转换为舵面控制量</li>
                <li>降低动作空间维度，更容易学习</li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  )
  }

  // ==================== 渲染步骤3: 对战模式 ====================
  const renderStep3 = () => {
    // 过滤适用的对战模式
    const availableModes = BATTLE_MODE_OPTIONS.filter(opt => 
      config.sceneType === 'single' ? opt.forSingle : !opt.forSingle
    )

    return (
      <div className="space-y-6">
        {/* 对战模式选择 */}
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-3">
            选择对战模式
          </label>
          <div className="grid grid-cols-2 gap-4">
            {availableModes.map(opt => {
              const disabled = config.sceneType === '1v1' && opt.value === 'shared'
              return (
                <button
                  key={opt.value}
                  onClick={() => updateConfig('battleMode', opt.value)}
                  disabled={disabled}
                  className={`p-5 rounded-xl border-2 text-left transition-all ${
                    config.battleMode === opt.value
                      ? 'border-green-500 bg-gradient-to-br from-green-50 to-emerald-50 shadow-md'
                      : 'border-gray-200 bg-white'
                  } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:shadow-md hover:border-gray-300'}`}
                >
                  <div className="text-2xl mb-2">{opt.icon}</div>
                  <div className="font-semibold text-gray-900">{opt.label}</div>
                  <div className="text-xs text-gray-500 mt-1">{opt.description}</div>
                  {disabled && (
                    <div className="mt-2 text-[10px] text-amber-600">仅多机可用</div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* 自对弈配置 */}
        {config.battleMode === 'selfplay' && (
          <div className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-200">
            <h4 className="font-medium text-green-800 mb-4 flex items-center gap-2">
              <Radio className="w-4 h-4" />
              自对弈配置
            </h4>
            
            {/* 算法选择 */}
            <div className="mb-4">
              <label className="block text-sm text-green-700 mb-2">自对弈算法</label>
              <div className="grid grid-cols-3 gap-2">
                {SELFPLAY_ALGORITHM_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => setConfig(prev => ({
                      ...prev,
                      selfplayConfig: {
                        ...prev.selfplayConfig!,
                        algorithm: opt.value,
                      },
                    }))}
                    className={`p-3 rounded-lg border text-sm transition-all ${
                      config.selfplayConfig?.algorithm === opt.value
                        ? 'border-green-500 bg-green-100 text-green-800'
                        : 'border-green-200 text-green-700 hover:bg-green-50'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="text-xs mt-1 opacity-75">{opt.description}</div>
                  </button>
                ))}
              </div>
            </div>
            
            {/* 参数配置 */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-green-600 mb-1">初始ELO</label>
                <input
                  type="number"
                  value={config.selfplayConfig?.init_elo || 1000}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    selfplayConfig: {
                      ...prev.selfplayConfig!,
                      init_elo: parseInt(e.target.value),
                    },
                  }))}
                  className="w-full px-3 py-2 border border-green-300 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs text-green-600 mb-1">对手数量</label>
                <input
                  type="number"
                  min="1"
                  value={config.selfplayConfig?.n_choose_opponents || 1}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    selfplayConfig: {
                      ...prev.selfplayConfig!,
                      n_choose_opponents: parseInt(e.target.value),
                    },
                  }))}
                  className="w-full px-3 py-2 border border-green-300 rounded-lg text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs text-green-600 mb-1">策略池大小</label>
                <input
                  type="number"
                  min="0"
                  value={config.selfplayConfig?.max_pool_size || 0}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    selfplayConfig: {
                      ...prev.selfplayConfig!,
                      max_pool_size: parseInt(e.target.value),
                    },
                  }))}
                  placeholder="0=无限"
                  className="w-full px-3 py-2 border border-green-300 rounded-lg text-sm bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* 基线智能体配置 */}
        {config.battleMode === 'baseline' && (
          <div className="p-4 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl border border-blue-200">
            <h4 className="font-medium text-blue-800 mb-4 flex items-center gap-2">
              <Shield className="w-4 h-4" />
              基线智能体配置
            </h4>
            
            <div className="grid grid-cols-2 gap-3">
              {BASELINE_AGENT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => updateConfig('baselineType', opt.value)}
                  className={`p-3 rounded-lg border text-left transition-all ${
                    config.baselineType === opt.value
                      ? 'border-blue-500 bg-blue-100'
                      : 'border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  <div className="font-medium text-blue-800">{opt.label}</div>
                  <div className="text-xs text-blue-600 mt-1">{opt.description}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 单机模式说明 */}
        {config.sceneType === 'single' && (
          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
            <div className="flex items-center gap-3 text-gray-600">
              <Info className="w-5 h-5" />
              <span className="text-sm">单机控制任务无需对战模式配置</span>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ==================== 渲染步骤4: 飞机配置 ====================
  const renderStep4 = () => (
    <div className="space-y-4">
      {/* 初始态势选择 */}
      <div className="flex items-center justify-between">
        <div>
          <label className="block text-sm font-semibold text-gray-700">初始态势</label>
          <p className="text-xs text-gray-500">选择双方初始位置关系</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={config.initialPosture}
            onChange={(e) => updateConfig('initialPosture', e.target.value as InitialPosture)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
          >
            {INITIAL_POSTURE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <button
            onClick={regeneratePositions}
            className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg"
            title="重新生成位置"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowPreview(!showPreview)}
            className={`p-2 rounded-lg transition-all ${
              showPreview ? 'bg-blue-100 text-blue-600' : 'text-gray-500 hover:bg-gray-100'
            }`}
            title="预览态势"
          >
            <Eye className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 态势预览 */}
      {showPreview && (
        <div className="flex justify-center p-4 bg-slate-50 rounded-xl border border-slate-200">
          <ScenarioVisualPreview
            aircrafts={previewAircrafts}
            battleFieldCenter={config.simulation.battle_field_center}
            size="medium"
            showGrid
            showLabels
            showAttackRange={config.weaponType === 'armed'}
            interactive
            onAircraftMove={handleAircraftMove}
            onAircraftSelect={setSelectedAircraftId}
            selectedAircraftId={selectedAircraftId}
          />
        </div>
      )}

      {/* 飞机列表 */}
      <div className="space-y-3 max-h-[400px] overflow-y-auto">
        {config.aircrafts.map((aircraft, index) => (
          <div
            key={aircraft.id}
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
              selectedAircraftId === aircraft.id
                ? 'border-yellow-400 bg-yellow-50 shadow-md'
                : aircraft.coalition === 'Red'
                ? 'border-red-200 bg-gradient-to-r from-red-50 to-orange-50 hover:border-red-300'
                : 'border-blue-200 bg-gradient-to-r from-blue-50 to-cyan-50 hover:border-blue-300'
            }`}
            onClick={() => setSelectedAircraftId(selectedAircraftId === aircraft.id ? null : aircraft.id)}
          >
            {/* 飞机头部信息 */}
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${
                  aircraft.coalition === 'Red' ? 'bg-red-100' : 'bg-blue-100'
                }`}>
                  {aircraft.formation_role === 'leader' ? (
                    <Crown className={`w-5 h-5 ${aircraft.coalition === 'Red' ? 'text-red-600' : 'text-blue-600'}`} />
                  ) : aircraft.formation_role === 'wingman' ? (
                    <Bot className={`w-5 h-5 ${aircraft.coalition === 'Red' ? 'text-red-600' : 'text-blue-600'}`} />
                  ) : (
                    <Plane className={`w-5 h-5 ${aircraft.coalition === 'Red' ? 'text-red-600' : 'text-blue-600'}`} />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-900">{aircraft.id}</p>
                    {aircraft.formation_role && aircraft.formation_role !== 'free' && (
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                        aircraft.formation_role === 'leader' 
                          ? 'bg-yellow-100 text-yellow-700' 
                          : 'bg-purple-100 text-purple-700'
                      }`}>
                        {aircraft.formation_role === 'leader' ? '长机' : '僚机'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    {aircraft.coalition === 'Red' ? '红方' : '蓝方'} · 
                    {AIRCRAFT_MODEL_OPTIONS.find(m => m.value === aircraft.model)?.label || aircraft.model.toUpperCase()}
                    {aircraft.aircraft_type && ` · ${AIRCRAFT_TYPE_OPTIONS.find(t => t.value === aircraft.aircraft_type)?.label}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {/* 数据链标签 */}
                {aircraft.datalink_type && aircraft.datalink_type !== 'none' && (
                  <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs flex items-center gap-1">
                    <Link className="w-3 h-3" />
                    {DATALINK_TYPE_OPTIONS.find(d => d.value === aircraft.datalink_type)?.label}
                  </span>
                )}
                <div className="text-right text-sm">
                  <p className="text-gray-600">
                    {Math.round(aircraft.init_state.altitude_ft * 0.3048)}m / {aircraft.init_state.heading_deg}°
                  </p>
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${
                  selectedAircraftId === aircraft.id ? 'rotate-180' : ''
                }`} />
              </div>
            </div>

            {/* 展开的详细配置 */}
            {selectedAircraftId === aircraft.id && (
              <div className="mt-3 pt-3 border-t border-gray-200 space-y-3" onClick={e => e.stopPropagation()}>
                {/* 高级配置：飞机类型、编队角色、数据链 */}
                {config.sceneType === 'NvM' && (
                  <div className="grid grid-cols-4 gap-2 text-sm">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">飞机类型</label>
                      <select
                        value={aircraft.aircraft_type || 'fixed_wing'}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            aircraft_type: e.target.value as AircraftType,
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                      >
                        {AIRCRAFT_TYPE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.icon} {opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">编队角色</label>
                      <select
                        value={aircraft.formation_role || 'free'}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            formation_role: e.target.value as FormationRole,
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                      >
                        {FORMATION_ROLE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.icon} {opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">数据链类型</label>
                      <select
                        value={aircraft.datalink_type || 'standard'}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            datalink_type: e.target.value as DatalinkType,
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                      >
                        {DATALINK_TYPE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">自主等级 (0-5)</label>
                      <input
                        type="number"
                        min="0"
                        max="5"
                        value={aircraft.autonomy_level ?? 2}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            autonomy_level: parseInt(e.target.value),
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* 位置配置 */}
                <div className="grid grid-cols-5 gap-2 text-sm">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">机型</label>
                    <select
                      value={aircraft.model}
                      onChange={(e) => {
                        const newAircrafts = [...config.aircrafts]
                        newAircrafts[index] = {
                          ...newAircrafts[index],
                          model: e.target.value,
                        }
                        setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                      }}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                    >
                      {AIRCRAFT_MODEL_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">经度</label>
                    <input
                      type="number"
                      step="0.001"
                      value={aircraft.init_state.longitude.toFixed(4)}
                      onChange={(e) => {
                        const newAircrafts = [...config.aircrafts]
                        newAircrafts[index] = {
                          ...newAircrafts[index],
                          init_state: {
                            ...newAircrafts[index].init_state,
                            longitude: parseFloat(e.target.value),
                          },
                        }
                        setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                      }}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">纬度</label>
                    <input
                      type="number"
                      step="0.001"
                      value={aircraft.init_state.latitude.toFixed(4)}
                      onChange={(e) => {
                        const newAircrafts = [...config.aircrafts]
                        newAircrafts[index] = {
                          ...newAircrafts[index],
                          init_state: {
                            ...newAircrafts[index].init_state,
                            latitude: parseFloat(e.target.value),
                          },
                        }
                        setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                      }}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">高度(ft)</label>
                    <input
                      type="number"
                      step="1000"
                      value={aircraft.init_state.altitude_ft}
                      onChange={(e) => {
                        const newAircrafts = [...config.aircrafts]
                        newAircrafts[index] = {
                          ...newAircrafts[index],
                          init_state: {
                            ...newAircrafts[index].init_state,
                            altitude_ft: parseInt(e.target.value),
                          },
                        }
                        setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                      }}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">航向(°)</label>
                    <input
                      type="number"
                      step="10"
                      value={aircraft.init_state.heading_deg}
                      onChange={(e) => {
                        const newAircrafts = [...config.aircrafts]
                        newAircrafts[index] = {
                          ...newAircrafts[index],
                          init_state: {
                            ...newAircrafts[index].init_state,
                            heading_deg: parseInt(e.target.value),
                          },
                        }
                        setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                      }}
                      className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                    />
                  </div>
                </div>

                {/* 武器配置 */}
                {config.weaponType === 'armed' && aircraft.weapons && (
                  <div className="grid grid-cols-5 gap-2 text-sm">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">导弹数</label>
                      <input
                        type="number"
                        min="0"
                        max="8"
                        value={aircraft.weapons.missile_count}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            weapons: {
                              ...newAircrafts[index].weapons!,
                              missile_count: parseInt(e.target.value),
                            },
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">导弹型号</label>
                      <select
                        value={aircraft.weapons.missile_model}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            weapons: {
                              ...newAircrafts[index].weapons!,
                              missile_model: e.target.value,
                            },
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs bg-white"
                      >
                        {MISSILE_MODEL_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">机炮弹药</label>
                      <input
                        type="number"
                        min="0"
                        value={aircraft.weapons.gun_rounds}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            weapons: {
                              ...newAircrafts[index].weapons!,
                              gun_rounds: parseInt(e.target.value),
                            },
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">箔条</label>
                      <input
                        type="number"
                        min="0"
                        value={aircraft.weapons.chaff_count}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            weapons: {
                              ...newAircrafts[index].weapons!,
                              chaff_count: parseInt(e.target.value),
                            },
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">热焰弹</label>
                      <input
                        type="number"
                        min="0"
                        value={aircraft.weapons.flare_count}
                        onChange={(e) => {
                          const newAircrafts = [...config.aircrafts]
                          newAircrafts[index] = {
                            ...newAircrafts[index],
                            weapons: {
                              ...newAircrafts[index].weapons!,
                              flare_count: parseInt(e.target.value),
                            },
                          }
                          setConfig(prev => ({ ...prev, aircrafts: newAircrafts }))
                        }}
                        className="w-full px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* 仿真参数 */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('simulation')}
          className="w-full p-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100"
        >
          <span className="font-medium text-gray-700 flex items-center gap-2">
            <Settings className="w-4 h-4" />
            仿真参数
          </span>
          {expandedSections.has('simulation') ? (
            <ChevronUp className="w-4 h-4 text-gray-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-400" />
          )}
        </button>
        {expandedSections.has('simulation') && (
          <div className="p-4 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-gray-600 mb-1">仿真频率 (Hz)</label>
                <input
                  type="number"
                  value={config.simulation.sim_freq}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    simulation: { ...prev.simulation, sim_freq: parseInt(e.target.value) },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">交互步长</label>
                <input
                  type="number"
                  value={config.simulation.agent_interaction_steps}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    simulation: { ...prev.simulation, agent_interaction_steps: parseInt(e.target.value) },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">最大步数</label>
                <input
                  type="number"
                  value={config.simulation.max_steps}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    simulation: { ...prev.simulation, max_steps: parseInt(e.target.value) },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">战场中心 (经度, 纬度)</label>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  step="0.1"
                  value={config.simulation.battle_field_center[0]}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    simulation: {
                      ...prev.simulation,
                      battle_field_center: [
                        parseFloat(e.target.value),
                        prev.simulation.battle_field_center[1],
                        prev.simulation.battle_field_center[2],
                      ],
                    },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
                <input
                  type="number"
                  step="0.1"
                  value={config.simulation.battle_field_center[1]}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    simulation: {
                      ...prev.simulation,
                      battle_field_center: [
                        prev.simulation.battle_field_center[0],
                        parseFloat(e.target.value),
                        prev.simulation.battle_field_center[2],
                      ],
                    },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  // ==================== 渲染步骤5: 高级功能配置 ====================
  const renderStep5 = () => (
    <div className="space-y-4">
      {/* 高级功能开关 */}
      <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-purple-100 rounded-lg">
              <Sparkles className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="font-semibold text-purple-800">启用高级功能</p>
              <p className="text-xs text-purple-600">传感器系统、态势感知、战术库、路径规划等</p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableAdvancedFeatures}
              onChange={(e) => setConfig(prev => ({
                ...prev,
                enableAdvancedFeatures: e.target.checked,
                advancedFeatures: e.target.checked 
                  ? { ...FULL_FEATURE_PRESET.advancedFeatures! }
                  : { ...DEFAULT_ADVANCED_FEATURES_CONFIG },
              }))}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-purple-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-600"></div>
          </label>
        </div>
        {!config.enableAdvancedFeatures && (
          <p className="text-xs text-purple-500 mt-2">
            提示：高级功能适用于多机协同场景，启用后可配置传感器、通信、战术等系统
          </p>
        )}
        {radarGuidedMissileNeedsSensor && (
          <div className="mt-3 p-3 bg-amber-50 rounded-lg border border-amber-200 text-sm text-amber-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            已检测到雷达制导导弹（ARH/SARH），请启用高级功能并开启传感器系统（雷达）。
          </div>
        )}
      </div>

      {/* 高级功能配置面板 */}
      {config.enableAdvancedFeatures && (
        <div className="space-y-3">
          {/* 传感器系统 */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              onClick={() => toggleSection('sensor')}
              className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-blue-50 to-cyan-50 hover:from-blue-100 hover:to-cyan-100"
            >
              <span className="font-medium text-blue-700 flex items-center gap-2">
                <Radar className="w-4 h-4" />
                传感器系统
                {config.advancedFeatures.sensor.enable_sensor_system && (
                  <span className="px-2 py-0.5 bg-blue-200 text-blue-700 rounded text-xs">已启用</span>
                )}
              </span>
              {expandedSections.has('sensor') ? (
                <ChevronUp className="w-4 h-4 text-blue-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-blue-400" />
              )}
            </button>
            {expandedSections.has('sensor') && (
              <div className="p-4 space-y-3">
                <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.advancedFeatures.sensor.enable_sensor_system}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      advancedFeatures: {
                        ...prev.advancedFeatures,
                        sensor: { 
                          ...prev.advancedFeatures.sensor, 
                          enable_sensor_system: e.target.checked,
                          use_sensor_obs: e.target.checked,
                        },
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">启用传感器系统</p>
                    <p className="text-xs text-gray-500">飞机只能看到传感器探测到的目标</p>
                  </div>
                </label>
                {radarGuidedMissileNeedsSensor && (
                  <div className="pl-7 pr-2 pb-1">
                    <div className="p-2 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-700 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      当前挂载包含雷达制导导弹，未开启雷达将导致导弹无法正常搜索/制导。
                    </div>
                  </div>
                )}
                {config.advancedFeatures.sensor.enable_sensor_system && (
                  <div className="grid grid-cols-3 gap-3 pl-7">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">雷达探测距离 (m)</label>
                      <input
                        type="number"
                        value={config.advancedFeatures.sensor.radar_detection_range}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            sensor: { ...prev.advancedFeatures.sensor, radar_detection_range: parseInt(e.target.value) },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">方位角视场 (°)</label>
                      <input
                        type="number"
                        value={config.advancedFeatures.sensor.radar_azimuth_fov}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            sensor: { ...prev.advancedFeatures.sensor, radar_azimuth_fov: parseInt(e.target.value) },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">俯仰角视场 (°)</label>
                      <input
                        type="number"
                        value={config.advancedFeatures.sensor.radar_elevation_fov}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            sensor: { ...prev.advancedFeatures.sensor, radar_elevation_fov: parseInt(e.target.value) },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <label className="flex items-center gap-2 col-span-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.advancedFeatures.sensor.sensor_fusion_enabled}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            sensor: { ...prev.advancedFeatures.sensor, sensor_fusion_enabled: e.target.checked },
                          },
                        }))}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <span className="text-sm text-gray-700">启用传感器融合（多传感器信息融合）</span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 态势感知 */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              onClick={() => toggleSection('situationAwareness')}
              className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-amber-50 to-orange-50 hover:from-amber-100 hover:to-orange-100"
            >
              <span className="font-medium text-amber-700 flex items-center gap-2">
                <Eye className="w-4 h-4" />
                态势感知
                {config.advancedFeatures.situationAwareness.enable_situation_awareness && (
                  <span className="px-2 py-0.5 bg-amber-200 text-amber-700 rounded text-xs">已启用</span>
                )}
              </span>
              {expandedSections.has('situationAwareness') ? (
                <ChevronUp className="w-4 h-4 text-amber-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-amber-400" />
              )}
            </button>
            {expandedSections.has('situationAwareness') && (
              <div className="p-4 space-y-3">
                <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.advancedFeatures.situationAwareness.enable_situation_awareness}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      advancedFeatures: {
                        ...prev.advancedFeatures,
                        situationAwareness: { 
                          enable_situation_awareness: e.target.checked,
                          use_situation_obs: e.target.checked,
                        },
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">启用态势感知</p>
                    <p className="text-xs text-gray-500">威胁评估、战场态势分析 (+4维观测)</p>
                  </div>
                </label>
              </div>
            )}
          </div>

          {/* 编队指挥决策 */}
          {config.sceneType === 'NvM' && (
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <button
                onClick={() => toggleSection('commandDecision')}
                className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-violet-50 to-purple-50 hover:from-violet-100 hover:to-purple-100"
              >
                <span className="font-medium text-violet-700 flex items-center gap-2">
                  <Network className="w-4 h-4" />
                  编队指挥决策
                  {config.advancedFeatures.commandDecision.enable_command_decision && (
                    <span className="px-2 py-0.5 bg-violet-200 text-violet-700 rounded text-xs">已启用</span>
                  )}
                </span>
                {expandedSections.has('commandDecision') ? (
                  <ChevronUp className="w-4 h-4 text-violet-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-violet-400" />
                )}
              </button>
              {expandedSections.has('commandDecision') && (
                <div className="p-4 space-y-2">
                  <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={config.advancedFeatures.commandDecision.enable_command_decision}
                      onChange={(e) => setConfig(prev => ({
                        ...prev,
                        advancedFeatures: {
                          ...prev.advancedFeatures,
                          commandDecision: { 
                            ...prev.advancedFeatures.commandDecision,
                            enable_command_decision: e.target.checked,
                          },
                        },
                      }))}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <div>
                      <p className="font-medium text-gray-800">编队指挥决策</p>
                      <p className="text-xs text-gray-500">长机可向僚机发送任务指令</p>
                    </div>
                  </label>
                  <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer pl-7">
                    <input
                      type="checkbox"
                      checked={config.advancedFeatures.commandDecision.enable_auto_command_execution}
                      onChange={(e) => setConfig(prev => ({
                        ...prev,
                        advancedFeatures: {
                          ...prev.advancedFeatures,
                          commandDecision: { 
                            ...prev.advancedFeatures.commandDecision,
                            enable_auto_command_execution: e.target.checked,
                          },
                        },
                      }))}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <span className="text-sm text-gray-700">僚机自动执行长机指令</span>
                  </label>
                  <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer pl-7">
                    <input
                      type="checkbox"
                      checked={config.advancedFeatures.commandDecision.enable_task_formation_policy}
                      onChange={(e) => setConfig(prev => ({
                        ...prev,
                        advancedFeatures: {
                          ...prev.advancedFeatures,
                          commandDecision: { 
                            ...prev.advancedFeatures.commandDecision,
                            enable_task_formation_policy: e.target.checked,
                          },
                        },
                      }))}
                      className="w-4 h-4 rounded border-gray-300"
                    />
                    <span className="text-sm text-gray-700">任务驱动队形策略</span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* 战术库 */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              onClick={() => toggleSection('tactics')}
              className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-rose-50 to-pink-50 hover:from-rose-100 hover:to-pink-100"
            >
              <span className="font-medium text-rose-700 flex items-center gap-2">
                <Compass className="w-4 h-4" />
                战术库
                {config.advancedFeatures.tactics.enable_tactics_module && (
                  <span className="px-2 py-0.5 bg-rose-200 text-rose-700 rounded text-xs">已启用</span>
                )}
              </span>
              {expandedSections.has('tactics') ? (
                <ChevronUp className="w-4 h-4 text-rose-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-rose-400" />
              )}
            </button>
            {expandedSections.has('tactics') && (
              <div className="p-4 space-y-3">
                <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.advancedFeatures.tactics.enable_tactics_module}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      advancedFeatures: {
                        ...prev.advancedFeatures,
                        tactics: { 
                          ...prev.advancedFeatures.tactics,
                          enable_tactics_module: e.target.checked,
                        },
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">启用战术库</p>
                    <p className="text-xs text-gray-500">行为树战术推荐系统</p>
                  </div>
                </label>
                {config.advancedFeatures.tactics.enable_tactics_module && (
                  <div className="grid grid-cols-2 gap-3 pl-7">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">战术模式</label>
                      <select
                        value={config.advancedFeatures.tactics.tactics_mode}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            tactics: { ...prev.advancedFeatures.tactics, tactics_mode: e.target.value as 'recommend' | 'fixed' | 'phase' },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        {TACTICS_MODE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">更新间隔 (秒)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={config.advancedFeatures.tactics.tactics_update_interval}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            tactics: { ...prev.advancedFeatures.tactics, tactics_update_interval: parseFloat(e.target.value) },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                    <label className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.advancedFeatures.tactics.enable_battlefield_assessment}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            tactics: { ...prev.advancedFeatures.tactics, enable_battlefield_assessment: e.target.checked },
                          },
                        }))}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <span className="text-sm text-gray-700">战场评估</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.advancedFeatures.tactics.enable_tactic_discovery}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            tactics: { ...prev.advancedFeatures.tactics, enable_tactic_discovery: e.target.checked },
                          },
                        }))}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <span className="text-sm text-gray-700">战术发现记录</span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 路径规划 */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              onClick={() => toggleSection('pathPlanning')}
              className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-teal-50 to-emerald-50 hover:from-teal-100 hover:to-emerald-100"
            >
              <span className="font-medium text-teal-700 flex items-center gap-2">
                <Route className="w-4 h-4" />
                路径规划
                {config.advancedFeatures.pathPlanning.enable_path_planning && (
                  <span className="px-2 py-0.5 bg-teal-200 text-teal-700 rounded text-xs">已启用</span>
                )}
              </span>
              {expandedSections.has('pathPlanning') ? (
                <ChevronUp className="w-4 h-4 text-teal-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-teal-400" />
              )}
            </button>
            {expandedSections.has('pathPlanning') && (
              <div className="p-4 space-y-3">
                <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.advancedFeatures.pathPlanning.enable_path_planning}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      advancedFeatures: {
                        ...prev.advancedFeatures,
                        pathPlanning: { 
                          ...prev.advancedFeatures.pathPlanning,
                          enable_path_planning: e.target.checked,
                        },
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">启用路径规划</p>
                    <p className="text-xs text-gray-500">A*威胁规避路径规划（增加计算开销）</p>
                  </div>
                </label>
                {config.advancedFeatures.pathPlanning.enable_path_planning && (
                  <div className="grid grid-cols-2 gap-3 pl-7">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">规划模式</label>
                      <select
                        value={config.advancedFeatures.pathPlanning.path_planning_mode}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            pathPlanning: { ...prev.advancedFeatures.pathPlanning, path_planning_mode: e.target.value as any },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                      >
                        {PATH_PLANNING_MODE_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">重规划间隔 (秒)</label>
                      <input
                        type="number"
                        step="1"
                        value={config.advancedFeatures.pathPlanning.path_replan_interval}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            pathPlanning: { ...prev.advancedFeatures.pathPlanning, path_replan_interval: parseFloat(e.target.value) },
                          },
                        }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 通信观测配置 */}
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <button
              onClick={() => toggleSection('communication')}
              className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-blue-50 hover:from-indigo-100 hover:to-blue-100"
            >
              <span className="font-medium text-indigo-700 flex items-center gap-2">
                <Radio className="w-4 h-4" />
                观测空间扩展
              </span>
              {expandedSections.has('communication') ? (
                <ChevronUp className="w-4 h-4 text-indigo-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-indigo-400" />
              )}
            </button>
            {expandedSections.has('communication') && (
              <div className="p-4 space-y-2">
                <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.advancedFeatures.communication.use_tactical_obs}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      advancedFeatures: {
                        ...prev.advancedFeatures,
                        communication: { 
                          ...prev.advancedFeatures.communication,
                          use_tactical_obs: e.target.checked,
                        },
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">战术观测 (+6维)</p>
                    <p className="text-xs text-gray-500">生命值、燃料、武器、干扰弹、导弹警告、战斗就绪</p>
                  </div>
                </label>
                {config.sceneType === 'NvM' && (
                  <>
                    <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.advancedFeatures.communication.use_formation_obs}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            communication: { 
                              ...prev.advancedFeatures.communication,
                              use_formation_obs: e.target.checked,
                            },
                          },
                        }))}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <div>
                        <p className="font-medium text-gray-800">编队观测 (+8维)</p>
                        <p className="text-xs text-gray-500">编队角色、位置偏差、长机距离/方位等</p>
                      </div>
                    </label>
                    <label className="flex items-center gap-3 p-2 hover:bg-gray-50 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={config.advancedFeatures.communication.use_comm_obs}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          advancedFeatures: {
                            ...prev.advancedFeatures,
                            communication: { 
                              ...prev.advancedFeatures.communication,
                              use_comm_obs: e.target.checked,
                            },
                          },
                        }))}
                        className="w-4 h-4 rounded border-gray-300"
                      />
                      <div>
                        <p className="font-medium text-gray-800">通信观测 (+6维)</p>
                        <p className="text-xs text-gray-500">数据链状态、消息队列、共享航迹等</p>
                      </div>
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 单机场景提示 */}
      {config.sceneType === 'single' && (
        <div className="p-4 bg-gray-50 rounded-xl border border-gray-200">
          <div className="flex items-center gap-3 text-gray-600">
            <Info className="w-5 h-5" />
            <span className="text-sm">单机控制任务无需高级功能配置</span>
          </div>
        </div>
      )}
    </div>
  )

  // ==================== 渲染步骤6: 奖励与终止条件 ====================
  const renderStep6 = () => (
    <div className="space-y-4">
      {/* 奖励函数配置 */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('rewards')}
          className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-green-50 to-emerald-50 hover:from-green-100 hover:to-emerald-100"
        >
          <span className="font-medium text-green-700 flex items-center gap-2">
            <Zap className="w-4 h-4" />
            奖励函数配置
          </span>
          {expandedSections.has('rewards') ? (
            <ChevronUp className="w-4 h-4 text-green-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-green-400" />
          )}
        </button>
        {expandedSections.has('rewards') && (
          <div className="p-4 space-y-3">
            {/* 姿态奖励 - 对抗场景 */}
            {config.sceneType !== 'single' && (
              <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={config.rewards.posture_reward}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { ...prev.rewards, posture_reward: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">姿态奖励</p>
                    <p className="text-xs text-gray-500">鼓励获得有利攻击态势</p>
                  </div>
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={config.rewards.posture_scale}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, posture_scale: parseFloat(e.target.value) },
                  }))}
                  disabled={!config.rewards.posture_reward}
                  className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
                />
              </div>
            )}

            {/* 高度奖励 - 始终可用 */}
            <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={config.rewards.altitude_reward}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, altitude_reward: e.target.checked },
                  }))}
                  className="w-4 h-4 rounded border-gray-300"
                />
                <div>
                  <p className="font-medium text-gray-800">高度奖励</p>
                  <p className="text-xs text-gray-500">保持安全高度</p>
                </div>
              </div>
              <input
                type="number"
                step="0.1"
                value={config.rewards.altitude_scale}
                onChange={(e) => setConfig(prev => ({
                  ...prev,
                  rewards: { ...prev.rewards, altitude_scale: parseFloat(e.target.value) },
                }))}
                disabled={!config.rewards.altitude_reward}
                className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
              />
            </div>

            {/* 导弹姿态奖励 - 有武器 */}
            {config.weaponType === 'armed' && (
              <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={config.rewards.missile_posture_reward}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { ...prev.rewards, missile_posture_reward: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">导弹姿态奖励</p>
                    <p className="text-xs text-gray-500">获得有利发射条件</p>
                  </div>
                </div>
                <input
                  type="number"
                  step="1"
                  value={config.rewards.missile_posture_scale}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, missile_posture_scale: parseFloat(e.target.value) },
                  }))}
                  disabled={!config.rewards.missile_posture_reward}
                  className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
                />
              </div>
            )}

            {/* 射击惩罚 - 有武器 */}
            {config.weaponType === 'armed' && (
              <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={config.rewards.shoot_penalty_reward}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { ...prev.rewards, shoot_penalty_reward: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">射击惩罚</p>
                    <p className="text-xs text-gray-500">防止浪费弹药</p>
                  </div>
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={config.rewards.shoot_penalty_scale}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, shoot_penalty_scale: parseFloat(e.target.value) },
                  }))}
                  disabled={!config.rewards.shoot_penalty_reward}
                  className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
                />
              </div>
            )}

            {/* 事件驱动奖励 - 对抗场景 */}
            {config.sceneType !== 'single' && (
              <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={config.rewards.event_driven_reward}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { ...prev.rewards, event_driven_reward: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">事件驱动奖励</p>
                    <p className="text-xs text-gray-500">击毁/被击毁等事件奖惩</p>
                  </div>
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={config.rewards.event_driven_scale}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, event_driven_scale: parseFloat(e.target.value) },
                  }))}
                  disabled={!config.rewards.event_driven_reward}
                  className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
                />
              </div>
            )}

            {/* 编队奖励组 - 多机 */}
            {config.sceneType === 'NvM' && (
              <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.rewards.use_formation_rewards}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { 
                        ...prev.rewards, 
                        use_formation_rewards: e.target.checked,
                        formation_keeping_reward: e.target.checked,
                        leadership_reward: e.target.checked,
                        coordinated_attack_reward: e.target.checked,
                        communication_reward: e.target.checked,
                        datalink_dependency_reward: e.target.checked,
                      },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-purple-800">启用编队奖励组</p>
                    <p className="text-xs text-purple-600">编队保持、长机指挥、协同攻击、通信协作、数据链依赖</p>
                  </div>
                </label>
                
                {config.rewards.use_formation_rewards && (
                  <div className="mt-3 pl-7 space-y-2">
                    {/* 编队保持 */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.rewards.formation_keeping_reward}
                          onChange={(e) => setConfig(prev => ({
                            ...prev,
                            rewards: { ...prev.rewards, formation_keeping_reward: e.target.checked },
                          }))}
                          className="w-3 h-3 rounded border-gray-300"
                        />
                        <span className="text-sm text-gray-700">编队保持</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={config.rewards.formation_keeping_scale}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          rewards: { ...prev.rewards, formation_keeping_scale: parseFloat(e.target.value) },
                        }))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-xs text-right"
                      />
                    </div>
                    {/* 长机指挥 */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.rewards.leadership_reward}
                          onChange={(e) => setConfig(prev => ({
                            ...prev,
                            rewards: { ...prev.rewards, leadership_reward: e.target.checked },
                          }))}
                          className="w-3 h-3 rounded border-gray-300"
                        />
                        <span className="text-sm text-gray-700">长机指挥</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={config.rewards.leadership_scale}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          rewards: { ...prev.rewards, leadership_scale: parseFloat(e.target.value) },
                        }))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-xs text-right"
                      />
                    </div>
                    {/* 协同攻击 */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.rewards.coordinated_attack_reward}
                          onChange={(e) => setConfig(prev => ({
                            ...prev,
                            rewards: { ...prev.rewards, coordinated_attack_reward: e.target.checked },
                          }))}
                          className="w-3 h-3 rounded border-gray-300"
                        />
                        <span className="text-sm text-gray-700">协同攻击</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={config.rewards.coordinated_attack_scale}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          rewards: { ...prev.rewards, coordinated_attack_scale: parseFloat(e.target.value) },
                        }))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-xs text-right"
                      />
                    </div>
                    {/* 通信协作 */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.rewards.communication_reward}
                          onChange={(e) => setConfig(prev => ({
                            ...prev,
                            rewards: { ...prev.rewards, communication_reward: e.target.checked },
                          }))}
                          className="w-3 h-3 rounded border-gray-300"
                        />
                        <span className="text-sm text-gray-700">通信协作</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={config.rewards.communication_scale}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          rewards: { ...prev.rewards, communication_scale: parseFloat(e.target.value) },
                        }))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-xs text-right"
                      />
                    </div>
                    {/* 数据链依赖 */}
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.rewards.datalink_dependency_reward}
                          onChange={(e) => setConfig(prev => ({
                            ...prev,
                            rewards: { ...prev.rewards, datalink_dependency_reward: e.target.checked },
                          }))}
                          className="w-3 h-3 rounded border-gray-300"
                        />
                        <span className="text-sm text-gray-700">数据链依赖</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={config.rewards.datalink_dependency_scale}
                        onChange={(e) => setConfig(prev => ({
                          ...prev,
                          rewards: { ...prev.rewards, datalink_dependency_scale: parseFloat(e.target.value) },
                        }))}
                        className="w-16 px-2 py-1 border border-gray-300 rounded text-xs text-right"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 航向奖励 - 单机 */}
            {config.sceneType === 'single' && (
              <div className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={config.rewards.heading_reward}
                    onChange={(e) => setConfig(prev => ({
                      ...prev,
                      rewards: { ...prev.rewards, heading_reward: e.target.checked },
                    }))}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                  <div>
                    <p className="font-medium text-gray-800">航向奖励</p>
                    <p className="text-xs text-gray-500">跟踪目标航向</p>
                  </div>
                </div>
                <input
                  type="number"
                  step="0.1"
                  value={config.rewards.heading_scale}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    rewards: { ...prev.rewards, heading_scale: parseFloat(e.target.value) },
                  }))}
                  disabled={!config.rewards.heading_reward}
                  className="w-20 px-2 py-1 border border-gray-300 rounded text-sm text-right disabled:opacity-50"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* 终止条件配置 */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <button
          onClick={() => toggleSection('terminations')}
          className="w-full p-3 flex items-center justify-between bg-gradient-to-r from-red-50 to-orange-50 hover:from-red-100 hover:to-orange-100"
        >
          <span className="font-medium text-red-700 flex items-center gap-2">
            <Clock className="w-4 h-4" />
            终止条件配置
          </span>
          {expandedSections.has('terminations') ? (
            <ChevronUp className="w-4 h-4 text-red-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-red-400" />
          )}
        </button>
        {expandedSections.has('terminations') && (
          <div className="p-4 space-y-3">
            {/* 始终启用的终止条件 */}
            <div className="p-3 bg-red-50 rounded-lg border border-red-100">
              <p className="text-xs text-red-600 font-medium mb-2">始终启用</p>
              <div className="flex flex-wrap gap-2">
                <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">超时</span>
                <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">低高度</span>
                <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">极端状态</span>
              </div>
            </div>

            {/* 可选终止条件 */}
            <div className="space-y-2">
              <label className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded">
                <input
                  type="checkbox"
                  checked={config.terminations.overload}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    terminations: { ...prev.terminations, overload: e.target.checked },
                  }))}
                  className="w-4 h-4 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">过载终止（超过G力限制）</span>
              </label>
              <label className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded">
                <input
                  type="checkbox"
                  checked={config.terminations.fuel_exhausted}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    terminations: { ...prev.terminations, fuel_exhausted: e.target.checked },
                  }))}
                  className="w-4 h-4 rounded border-gray-300"
                />
                <span className="text-sm text-gray-700">燃料耗尽</span>
              </label>
            </div>

            {/* 参数配置 */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-gray-600 mb-1">最低高度限制 (m)</label>
                <input
                  type="number"
                  value={config.terminations.altitude_limit}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    terminations: { ...prev.terminations, altitude_limit: parseInt(e.target.value) },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 mb-1">加速度限制 (G)</label>
                <input
                  type="number"
                  step="0.5"
                  value={config.terminations.acceleration_limit}
                  onChange={(e) => setConfig(prev => ({
                    ...prev,
                    terminations: { ...prev.terminations, acceleration_limit: parseFloat(e.target.value) },
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 配置说明 */}
      <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
          <div className="text-sm text-blue-700">
            <p className="font-medium mb-1">配置已根据您的选择自动适配</p>
            <ul className="list-disc list-inside space-y-1 text-blue-600 text-xs">
              {config.weaponType === 'none' && (
                <li>无武器场景：已禁用导弹相关奖励</li>
              )}
              {config.sceneType === 'single' && (
                <li>单机场景：已启用航向奖励，禁用对抗奖励</li>
              )}
              {config.sceneType === 'NvM' && (
                <li>多机场景：可选启用编队奖励</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )

  // ==================== 渲染步骤7: 确认创建 ====================
  const renderStep7 = () => {
    // 统计启用的奖励
    const enabledRewards: string[] = []
    if (config.rewards.posture_reward) enabledRewards.push('姿态奖励')
    if (config.rewards.altitude_reward) enabledRewards.push('高度奖励')
    if (config.rewards.missile_posture_reward) enabledRewards.push('导弹姿态')
    if (config.rewards.shoot_penalty_reward) enabledRewards.push('射击惩罚')
    if (config.rewards.event_driven_reward) enabledRewards.push('事件驱动')
    if (config.rewards.heading_reward) enabledRewards.push('航向奖励')
    if (config.rewards.tactical_reward) enabledRewards.push('战术奖励')
    // 编队奖励组
    if (config.rewards.use_formation_rewards) {
      if (config.rewards.formation_keeping_reward) enabledRewards.push('编队保持')
      if (config.rewards.leadership_reward) enabledRewards.push('长机指挥')
      if (config.rewards.coordinated_attack_reward) enabledRewards.push('协同攻击')
      if (config.rewards.communication_reward) enabledRewards.push('通信协作')
      if (config.rewards.datalink_dependency_reward) enabledRewards.push('数据链依赖')
    }
    
    // 统计启用的高级功能
    const enabledFeatures: string[] = []
    if (config.enableAdvancedFeatures) {
      if (config.advancedFeatures.sensor.enable_sensor_system) enabledFeatures.push('传感器系统')
      if (config.advancedFeatures.situationAwareness.enable_situation_awareness) enabledFeatures.push('态势感知')
      if (config.advancedFeatures.commandDecision.enable_command_decision) enabledFeatures.push('编队指挥')
      if (config.advancedFeatures.tactics.enable_tactics_module) enabledFeatures.push('战术库')
      if (config.advancedFeatures.pathPlanning.enable_path_planning) enabledFeatures.push('路径规划')
    }

    return (
      <div className="space-y-6">
        {/* 验证错误 */}
        {validationErrors.length > 0 && (
          <div className="p-4 bg-red-50 rounded-xl border border-red-200">
            <div className="flex items-center gap-2 text-red-700 mb-2">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-medium">配置存在问题</span>
            </div>
            <ul className="list-disc list-inside text-sm text-red-600">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* 配置摘要 */}
        <div className="bg-gradient-to-br from-gray-50 to-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-green-600" />
            配置摘要
          </h3>

          {/* 任务类型标签 */}
          <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl mb-4">
            <p className="text-sm text-blue-600">生成的任务类型</p>
            <p className="text-xl font-bold text-blue-800">{taskLabel}</p>
            <p className="text-xs text-blue-500 font-mono mt-1">{config.inferredTaskType}</p>
          </div>

          {/* 核心配置 */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500">场景类型</p>
              <p className="font-semibold text-gray-900">
                {config.sceneType === 'single' ? '单机' : 
                 config.sceneType === '1v1' ? '1v1' : 
                 `${config.redCount}v${config.blueCount}`}
              </p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500">武器配置</p>
              <p className="font-semibold text-gray-900">
                {config.weaponType === 'none' ? '无武器' : '全武器'}
              </p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500">控制结构</p>
              <p className="font-semibold text-gray-900">
                {config.controlStructure === 'direct' ? '直接控制' : '分层控制'}
              </p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100">
              <p className="text-xs text-gray-500">对战模式</p>
              <p className="font-semibold text-gray-900">
                {config.battleMode === 'selfplay' ? '自对弈' :
                 config.battleMode === 'baseline' ? '对战基线' :
                 config.battleMode === 'shared' ? '共享网络' : '无'}
              </p>
            </div>
          </div>

          {/* 飞机配置 */}
          <div className="p-3 bg-white rounded-lg border border-gray-100 mb-4">
            <p className="text-xs text-gray-500 mb-2">飞机配置</p>
            <div className="flex flex-wrap gap-2">
              {config.aircrafts.map(a => (
                <span
                  key={a.id}
                  className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                    a.coalition === 'Red'
                      ? 'bg-red-100 text-red-700'
                      : 'bg-blue-100 text-blue-700'
                  }`}
                >
                  {a.formation_role === 'leader' && '👑'}
                  {a.formation_role === 'wingman' && '🤖'}
                  {a.id} ({a.model.toUpperCase()})
                  {a.weapons && ` · ${a.weapons.missile_count}弹`}
                  {a.datalink_type && a.datalink_type !== 'none' && a.datalink_type !== 'standard' && (
                    <span className="ml-1 text-green-600">📡</span>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* 高级功能 */}
          {config.enableAdvancedFeatures && enabledFeatures.length > 0 && (
            <div className="p-3 bg-white rounded-lg border border-gray-100 mb-4">
              <p className="text-xs text-gray-500 mb-2">启用的高级功能</p>
              <div className="flex flex-wrap gap-2">
                {enabledFeatures.map((f, i) => (
                  <span key={i} className="px-2 py-1 bg-purple-100 text-purple-700 rounded text-xs font-medium">
                    {f}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 奖励函数 */}
          <div className="p-3 bg-white rounded-lg border border-gray-100 mb-4">
            <p className="text-xs text-gray-500 mb-2">启用的奖励函数</p>
            <div className="flex flex-wrap gap-2">
              {enabledRewards.map((r, i) => (
                <span key={i} className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs font-medium">
                  {r}
                </span>
              ))}
              {enabledRewards.length === 0 && (
                <span className="text-gray-400 text-sm">无</span>
              )}
            </div>
          </div>

          {/* 仿真参数 */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 bg-white rounded-lg border border-gray-100 text-center">
              <p className="text-xs text-gray-500">最大步数</p>
              <p className="font-bold text-gray-800">{config.simulation.max_steps}</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100 text-center">
              <p className="text-xs text-gray-500">仿真频率</p>
              <p className="font-bold text-gray-800">{config.simulation.sim_freq} Hz</p>
            </div>
            <div className="p-3 bg-white rounded-lg border border-gray-100 text-center">
              <p className="text-xs text-gray-500">回合时长</p>
              <p className="font-bold text-gray-800">
                {Math.round(config.simulation.max_steps * config.simulation.agent_interaction_steps / config.simulation.sim_freq)}s
              </p>
            </div>
          </div>
        </div>

        {/* 态势预览 */}
        {previewAircrafts.length > 0 && (
          <div className="flex justify-center">
            <ScenarioVisualPreview
              aircrafts={previewAircrafts}
              battleFieldCenter={config.simulation.battle_field_center}
              size="medium"
              showGrid
              showLabels
              showAttackRange={config.weaponType === 'armed'}
            />
          </div>
        )}
      </div>
    )
  }

  // ==================== 渲染主体 ====================
  if (!isOpen) return null

  const currentStepInfo = STEPS[currentStep - 1]

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between p-5 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl">
              <Settings className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">场景配置向导</h2>
              <p className="text-sm text-gray-500">
                步骤 {currentStep}/{STEPS.length}: {currentStepInfo.name}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* 步骤指示器 */}
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center justify-between">
            {STEPS.map((step, index) => {
              const isActive = currentStep === step.id
              const isCompleted = currentStep > step.id
              const Icon = step.icon

              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1">
                    <button
                      onClick={() => isCompleted && setCurrentStep(step.id)}
                      disabled={!isCompleted}
                      className={`flex items-center justify-center w-10 h-10 rounded-full border-2 transition-all ${
                        isActive
                          ? 'bg-blue-600 border-blue-600 text-white shadow-lg scale-110'
                          : isCompleted
                          ? 'bg-green-500 border-green-500 text-white cursor-pointer hover:scale-105'
                          : 'bg-white border-gray-300 text-gray-400'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : (
                        <Icon className="w-5 h-5" />
                      )}
                    </button>
                    <p className={`text-xs mt-2 font-medium ${
                      isActive ? 'text-blue-600' : isCompleted ? 'text-green-600' : 'text-gray-400'
                    }`}>
                      {step.name}
                    </p>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div className={`flex-1 h-1 mx-2 rounded ${
                      isCompleted ? 'bg-green-500' : 'bg-gray-200'
                    }`} />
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
          {currentStep === 7 && renderStep7()}
        </div>

        {/* 底部按钮 */}
        <div className="flex items-center justify-between p-5 border-t border-gray-200 bg-gray-50">
          <button
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
          >
            <ChevronLeft className="w-4 h-4" />
            上一步
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">
              {currentStep} / {STEPS.length}
            </span>
          </div>

          {currentStep < STEPS.length ? (
            <button
              onClick={handleNext}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl flex items-center gap-2 transition-colors font-medium shadow-lg hover:shadow-xl"
            >
              下一步
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleComplete}
              disabled={validationErrors.length > 0}
              className="px-6 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white rounded-xl flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium shadow-lg hover:shadow-xl"
            >
              <Play className="w-4 h-4" />
              完成配置
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
