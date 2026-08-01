import { useState } from 'react'
import { X, Plane, Rocket, Radar, Eye, AlertTriangle, Activity, Target, Zap, Server, Shield, Database, Info } from 'lucide-react'
import type {
  AircraftModel,
  MissileModel,
  RadarModel,
  SensorModel,
  CountermeasureModel,
} from '@/services/equipmentService'
import { motion, AnimatePresence } from 'framer-motion'

interface EquipmentDetailModalProps {
  item: AircraftModel | MissileModel | RadarModel | SensorModel | CountermeasureModel | null
  onClose: () => void
  type?: 'aircraft' | 'missiles' | 'radars' | 'sensors' | 'countermeasures'
}

export default function EquipmentDetailModal({
  item,
  onClose,
  type,
}: EquipmentDetailModalProps) {
  const [activeTab, setActiveTab] = useState('overview')

  if (!item) return null

  const baseItem = item as any
  const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
  const toKm = (meters: unknown, digits = 0) => isFiniteNumber(meters) ? (meters / 1000).toFixed(digits) : '-'
  const toMm = (meters: unknown) => isFiniteNumber(meters) ? (meters * 1000).toFixed(0) : '-'
  const toMach = (speed: unknown, digits = 1) => isFiniteNumber(speed) ? (speed / 340).toFixed(digits) : '-'

  // 飞机类型显示名称映射
  const aircraftTypeNames: Record<string, string> = {
    'fixed_wing': '固定翼',
    'rotary_wing': '旋翼',
    'manned': '固定翼',
    'unmanned': '固定翼',
  }

  const aircraftCategoryNames: Record<string, string> = {
    basic: '基础',
    health: '生存',
    weapons: '武器',
    countermeasures: '对抗措施',
    rcs: '雷达特征',
    ir: '红外特征',
    flight: '飞行性能',
    fuel: '燃油',
    sensors: '航电传感器',
  }
  const aircraftCategoryOrder = ['basic', 'flight', 'health', 'weapons', 'countermeasures', 'rcs', 'ir', 'performance', 'fuel', 'sensors']
  const aircraftFieldMetadata =
    type === 'aircraft' && baseItem.field_metadata && typeof baseItem.field_metadata === 'object'
      ? (baseItem.field_metadata as Record<string, any>)
      : {}
  const aircraftParameterEntries = Object.entries(aircraftFieldMetadata).sort(([fieldA, metaA], [fieldB, metaB]) => {
    const indexA = aircraftCategoryOrder.indexOf(String(metaA?.category ?? ''))
    const indexB = aircraftCategoryOrder.indexOf(String(metaB?.category ?? ''))
    const orderA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA
    const orderB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB
    if (orderA !== orderB) return orderA - orderB
    return fieldA.localeCompare(fieldB)
  })
  const aircraftParameterGroups = Object.entries(
    aircraftParameterEntries.reduce((acc, [fieldName, meta]) => {
      const categoryKey = String(meta?.category ?? 'general')
      if (!acc[categoryKey]) acc[categoryKey] = []
      acc[categoryKey].push([fieldName, meta] as [string, any])
      return acc
    }, {} as Record<string, Array<[string, any]>>)
  ).sort(([catA], [catB]) => {
    const idxA = aircraftCategoryOrder.indexOf(catA)
    const idxB = aircraftCategoryOrder.indexOf(catB)
    const orderA = idxA === -1 ? Number.MAX_SAFE_INTEGER : idxA
    const orderB = idxB === -1 ? Number.MAX_SAFE_INTEGER : idxB
    if (orderA !== orderB) return orderA - orderB
    return catA.localeCompare(catB)
  })
  const formatParamValue = (value: unknown, unit?: string) => {
    if (value === undefined || value === null || value === '') return '-'
    if (Array.isArray(value)) return value.length > 0 ? value.join(', ') : '-'
    if (typeof value === 'boolean') return value ? '是' : '否'
    if (typeof value === 'number' && Number.isFinite(value)) {
      return unit ? `${value} ${unit}` : String(value)
    }
    return String(value)
  }
  const formatRange = (meta: any) => {
    const min = meta?.min_value
    const max = meta?.max_value
    const unit = meta?.unit ? ` ${meta.unit}` : ''
    if (min === undefined && max === undefined) return '-'
    if (min !== undefined && max !== undefined) return `${min} ~ ${max}${unit}`
    if (min !== undefined) return `>= ${min}${unit}`
    return `<= ${max}${unit}`
  }
  const formatChoices = (meta: any) => {
    if (!Array.isArray(meta?.choices) || meta.choices.length === 0) return '-'
    return meta.choices.map((v: unknown) => String(v)).join(', ')
  }

  // 获取类型配置 - 深色科技风格配色
  const getTypeConfig = () => {
    switch (type) {
      case 'aircraft':
        return { icon: Plane, color: 'cyan', bgColor: 'bg-cyan-500/20', textColor: 'text-cyan-400', borderColor: 'border-cyan-500/30', gradient: 'from-cyan-500 to-cyan-600' }
      case 'missiles':
        return { icon: Rocket, color: 'emerald', bgColor: 'bg-emerald-500/20', textColor: 'text-emerald-400', borderColor: 'border-emerald-500/30', gradient: 'from-emerald-500 to-emerald-600' }
      case 'radars':
        return { icon: Radar, color: 'amber', bgColor: 'bg-amber-500/20', textColor: 'text-amber-400', borderColor: 'border-amber-500/30', gradient: 'from-amber-500 to-amber-600' }
      case 'sensors':
        return { icon: Eye, color: 'teal', bgColor: 'bg-teal-500/20', textColor: 'text-teal-400', borderColor: 'border-teal-500/30', gradient: 'from-teal-500 to-teal-600' }
      case 'countermeasures':
        return { icon: Shield, color: 'purple', bgColor: 'bg-purple-500/20', textColor: 'text-purple-400', borderColor: 'border-purple-500/30', gradient: 'from-purple-500 to-purple-600' }
      default:
        return { icon: Activity, color: 'slate', bgColor: 'bg-slate-500/20', textColor: 'text-slate-400', borderColor: 'border-slate-500/30', gradient: 'from-slate-500 to-slate-600' }
    }
  }

  const typeConfig = getTypeConfig()
  const TypeIcon = typeConfig.icon

  // 定义 Tabs
  const getTabs = () => {
    switch (type) {
      case 'aircraft':
        return [
          { id: 'overview', label: '概览', icon: Plane },
          { id: 'combat', label: '战斗参数', icon: Target },
          { id: 'performance', label: '飞行性能', icon: Zap },
          { id: 'avionics', label: '航电系统', icon: Server },
        ]
      case 'missiles':
        return [
          { id: 'overview', label: '概览', icon: Rocket },
          { id: 'performance', label: '动力性能', icon: Zap },
          { id: 'guidance', label: '制导系统', icon: Target },
        ]
      case 'radars':
        return [
          { id: 'overview', label: '概览', icon: Radar },
          { id: 'performance', label: '探测能力', icon: Activity },
          { id: 'tracking', label: '跟踪指标', icon: Target },
        ]
      case 'sensors':
        return [
          { id: 'overview', label: '概览', icon: Eye },
          { id: 'performance', label: '性能参数', icon: Zap },
        ]
      default:
        return [{ id: 'overview', label: '概览', icon: Activity }]
    }
  }

  // 组件：属性行 - 深色风格
  const PropertyRow = ({ label, value, unit }: { label: string, value: any, unit?: string }) => (
    <div className="flex justify-between items-center py-2.5 border-b border-slate-700/50 last:border-0 group hover:bg-slate-700/30 -mx-2 px-2 rounded-lg transition-colors">
      <dt className="text-slate-400 text-sm">{label}</dt>
      <dd className="text-slate-200 font-semibold text-sm">
        {value !== undefined && value !== null ? value : '-'}
        {value !== undefined && value !== null && unit ? <span className="text-slate-500 font-normal ml-1">{unit}</span> : ''}
      </dd>
    </div>
  )

  // 组件：进度条指标 - 深色风格
  const ProgressMetric = ({ label, value, color = 'cyan' }: { label: string, value?: number | null, color?: string }) => {
    const colorMap: Record<string, string> = {
      cyan: 'from-cyan-400 to-cyan-600',
      emerald: 'from-emerald-400 to-emerald-600',
      amber: 'from-amber-400 to-amber-600',
      red: 'from-red-400 to-red-600',
      blue: 'from-cyan-400 to-cyan-600',
      yellow: 'from-amber-400 to-amber-600',
      green: 'from-emerald-400 to-emerald-600',
    }
    const normalized = isFiniteNumber(value) ? Math.max(0, Math.min(value, 1)) : 0
    return (
      <div className="mb-4">
        <div className="flex justify-between text-xs mb-1.5">
          <span className="text-slate-400 font-medium">{label}</span>
          <span className="font-bold text-slate-300">{isFiniteNumber(value) ? `${(normalized * 100).toFixed(0)}%` : '-'}</span>
        </div>
        <div className="h-2 bg-slate-700/50 rounded-full overflow-hidden border border-slate-600/30">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${normalized * 100}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className={`h-full bg-gradient-to-r ${colorMap[color] || colorMap.cyan} rounded-full shadow-[0_0_8px_currentColor]`}
          />
        </div>
      </div>
    )
  }

  // 组件：数值卡片 - 深色风格
  const StatBox = ({ value, label, color = 'cyan' }: { value: string | number, label: string, color?: string }) => {
    const colorMap: Record<string, { bg: string, text: string, border: string }> = {
      cyan: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
      emerald: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
      amber: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
      red: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/30' },
      orange: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/30' },
      purple: { bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/30' },
      blue: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/30' },
      yellow: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30' },
      green: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/30' },
      teal: { bg: 'bg-teal-500/10', text: 'text-teal-400', border: 'border-teal-500/30' },
    }
    const colors = colorMap[color] || colorMap.cyan
    return (
      <div className={`${colors.bg} rounded-xl p-4 text-center border ${colors.border}`}>
        <div className={`text-2xl font-bold ${colors.text} mb-1`}>{value}</div>
        <div className="text-xs text-slate-500 font-medium">{label}</div>
      </div>
    )
  }

  // 渲染内容：飞机 - 按构型差异化展示
  const renderAircraftContent = () => {
    const airframeType = baseItem.airframe_type || baseItem.aircraft_type || 'fixed_wing'
    const isRotary = airframeType === 'rotary_wing'
    const formatSpeed = (speed?: number) => {
      if (!isFiniteNumber(speed)) return '-'
      if (isRotary) return `${speed.toFixed(0)} m/s`
      return `${(speed / 340.29).toFixed(1)} Ma (${speed.toFixed(0)} m/s)`
    }
    const formatAltitude = (alt?: number) => (isFiniteNumber(alt) ? `${(alt / 1000).toFixed(1)} km` : '-')

    const irMetrics = isRotary
      ? [
          { label: '怠速', value: baseItem.ir_signature_idle },
          { label: '巡航', value: baseItem.ir_signature_military },
        ]
      : [
          { label: '怠速', value: baseItem.ir_signature_idle },
          { label: '军推', value: baseItem.ir_signature_military },
          { label: '加力', value: baseItem.ir_signature_afterburner },
        ]

    const fuelMetrics = isRotary
      ? [
          { label: '最大内油', value: baseItem.max_fuel, unit: 'kg' },
          { label: '怠速油耗', value: baseItem.fuel_flow_idle, unit: 'kg/s' },
          { label: '巡航油耗', value: baseItem.fuel_flow_military, unit: 'kg/s' },
        ]
      : [
          { label: '最大内油', value: baseItem.max_fuel, unit: 'kg' },
          { label: '怠速油耗', value: baseItem.fuel_flow_idle, unit: 'kg/s' },
          { label: '军推油耗', value: baseItem.fuel_flow_military, unit: 'kg/s' },
          { label: '加力油耗', value: baseItem.fuel_flow_afterburner, unit: 'kg/s' },
        ]

    const sensorItems = [
      { key: 'default_radar', label: '雷达', color: 'cyan', icon: Radar },
      ...(isRotary ? [] : [{ key: 'default_irst', label: 'IRST', color: 'red', icon: Eye }]),
      { key: 'default_rwr', label: 'RWR', color: 'amber', icon: AlertTriangle },
      { key: 'default_maws', label: 'MAWS', color: 'orange', icon: Shield },
      { key: 'default_eo', label: 'EO', color: 'purple', icon: Server },
    ]

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* 第一行：基础 + 飞行性能 + 生存 */}
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Info className="w-3.5 h-3.5 text-cyan-400" />
              基础
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">型号</span><span className="text-slate-200">{baseItem.model}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">构型</span><span className="text-slate-200">{aircraftTypeNames[airframeType] || airframeType}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">物理模型</span><span className="text-slate-200 font-mono">{baseItem.jsbsim_model || '-'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">悬停</span><span className="text-slate-200">{baseItem.hover_capable ? '支持' : '不支持'}</span></div>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              飞行性能
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">最大速度</span><span className="text-slate-200">{formatSpeed(baseItem.max_speed)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">最大高度</span><span className="text-slate-200">{formatAltitude(baseItem.max_altitude)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">最大过载</span><span className="text-slate-200">{baseItem.max_g != null ? `${baseItem.max_g} G` : '-'}</span></div>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Shield className="w-3.5 h-3.5 text-red-400" />
              生存
            </div>
            <div className="flex gap-2">
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-red-400">{baseItem.max_health ?? '-'}</div>
                <div className="text-[10px] text-slate-500">生命</div>
              </div>
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-orange-400">{baseItem.armor_factor ? `${baseItem.armor_factor}x` : '-'}</div>
                <div className="text-[10px] text-slate-500">装甲</div>
              </div>
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-amber-400">{baseItem.vulnerability ? `${baseItem.vulnerability}x` : '-'}</div>
                <div className="text-[10px] text-slate-500">脆弱</div>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-700/50" />

        {/* 第二行：RCS + 红外 + 燃油 */}
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Target className="w-3.5 h-3.5 text-cyan-400" />
              RCS (m²)
            </div>
            <div className="flex gap-2">
              {[
                { label: '正', value: baseItem.rcs_front },
                { label: '侧', value: baseItem.rcs_side },
                { label: '尾', value: baseItem.rcs_rear },
              ].map(({ label, value }) => (
                <div key={label} className="flex-1 text-center">
                  <div className="text-lg font-bold text-cyan-400">{value ?? '-'}</div>
                  <div className="text-[10px] text-slate-500">{label}</div>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Activity className="w-3.5 h-3.5 text-red-400" />
              红外特征
            </div>
            <div className="space-y-1.5">
              {irMetrics.map(({ label, value }) => (
                <div key={label} className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500 w-8">{label}</span>
                  <div className="flex-1 h-1 bg-slate-700/50 rounded-full overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-red-400 to-red-600 rounded-full" style={{ width: `${(value || 0) * 100}%` }} />
                  </div>
                  <span className="text-[10px] text-slate-400 w-7 text-right">{value ? `${(value * 100).toFixed(0)}%` : '-'}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              燃油
            </div>
            <div className="space-y-1 text-xs">
              {fuelMetrics.map(({ label, value, unit }) => (
                <div key={label} className="flex justify-between">
                  <span className="text-slate-500">{label}</span>
                  <span className="text-slate-200">
                    {value ?? '-'}
                    {value != null && unit ? <span className="text-slate-600"> {unit}</span> : null}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-700/50" />

        {/* 第三行：挂载与武器 */}
        <div>
          <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-400">
            <Rocket className="w-3.5 h-3.5 text-emerald-400" />
            挂载与武器
          </div>
          <div className="grid grid-cols-7 gap-x-4 gap-y-2 text-center text-xs">
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.max_missiles ?? '-'}</div>
              <div className="text-[10px] text-slate-500">导弹</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.max_cannon_ammo ?? '-'}</div>
              <div className="text-[10px] text-slate-500">{isRotary ? '链炮' : '机炮'}</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.max_chaff ?? '-'}</div>
              <div className="text-[10px] text-slate-500">箔条</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.max_flare ?? '-'}</div>
              <div className="text-[10px] text-slate-500">热焰</div>
            </div>
            <div className="col-span-2 text-left">
              <div className="text-[10px] text-slate-500">默认导弹</div>
              <div className="text-sm font-medium text-slate-200">{baseItem.default_missiles ?? 0}×{baseItem.default_missile_type || '-'}</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.cannon_damage_per_hit ?? '-'}</div>
              <div className="text-[10px] text-slate-500">炮伤/发</div>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-700/50" />

        {/* 第四行：传感器 */}
        <div>
          <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-400">
            <Server className="w-3.5 h-3.5 text-cyan-400" />
            航电传感器
          </div>
          <div className={`grid gap-3 text-xs ${sensorItems.length >= 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
            {sensorItems.map(({ key, label, color, icon: Icon }) => {
              const value = baseItem[key]
              const colorMap: Record<string, { text: string, bg: string }> = {
                cyan: { text: 'text-cyan-400', bg: 'bg-cyan-400/10' },
                red: { text: 'text-red-400', bg: 'bg-red-400/10' },
                amber: { text: 'text-amber-400', bg: 'bg-amber-400/10' },
                orange: { text: 'text-orange-400', bg: 'bg-orange-400/10' },
                purple: { text: 'text-purple-400', bg: 'bg-purple-400/10' },
              }
              const c = colorMap[color]
              return (
                <div key={key} className={`p-2 rounded ${value ? c.bg : 'bg-slate-800/30'}`}>
                  <div className={`flex items-center gap-1 mb-1 ${value ? c.text : 'text-slate-500'}`}>
                    <Icon className="w-3 h-3" />
                    <span className="font-medium">{label}</span>
                  </div>
                  <div className={`truncate ${value ? 'text-slate-300' : 'text-slate-500'}`}>{value || '未配置'}</div>
                </div>
              )
            })}
          </div>
        </div>
      </motion.div>
    )
  }

  // 渲染内容：导弹 - 扁平化高密度单页布局
  const renderMissileContent = () => {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* 第一行：基础规格 + 战斗部 */}
        <div className="grid grid-cols-2 gap-4">
          {/* 基础规格 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Info className="w-3.5 h-3.5 text-emerald-400" />
              基础规格
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">名称</span><span className="text-slate-200">{baseItem.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">类型</span><span className="text-slate-200">{baseItem.missile_type}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">制导</span><span className="text-slate-200">{baseItem.guidance_type}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">长度</span><span className="text-slate-200">{baseItem.length} <span className="text-slate-600">m</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">直径</span><span className="text-slate-200">{toMm(baseItem.diameter)} <span className="text-slate-600">mm</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">质量</span><span className="text-slate-200">{baseItem.mass} <span className="text-slate-600">kg</span></span></div>
            </div>
          </div>
          {/* 战斗部 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Target className="w-3.5 h-3.5 text-red-400" />
              战斗部
            </div>
            <div className="flex gap-2">
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-red-400">{baseItem.warhead_mass}</div>
                <div className="text-[10px] text-slate-500">装药 kg</div>
              </div>
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-red-400">{baseItem.kill_radius}</div>
                <div className="text-[10px] text-slate-500">杀伤 m</div>
              </div>
            </div>
            {/* 抗干扰 */}
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500 w-14">ECM抗性</span>
                <div className="flex-1 h-1 bg-slate-700/50 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600 rounded-full" style={{ width: `${(baseItem.ecm_resistance || 0) * 100}%` }} />
                </div>
                <span className="text-[10px] text-slate-400 w-8 text-right">{baseItem.ecm_resistance ? `${(baseItem.ecm_resistance * 100).toFixed(0)}%` : '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-slate-500 w-14">抗红外</span>
                <div className="flex-1 h-1 bg-slate-700/50 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-red-400 to-red-600 rounded-full" style={{ width: `${(baseItem.flare_resistance || 0) * 100}%` }} />
                </div>
                <span className="text-[10px] text-slate-400 w-8 text-right">{baseItem.flare_resistance ? `${(baseItem.flare_resistance * 100).toFixed(0)}%` : '-'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第二行：性能参数 */}
        <div>
          <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-400">
            <Zap className="w-3.5 h-3.5 text-emerald-400" />
            性能参数
          </div>
          <div className="grid grid-cols-6 gap-x-3 gap-y-2 text-center text-xs">
            <div>
              <div className="text-lg font-bold text-emerald-400">{toKm(baseItem.max_range)}</div>
              <div className="text-[10px] text-slate-500">射程 km</div>
            </div>
            <div>
              <div className="text-lg font-bold text-emerald-400">{toKm(baseItem.no_escape_range)}</div>
              <div className="text-[10px] text-slate-500">不可逃逸 km</div>
            </div>
            <div>
              <div className="text-lg font-bold text-emerald-400">{toMach(baseItem.max_speed)}</div>
              <div className="text-[10px] text-slate-500">马赫</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.cruise_speed}</div>
              <div className="text-[10px] text-slate-500">巡航 m/s</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.flight_time}</div>
              <div className="text-[10px] text-slate-500">飞行时间 s</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{baseItem.max_overload}</div>
              <div className="text-[10px] text-slate-500">最大过载 G</div>
            </div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第三行：导引头 */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Target className="w-3.5 h-3.5 text-cyan-400" />
              导引头
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">视场角 (FOV)</span><span className="text-slate-200">{baseItem.seeker_fov} <span className="text-slate-600">°</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">探测距离</span><span className="text-slate-200">{toKm(baseItem.seeker_range, 1)} <span className="text-slate-600">km</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">锁定角度</span><span className="text-slate-200">{baseItem.lock_angle} <span className="text-slate-600">°</span></span></div>
            </div>
          </div>
          {/* ARH特有参数 */}
          {baseItem.guidance_type === 'ARH' && (
            <div>
              <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
                <Radar className="w-3.5 h-3.5 text-cyan-400" />
                主动雷达特性
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between"><span className="text-slate-500">Pitbull距离</span><span className="text-slate-200">{toKm(baseItem.pitbull_range, 1)} <span className="text-slate-600">km</span></span></div>
                <div className="flex justify-between"><span className="text-slate-500">数据链</span><span className="text-slate-200">{baseItem.datalink_enabled ? '支持' : '不支持'}</span></div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    )
  }
  
  // 渲染内容：雷达 - 扁平化高密度单页布局
  const renderRadarContent = () => {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* 第一行：基础信息 + 核心性能 */}
        <div className="grid grid-cols-2 gap-4">
          {/* 基础信息 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Info className="w-3.5 h-3.5 text-amber-400" />
              基础信息
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">型号</span><span className="text-slate-200">{baseItem.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">显示名称</span><span className="text-slate-200">{baseItem.display_name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">雷达类型</span><span className="text-slate-200">{baseItem.radar_type}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">频段</span><span className="text-slate-200">{baseItem.frequency_band}</span></div>
            </div>
          </div>
          {/* 核心性能 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              核心性能
            </div>
            <div className="flex gap-2">
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-amber-400">{toKm(baseItem.max_range)}</div>
                <div className="text-[10px] text-slate-500">最大探测 km</div>
              </div>
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-amber-400">{baseItem.azimuth_fov || '-'}</div>
                <div className="text-[10px] text-slate-500">方位角 °</div>
              </div>
              <div className="flex-1 text-center">
                <div className="text-lg font-bold text-amber-400">{baseItem.elevation_fov || '-'}</div>
                <div className="text-[10px] text-slate-500">俯仰角 °</div>
              </div>
            </div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第二行：探测参数 + 跟踪能力 */}
        <div className="grid grid-cols-2 gap-4">
          {/* 探测参数 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Radar className="w-3.5 h-3.5 text-amber-400" />
              探测参数
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">扫描速率</span><span className="text-slate-200">{baseItem.scan_rate} <span className="text-slate-600">°/s</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">距离分辨率</span><span className="text-slate-200">{baseItem.range_resolution} <span className="text-slate-600">m</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">角度分辨率</span><span className="text-slate-200">{baseItem.angle_resolution} <span className="text-slate-600">°</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">最小探测RCS</span><span className="text-slate-200">{baseItem.min_detectable_rcs} <span className="text-slate-600">m²</span></span></div>
            </div>
          </div>
          {/* 跟踪能力 */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Target className="w-3.5 h-3.5 text-cyan-400" />
              跟踪能力
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">最大跟踪数</span><span className="text-slate-200">{baseItem.max_tracks || '-'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">同时锁定数</span><span className="text-slate-200">{baseItem.max_locks || '-'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">TWS模式</span><span className="text-slate-200">{baseItem.tws_capable ? '支持' : '不支持'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">STT模式</span><span className="text-slate-200">{baseItem.stt_capable ? '支持' : '不支持'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">锁定时间</span><span className="text-slate-200">{baseItem.lock_time} <span className="text-slate-600">s</span></span></div>
            </div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第三行：抗干扰能力 */}
        {baseItem.eccm_capability !== undefined && (
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Shield className="w-3.5 h-3.5 text-cyan-400" />
              抗干扰能力
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-slate-500 w-14">ECCM</span>
              <div className="flex-1 h-1 bg-slate-700/50 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600 rounded-full" style={{ width: `${(baseItem.eccm_capability || 0) * 100}%` }} />
              </div>
              <span className="text-[10px] text-slate-400 w-8 text-right">{baseItem.eccm_capability ? `${(baseItem.eccm_capability * 100).toFixed(0)}%` : '-'}</span>
            </div>
          </div>
        )}
      </motion.div>
    )
  }

  // 渲染内容：传感器 - 扁平化高密度单页布局
  const renderSensorContent = () => {
    // 传感器类型配置
    const sensorTypeConfig: Record<string, { name: string, color: string, textColor: string }> = {
      'irst': { name: '红外搜索跟踪', color: 'red', textColor: 'text-red-400' },
      'rwr': { name: '雷达告警接收机', color: 'amber', textColor: 'text-amber-400' },
      'maws': { name: '导弹逼近告警', color: 'orange', textColor: 'text-orange-400' },
      'eo': { name: '光电传感器', color: 'purple', textColor: 'text-purple-400' },
    }
    const sensorConfig = sensorTypeConfig[baseItem.sensor_type?.toLowerCase()] || { name: baseItem.sensor_type, color: 'teal', textColor: 'text-teal-400' }

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* 第一行：基础信息 + 探测能力 */}
        <div className="grid grid-cols-2 gap-4">
          {/* 基础信息 */}
          <div>
            <div className={`flex items-center gap-1.5 mb-2 text-xs font-semibold ${sensorConfig.textColor}`}>
              <Info className="w-3.5 h-3.5" />
              基础信息
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">型号</span><span className="text-slate-200">{baseItem.name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">显示名称</span><span className="text-slate-200">{baseItem.display_name}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">传感器类型</span><span className={`${sensorConfig.textColor}`}>{sensorConfig.name}</span></div>
            </div>
          </div>
          {/* 探测能力 */}
          <div>
            <div className={`flex items-center gap-1.5 mb-2 text-xs font-semibold ${sensorConfig.textColor}`}>
              <Eye className="w-3.5 h-3.5" />
              探测能力
            </div>
            <div className="flex gap-2">
              <div className="flex-1 text-center">
                <div className={`text-lg font-bold ${sensorConfig.textColor}`}>{toKm(baseItem.max_range)}</div>
                <div className="text-[10px] text-slate-500">最大距离 km</div>
              </div>
              <div className="flex-1 text-center">
                <div className={`text-lg font-bold ${sensorConfig.textColor}`}>{baseItem.fov || baseItem.azimuth_fov || '-'}</div>
                <div className="text-[10px] text-slate-500">视场角 °</div>
              </div>
              <div className="flex-1 text-center">
                <div className={`text-lg font-bold ${sensorConfig.textColor}`}>{baseItem.sensitivity || '-'}</div>
                <div className="text-[10px] text-slate-500">灵敏度</div>
              </div>
            </div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第二行：性能参数 + 跟踪能力 */}
        <div className="grid grid-cols-2 gap-4">
          {/* 性能参数 */}
          <div>
            <div className={`flex items-center gap-1.5 mb-2 text-xs font-semibold ${sensorConfig.textColor}`}>
              <Zap className="w-3.5 h-3.5" />
              性能参数
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">扫描速率</span><span className="text-slate-200">{baseItem.scan_rate} <span className="text-slate-600">°/s</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">响应时间</span><span className="text-slate-200">{baseItem.response_time} <span className="text-slate-600">ms</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">更新率</span><span className="text-slate-200">{baseItem.update_rate} <span className="text-slate-600">Hz</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">角度精度</span><span className="text-slate-200">{baseItem.angle_accuracy} <span className="text-slate-600">°</span></span></div>
            </div>
          </div>
          {/* 跟踪能力 */}
          <div>
            <div className={`flex items-center gap-1.5 mb-2 text-xs font-semibold ${sensorConfig.textColor}`}>
              <Target className="w-3.5 h-3.5" />
              跟踪能力
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">最大跟踪数</span><span className="text-slate-200">{baseItem.max_tracks || '-'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">跟踪精度</span><span className="text-slate-200">{baseItem.track_accuracy} <span className="text-slate-600">°</span></span></div>
              <div className="flex justify-between"><span className="text-slate-500">识别能力</span><span className="text-slate-200">{baseItem.identification_capable ? '支持' : '不支持'}</span></div>
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  // 渲染内容：干扰弹 - 扁平化高密度布局
  const renderCountermeasureContent = () => {
    const cm = item as any
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-4"
      >
        {/* 第一行：基础参数 */}
        <div className="grid grid-cols-4 gap-4">
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Shield className="w-3.5 h-3.5 text-purple-400" />
              基础
            </div>
            <div className="space-y-1 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">类型</span><span className="text-slate-200">{cm.cm_type === 'flare' ? '热焰弹' : '箔条'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">型号</span><span className="text-slate-200">{cm.model_name || '-'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">等级</span><span className="text-slate-200">{cm.variant === 'advanced' ? '高级' : '标准'}</span></div>
            </div>
          </div>
          <div className="col-span-3">
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-slate-400">
              <Target className="w-3.5 h-3.5 text-purple-400" />
              对抗目标
            </div>
            <div className="text-sm text-slate-200">{cm.targets || '-'}</div>
          </div>
        </div>

        {/* 分割线 */}
        <div className="border-t border-slate-700/50" />

        {/* 第二行：性能参数 */}
        <div>
          <div className="flex items-center gap-1.5 mb-3 text-xs font-semibold text-slate-400">
            <Zap className="w-3.5 h-3.5 text-purple-400" />
            性能参数
          </div>
          <div className="grid grid-cols-6 gap-x-3 gap-y-2 text-center text-xs">
            <div>
              <div className="text-lg font-bold text-purple-400">{cm.cooldown_seconds}s</div>
              <div className="text-[10px] text-slate-500">冷却间隔</div>
            </div>
            <div>
              <div className="text-lg font-bold text-purple-400">{cm.salvo_size}</div>
              <div className="text-[10px] text-slate-500">单次释放</div>
            </div>
            <div>
              <div className="text-lg font-bold text-purple-400">{cm.intensity}</div>
              <div className="text-[10px] text-slate-500">干扰强度</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{cm.effective_duration_seconds}s</div>
              <div className="text-[10px] text-slate-500">有效持续</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{cm.dispersion_radius}m</div>
              <div className="text-[10px] text-slate-500">扩散半径</div>
            </div>
            <div>
              <div className="text-lg font-bold text-slate-200">{cm.cooldown_steps}</div>
              <div className="text-[10px] text-slate-500">冷却步数</div>
            </div>
          </div>
        </div>
      </motion.div>
    )
  }

  const renderContent = () => {
    if (type === 'aircraft') return renderAircraftContent()
    if (type === 'missiles') return renderMissileContent()
    if (type === 'radars') return renderRadarContent()
    if (type === 'sensors') return renderSensorContent()
    if (type === 'countermeasures') return renderCountermeasureContent()
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* 背景遮罩 */}
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" 
        onClick={onClose} 
      />

      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="relative bg-slate-900 rounded-2xl text-left overflow-hidden shadow-2xl shadow-cyan-500/10 w-full max-w-3xl max-h-[90vh] flex flex-col border border-slate-700/50"
      >
        {/* 顶部发光条 */}
        <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${typeConfig.gradient} opacity-60`} />
        
        {/* 角落装饰 */}
        <div className={`absolute top-0 left-0 w-3 h-3 border-l border-t ${typeConfig.borderColor} rounded-tl-sm`} />
        <div className={`absolute top-0 right-0 w-3 h-3 border-r border-t ${typeConfig.borderColor} rounded-tr-sm`} />

        {/* Header */}
        <div className="flex-shrink-0 bg-gradient-to-r from-slate-900 to-slate-800 px-6 pt-6 pb-4 border-b border-slate-700/50">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-4">
              <motion.div 
                whileHover={{ scale: 1.05, rotate: 5 }}
                className={`p-4 rounded-2xl ${typeConfig.bgColor} border ${typeConfig.borderColor} shadow-lg`}
              >
                <TypeIcon className={`w-8 h-8 ${typeConfig.textColor}`} />
              </motion.div>
              <div>
                <h3 className="text-2xl font-bold text-slate-100">
                  {baseItem.display_name || baseItem.name}
                </h3>
                <p className="text-sm text-slate-500 font-mono mt-1 flex items-center gap-2">
                  {baseItem.model_name || baseItem.model || baseItem.name}
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${typeConfig.bgColor} ${typeConfig.textColor} ${typeConfig.borderColor}`}>
                    {type === 'aircraft' ? '飞机' : type === 'missiles' ? '导弹' : type === 'radars' ? '雷达' : type === 'countermeasures' ? '干扰弹' : '传感器'}
                  </span>
                </p>
              </div>
            </div>
            <motion.button
              whileHover={{ scale: 1.1 }}
              whileTap={{ scale: 0.9 }}
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-300 hover:bg-slate-700/50 rounded-xl transition-colors border border-slate-600/30"
            >
              <X className="h-5 w-5" />
            </motion.button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 bg-slate-900/50">
          <AnimatePresence mode="wait">
            {renderContent()}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 bg-slate-800/80 px-6 py-4 flex items-center justify-between border-t border-slate-700/50">
          <span className="text-xs text-slate-500 flex items-center gap-2">
            <Database className="w-4 h-4" />
            <span className={`w-2 h-2 rounded-full bg-${typeConfig.color}-500 animate-pulse shadow-[0_0_6px_currentColor]`}></span>
            仿真数据源
          </span>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onClose}
            className={`px-6 py-2.5 bg-slate-700 hover:bg-${typeConfig.color}-500/20 text-slate-300 hover:${typeConfig.textColor} border border-slate-600/50 hover:border-${typeConfig.color}-500/50 rounded-xl transition-colors font-medium text-sm shadow-lg`}
          >
            关闭
          </motion.button>
        </div>
        
        {/* 底部角落装饰 */}
        <div className={`absolute bottom-0 left-0 w-3 h-3 border-l border-b ${typeConfig.borderColor} rounded-bl-sm`} />
        <div className={`absolute bottom-0 right-0 w-3 h-3 border-r border-b ${typeConfig.borderColor} rounded-br-sm`} />
      </motion.div>
    </div>
  )
}
