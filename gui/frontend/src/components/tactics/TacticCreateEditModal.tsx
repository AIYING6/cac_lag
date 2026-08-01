/**
 * 战术创建/编辑弹窗组件
 * 支持创建新战术和编辑已有自定义战术
 */
import { useState, useEffect, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  X,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Plus,
  ShieldCheck,
  GitBranch,
  Settings,
  Tag,
  FileText,
  Pencil,
  ListTree,
  Ban,
  Eye,
} from 'lucide-react'
import toast from 'react-hot-toast'
import tacticsService, {
  type Tactic,
  type TacticType,
  type TacticCreate,
  type TacticUpdate,
  type TacticPrecondition,
  type BehaviorTreeNode,
  TACTIC_TYPE_CONFIG,
} from '@/services/tacticsService'
import { BehaviorTreeEditor } from './BehaviorTreeEditor'
import { BehaviorTreeView } from './BehaviorTreeView'

// ============================================================
//                        类型定义
// ============================================================

interface TacticCreateEditModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (data: TacticCreate | TacticUpdate, tacticId?: string) => void
  isSaving?: boolean
  /** 编辑模式时传入已有战术 */
  editTactic?: Tactic | null
}

type BtMode = 'predefined' | 'custom' | 'none'

interface FormState {
  tactic_id: string
  name: string
  tactic_type: TacticType
  description: string
  behavior_tree_id: string
  behavior_tree: BehaviorTreeNode | null
  bt_mode: BtMode
  applicable_scenarios: string[]
  preconditions: TacticPrecondition
}

interface ValidationIssue {
  severity: string
  field?: string
  message: string
}

// ============================================================
//                        常量
// ============================================================

const DEFAULT_PRECONDITIONS: TacticPrecondition = {
  min_altitude: 1000,
  max_altitude: 15000,
  min_speed: 150,
  max_threat_level: 4,
  min_fuel_percent: 0.2,
  max_fuel_percent: 1.0,
  min_missiles: 0,
  requires_radar_lock: false,
  requires_wingman: false,
  max_enemies: 10,
  min_energy_advantage: -1.0,
}

const SCENARIO_OPTIONS = ['1v1', '2v2', 'nvn', '1v1_no_weapon', '1v1_missile', '2v2_missile']

const TACTIC_TYPES = Object.entries(TACTIC_TYPE_CONFIG) as [TacticType, typeof TACTIC_TYPE_CONFIG[TacticType]][]

// ============================================================
//                      辅助组件
// ============================================================

/** 数值输入行 */
function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  helpText,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  helpText?: string
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-sm font-medium text-gray-700">{label}</label>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={value}
            onChange={(e) => onChange(Number(e.target.value))}
            min={min}
            max={max}
            step={step}
            className="w-24 px-2 py-1 text-sm text-right border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400"
          />
          {unit && <span className="text-xs text-gray-400 w-8">{unit}</span>}
        </div>
      </div>
      {helpText && <p className="text-xs text-gray-400">{helpText}</p>}
    </div>
  )
}

/** 开关输入 */
function ToggleField({
  label,
  value,
  onChange,
  helpText,
}: {
  label: string
  value: boolean
  onChange: (v: boolean) => void
  helpText?: string
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <label className="text-sm font-medium text-gray-700">{label}</label>
        {helpText && <p className="text-xs text-gray-400">{helpText}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!value)}
        className={`
          relative inline-flex h-6 w-11 items-center rounded-full transition-colors
          ${value ? 'bg-purple-600' : 'bg-gray-200'}
        `}
      >
        <span
          className={`
            inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform
            ${value ? 'translate-x-6' : 'translate-x-1'}
          `}
        />
      </button>
    </div>
  )
}

// ============================================================
//                        主组件
// ============================================================

export function TacticCreateEditModal({
  isOpen,
  onClose,
  onSave,
  isSaving = false,
  editTactic = null,
}: TacticCreateEditModalProps) {
  const isEditMode = editTactic !== null

  // 表单状态
  const [form, setForm] = useState<FormState>({
    tactic_id: '',
    name: '',
    tactic_type: 'OFFENSIVE',
    description: '',
    behavior_tree_id: '',
    behavior_tree: null,
    bt_mode: 'none',
    applicable_scenarios: [],
    preconditions: { ...DEFAULT_PRECONDITIONS },
  })

  // UI 状态
  const [showPreconditions, setShowPreconditions] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [validationResult, setValidationResult] = useState<{
    valid: boolean
    issues: ValidationIssue[]
  } | null>(null)
  const [isValidating, setIsValidating] = useState(false)

  // 获取行为树列表
  const { data: behaviorTrees = [] } = useQuery({
    queryKey: ['behavior-trees'],
    queryFn: () => tacticsService.getBehaviorTreeList(),
    enabled: isOpen,
  })

  // 初始化表单（编辑模式）
  useEffect(() => {
    if (isOpen) {
      if (editTactic) {
        // 推断行为树模式
        let btMode: BtMode = 'none'
        if (editTactic.behavior_tree && typeof editTactic.behavior_tree === 'object' && editTactic.behavior_tree.type) {
          btMode = 'custom'
        } else if (editTactic.behavior_tree_id) {
          btMode = 'predefined'
        }
        setForm({
          tactic_id: editTactic.tactic_id,
          name: editTactic.name,
          tactic_type: editTactic.tactic_type,
          description: editTactic.description,
          behavior_tree_id: editTactic.behavior_tree_id || '',
          behavior_tree: editTactic.behavior_tree || null,
          bt_mode: btMode,
          applicable_scenarios: [...editTactic.applicable_scenarios],
          preconditions: { ...editTactic.preconditions },
        })
      } else {
        setForm({
          tactic_id: '',
          name: '',
          tactic_type: 'OFFENSIVE',
          description: '',
          behavior_tree_id: '',
          behavior_tree: null,
          bt_mode: 'none',
          applicable_scenarios: [],
          preconditions: { ...DEFAULT_PRECONDITIONS },
        })
      }
      setValidationResult(null)
      setShowPreconditions(false)
      setShowPreview(false)
    }
  }, [isOpen, editTactic])

  // 更新表单字段
  const updateField = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm(prev => ({ ...prev, [key]: value }))
    setValidationResult(null)
  }, [])

  // 更新前置条件字段
  const updatePrecondition = useCallback(<K extends keyof TacticPrecondition>(key: K, value: TacticPrecondition[K]) => {
    setForm(prev => ({
      ...prev,
      preconditions: { ...prev.preconditions, [key]: value },
    }))
    setValidationResult(null)
  }, [])

  // 切换场景标签
  const toggleScenario = useCallback((scenario: string) => {
    setForm(prev => ({
      ...prev,
      applicable_scenarios: prev.applicable_scenarios.includes(scenario)
        ? prev.applicable_scenarios.filter(s => s !== scenario)
        : [...prev.applicable_scenarios, scenario],
    }))
  }, [])

  // 验证
  const handleValidate = async () => {
    if (!form.tactic_id.trim() || !form.name.trim()) {
      setValidationResult({
        valid: false,
        issues: [
          ...(!form.tactic_id.trim() ? [{ severity: 'error', field: 'tactic_id', message: '战术 ID 不能为空' }] : []),
          ...(!form.name.trim() ? [{ severity: 'error', field: 'name', message: '战术名称不能为空' }] : []),
        ],
      })
      return
    }

    setIsValidating(true)
    try {
      const result = await tacticsService.validateTactic({
        tactic_id: form.tactic_id,
        name: form.name,
        tactic_type: form.tactic_type,
        description: form.description,
        behavior_tree_id: form.behavior_tree_id || undefined,
        preconditions: form.preconditions,
      })
      setValidationResult(result)
      if (result.valid) {
        toast.success('验证通过')
      }
    } catch {
      toast.error('验证服务不可用，将跳过验证')
      setValidationResult({ valid: true, issues: [] })
    } finally {
      setIsValidating(false)
    }
  }

  // 保存
  const handleSave = () => {
    if (!form.tactic_id.trim() || !form.name.trim()) {
      toast.error('请填写战术 ID 和名称')
      return
    }

    // 根据模式确定 behavior_tree_id 和 behavior_tree
    const btId = form.bt_mode === 'predefined' ? (form.behavior_tree_id || null) : null
    const btTree = form.bt_mode === 'custom' ? (form.behavior_tree || undefined) : undefined

    if (isEditMode) {
      const updateData: TacticUpdate = {
        name: form.name,
        description: form.description,
        behavior_tree_id: btId,
        behavior_tree: btTree,
        preconditions: form.preconditions,
        applicable_scenarios: form.applicable_scenarios,
      }
      onSave(updateData, editTactic!.tactic_id)
    } else {
      const createData: TacticCreate = {
        tactic_id: form.tactic_id,
        name: form.name,
        tactic_type: form.tactic_type,
        description: form.description,
        behavior_tree_id: btId,
        behavior_tree: btTree,
        preconditions: form.preconditions,
        applicable_scenarios: form.applicable_scenarios,
      }
      onSave(createData)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* 背景遮罩 */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      {/* 弹窗 */}
      <div className="relative w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        {/* 顶部渐变条 */}
        <div className="h-1.5 bg-gradient-to-r from-purple-500 via-indigo-500 to-blue-500" />

        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-100 to-indigo-100 flex items-center justify-center">
              {isEditMode ? (
                <Settings className="w-5 h-5 text-purple-600" />
              ) : (
                <Plus className="w-5 h-5 text-purple-600" />
              )}
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                {isEditMode ? '编辑战术' : '创建战术'}
              </h2>
              <p className="text-xs text-gray-500">
                {isEditMode ? `编辑 ${editTactic!.name}` : '定义新的作战战术'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 内容区域 */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">

          {/* ====== 基本信息 ====== */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-4">
              <FileText className="w-4 h-4 text-blue-500" />
              基本信息
            </h3>

            <div className="space-y-4">
              {/* 战术 ID */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  战术 ID <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={form.tactic_id}
                  onChange={(e) => updateField('tactic_id', e.target.value.replace(/[^a-zA-Z0-9_-]/g, ''))}
                  disabled={isEditMode}
                  placeholder="如 my_custom_attack"
                  className={`w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 transition-all ${
                    isEditMode ? 'bg-gray-50 text-gray-500 cursor-not-allowed' : ''
                  }`}
                />
                <p className="text-xs text-gray-400 mt-1">仅允许字母、数字、下划线和连字符</p>
              </div>

              {/* 战术名称 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  名称 <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="如 我的自定义攻击战术"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 transition-all"
                />
              </div>

              {/* 战术类型 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">战术类型</label>
                <div className="grid grid-cols-5 gap-2">
                  {TACTIC_TYPES.map(([type, config]) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => updateField('tactic_type', type)}
                      disabled={isEditMode}
                      className={`
                        flex flex-col items-center gap-1 px-2 py-2.5 rounded-xl text-xs font-medium transition-all border-2
                        ${form.tactic_type === type
                          ? `${config.bgColor} ${config.borderColor} ${config.color} shadow-sm`
                          : 'bg-white border-gray-100 text-gray-500 hover:border-gray-200 hover:bg-gray-50'
                        }
                        ${isEditMode ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}
                      `}
                    >
                      <span className="text-base">{config.icon}</span>
                      <span className="truncate w-full text-center">{config.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 描述 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
                <textarea
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  rows={3}
                  placeholder="描述战术的适用场景和执行流程..."
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 transition-all resize-none"
                />
              </div>
            </div>
          </section>

          {/* ====== 行为树 ====== */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-3">
              <GitBranch className="w-4 h-4 text-green-500" />
              行为树
            </h3>

            {/* 三模式切换 */}
            <div className="flex gap-2 mb-3">
              {([
                { mode: 'predefined' as BtMode, label: '选择预定义', icon: ListTree },
                { mode: 'custom' as BtMode, label: '自定义编辑', icon: Pencil },
                { mode: 'none' as BtMode, label: '不使用', icon: Ban },
              ]).map(({ mode, label, icon: Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateField('bt_mode', mode)}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all border ${
                    form.bt_mode === mode
                      ? 'bg-green-50 border-green-300 text-green-700 shadow-sm'
                      : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {/* 预定义模式 */}
            {form.bt_mode === 'predefined' && (
              <div>
                <select
                  value={form.behavior_tree_id}
                  onChange={(e) => updateField('behavior_tree_id', e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-400 bg-white"
                >
                  <option value="">选择行为树...</option>
                  {behaviorTrees.map((bt) => (
                    <option key={bt.tree_id} value={bt.tree_id}>
                      {bt.tree_id} {bt.category ? `[${bt.category}]` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">
                  选择一个预定义行为树来控制战术执行逻辑
                </p>
              </div>
            )}

            {/* 自定义编辑模式 */}
            {form.bt_mode === 'custom' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-500">从零构建自定义行为树，支持 58 种节点类型</p>
                  {form.behavior_tree && (
                    <button
                      type="button"
                      onClick={() => setShowPreview(!showPreview)}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                        showPreview ? 'bg-green-50 text-green-600' : 'text-gray-500 hover:bg-gray-50'
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      {showPreview ? '隐藏预览' : '树形预览'}
                    </button>
                  )}
                </div>

                {/* 预览面板 */}
                {showPreview && form.behavior_tree && (
                  <div className="border border-green-200 rounded-xl p-3 bg-green-50/30 max-h-60 overflow-y-auto">
                    <BehaviorTreeView tree={form.behavior_tree} className="text-xs" />
                  </div>
                )}

                {/* 编辑器 */}
                <div className="border border-gray-200 rounded-xl p-3 bg-gray-50/30 max-h-[400px] overflow-y-auto">
                  <BehaviorTreeEditor
                    value={form.behavior_tree}
                    onChange={(tree) => setForm(prev => ({ ...prev, behavior_tree: tree }))}
                  />
                </div>
              </div>
            )}

            {/* 不使用模式 */}
            {form.bt_mode === 'none' && (
              <div className="px-4 py-3 bg-gray-50 rounded-xl border border-gray-100">
                <p className="text-xs text-gray-400">
                  不关联行为树。战术将只有前置条件和元数据，在仿真中不会产生执行指令。
                </p>
              </div>
            )}
          </section>

          {/* ====== 适用场景 ====== */}
          <section>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-800 mb-3">
              <Tag className="w-4 h-4 text-orange-500" />
              适用场景
            </h3>
            <div className="flex flex-wrap gap-2">
              {SCENARIO_OPTIONS.map((scenario) => {
                const isSelected = form.applicable_scenarios.includes(scenario)
                return (
                  <button
                    key={scenario}
                    type="button"
                    onClick={() => toggleScenario(scenario)}
                    className={`
                      px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all border
                      ${isSelected
                        ? 'bg-purple-50 border-purple-300 text-purple-700'
                        : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300 hover:bg-gray-50'
                      }
                    `}
                  >
                    {scenario}
                  </button>
                )
              })}
            </div>
          </section>

          {/* ====== 前置条件（折叠） ====== */}
          <section>
            <button
              type="button"
              onClick={() => setShowPreconditions(!showPreconditions)}
              className="flex items-center justify-between w-full text-sm font-semibold text-gray-800 group"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-purple-500" />
                前置条件
                <span className="text-xs font-normal text-gray-400">（可选）</span>
              </span>
              {showPreconditions ? (
                <ChevronUp className="w-4 h-4 text-gray-400 group-hover:text-gray-600" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600" />
              )}
            </button>

            {showPreconditions && (
              <div className="mt-4 p-4 bg-gray-50/50 rounded-xl border border-gray-100 space-y-4">
                <div className="grid grid-cols-2 gap-x-6 gap-y-4">
                  <NumberField
                    label="最低高度"
                    value={form.preconditions.min_altitude}
                    onChange={(v) => updatePrecondition('min_altitude', v)}
                    min={0} max={25000} step={100}
                    unit="m"
                  />
                  <NumberField
                    label="最高高度"
                    value={form.preconditions.max_altitude}
                    onChange={(v) => updatePrecondition('max_altitude', v)}
                    min={0} max={25000} step={100}
                    unit="m"
                  />
                  <NumberField
                    label="最低速度"
                    value={form.preconditions.min_speed}
                    onChange={(v) => updatePrecondition('min_speed', v)}
                    min={0} max={1000} step={10}
                    unit="m/s"
                  />
                  <NumberField
                    label="最大威胁等级"
                    value={form.preconditions.max_threat_level}
                    onChange={(v) => updatePrecondition('max_threat_level', v)}
                    min={0} max={5} step={1}
                  />
                  <NumberField
                    label="最低燃油"
                    value={Math.round(form.preconditions.min_fuel_percent * 100)}
                    onChange={(v) => updatePrecondition('min_fuel_percent', v / 100)}
                    min={0} max={100} step={5}
                    unit="%"
                  />
                  <NumberField
                    label="最少导弹"
                    value={form.preconditions.min_missiles}
                    onChange={(v) => updatePrecondition('min_missiles', v)}
                    min={0} max={20} step={1}
                  />
                  <NumberField
                    label="最大敌机数"
                    value={form.preconditions.max_enemies}
                    onChange={(v) => updatePrecondition('max_enemies', v)}
                    min={0} max={99} step={1}
                  />
                  <NumberField
                    label="最小能量优势"
                    value={form.preconditions.min_energy_advantage}
                    onChange={(v) => updatePrecondition('min_energy_advantage', v)}
                    min={-5} max={5} step={0.1}
                  />
                </div>
                <div className="space-y-3 pt-2 border-t border-gray-200">
                  <ToggleField
                    label="需要雷达锁定"
                    value={form.preconditions.requires_radar_lock}
                    onChange={(v) => updatePrecondition('requires_radar_lock', v)}
                    helpText="执行前是否需要雷达已锁定目标"
                  />
                  <ToggleField
                    label="需要僚机"
                    value={form.preconditions.requires_wingman}
                    onChange={(v) => updatePrecondition('requires_wingman', v)}
                    helpText="是否需要存活的僚机配合"
                  />
                </div>
              </div>
            )}
          </section>

          {/* ====== 验证结果 ====== */}
          {validationResult && (
            <div className={`p-4 rounded-xl border ${
              validationResult.valid
                ? 'bg-green-50 border-green-200'
                : 'bg-red-50 border-red-200'
            }`}>
              <div className="flex items-center gap-2 mb-2">
                {validationResult.valid ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600" />
                )}
                <span className={`text-sm font-semibold ${
                  validationResult.valid ? 'text-green-700' : 'text-red-700'
                }`}>
                  {validationResult.valid ? '配置验证通过' : '发现以下问题'}
                </span>
              </div>
              {validationResult.issues.length > 0 && (
                <ul className="space-y-1 mt-2">
                  {validationResult.issues.map((issue, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm">
                      <span className={`mt-0.5 w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                        issue.severity === 'error' ? 'bg-red-500' : 'bg-yellow-500'
                      }`} />
                      <span className={issue.severity === 'error' ? 'text-red-700' : 'text-yellow-700'}>
                        {issue.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* 底部操作栏 */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-gray-50/50">
          <button
            type="button"
            onClick={handleValidate}
            disabled={isValidating}
            className="flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all disabled:opacity-50"
          >
            {isValidating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-blue-500" />
            )}
            验证配置
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || !form.tactic_id.trim() || !form.name.trim()}
              className="flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl hover:from-purple-700 hover:to-indigo-700 transition-all shadow-lg shadow-purple-200 hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {isEditMode ? '保存修改' : '创建战术'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default TacticCreateEditModal
