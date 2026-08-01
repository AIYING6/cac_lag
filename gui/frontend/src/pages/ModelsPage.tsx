import { useState, useMemo, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'
import { 
  Plane, 
  Rocket, 
  Radar, 
  Shield, 
  Search, 
  XCircle, 
  Filter, 
  ChevronLeft, 
  ChevronRight, 
  Eye, 
  Loader2, 
  Package, 
  Info,
  Database,
  Radio,
  Server,
  Zap,
  Target,
  Activity,
  Crosshair,
  Scan
} from 'lucide-react'
import equipmentService from '@/services/equipmentService'
import EquipmentDetailModal from '@/components/models/EquipmentDetailModal'
import type {
  AircraftModel,
  MissileModel,
  RadarModel,
  SensorModel,
  CountermeasureModel,
} from '@/services/equipmentService'

type EquipmentType = 'aircraft' | 'missiles' | 'radars' | 'sensors' | 'countermeasures'

interface EquipmentTab {
  id: EquipmentType
  name: string
  icon: typeof Plane
  color: string
  bgColor: string
  borderColor: string
}

const equipmentTabs: EquipmentTab[] = [
  { id: 'aircraft', name: '飞机模型', icon: Plane, color: 'text-cyan-400', bgColor: 'bg-cyan-500/10', borderColor: 'border-cyan-500/30' },
  { id: 'missiles', name: '导弹模型', icon: Rocket, color: 'text-emerald-400', bgColor: 'bg-emerald-500/10', borderColor: 'border-emerald-500/30' },
  { id: 'radars', name: '雷达模型', icon: Radar, color: 'text-amber-400', bgColor: 'bg-amber-500/10', borderColor: 'border-amber-500/30' },
  { id: 'sensors', name: '传感器模型', icon: Radio, color: 'text-teal-400', bgColor: 'bg-teal-500/10', borderColor: 'border-teal-500/30' },
  { id: 'countermeasures', name: '干扰弹', icon: Shield, color: 'text-purple-400', bgColor: 'bg-purple-500/10', borderColor: 'border-purple-500/30' },
]

type SortField = 'name'
type SortOrder = 'asc' | 'desc'

export default function ModelsPage() {
  const [activeTab, setActiveTab] = useState<EquipmentType>('aircraft')
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 12
  const [sortField] = useState<SortField>('name')
  const [sortOrder] = useState<SortOrder>('asc')
  const [detailItem, setDetailItem] = useState<
    AircraftModel | MissileModel | RadarModel | SensorModel | CountermeasureModel | null
  >(null)
  const [showDetailModal, setShowDetailModal] = useState(false)
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  // 筛选状态
  const [filterGuidanceType, setFilterGuidanceType] = useState<string>('')
  const [filterSensorType, setFilterSensorType] = useState<string>('')
  const [filterCountry, setFilterCountry] = useState<string>('')
  const [filterGeneration, setFilterGeneration] = useState<string>('')
  const [filterAirframeType, setFilterAirframeType] = useState<string>('')
  const isDefined = (v: unknown) => v !== undefined && v !== null

  // 搜索防抖
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm)
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchTerm])

  const activeTabConfig = equipmentTabs.find((tab) => tab.id === activeTab)!

  // 获取飞机模型列表
  const { data: aircraftData, isLoading: isLoadingAircraft } = useQuery({
    queryKey: ['sim-models', 'aircraft', page, pageSize, debouncedSearchTerm, filterCountry, filterGeneration, filterAirframeType, sortField, sortOrder],
    queryFn: () =>
      equipmentService.getSimAircraftModels({
        page,
        page_size: pageSize,
        search: debouncedSearchTerm || undefined,
        country: filterCountry || undefined,
        generation: filterGeneration || undefined,
        airframe_type: filterAirframeType || undefined,
        sort_field: sortField || undefined,
        sort_order: sortOrder || undefined,
      }),
    enabled: activeTab === 'aircraft',
  })

  // 飞机筛选项（动态读取，避免硬编码）
  const { data: aircraftFilterOptions } = useQuery({
    queryKey: ['sim-models', 'aircraft-filter-options'],
    queryFn: async () => {
      const data = await equipmentService.getSimAircraftModels({
        page: 1,
        page_size: 100,
        sort_field: 'name',
        sort_order: 'asc',
      })
      const countries = Array.from(
        new Set(data.items.map((item) => item.country).filter((v): v is string => !!v))
      ).sort((a, b) => a.localeCompare(b))
      const generations = Array.from(
        new Set(data.items.map((item) => item.generation).filter((v): v is string => !!v))
      ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      return { countries, generations }
    },
    enabled: activeTab === 'aircraft',
    staleTime: 60000,
  })

  // 获取导弹模型列表
  const { data: missileData, isLoading: isLoadingMissiles } = useQuery({
    queryKey: ['sim-models', 'missiles', page, pageSize, debouncedSearchTerm, filterGuidanceType],
    queryFn: () =>
      equipmentService.getSimMissileModels({
        page,
        page_size: pageSize,
        search: debouncedSearchTerm || undefined,
        guidance_type: filterGuidanceType || undefined,
      }),
    enabled: activeTab === 'missiles',
  })

  // 获取雷达模型列表
  const { data: radarData, isLoading: isLoadingRadars } = useQuery({
    queryKey: ['sim-models', 'radars', page, pageSize, debouncedSearchTerm],
    queryFn: () =>
      equipmentService.getSimRadarModels({
        page,
        page_size: pageSize,
        search: debouncedSearchTerm || undefined,
      }),
    enabled: activeTab === 'radars',
  })

  // 获取传感器模型列表
  const { data: sensorData, isLoading: isLoadingSensors } = useQuery({
    queryKey: ['sim-models', 'sensors', page, pageSize, debouncedSearchTerm, filterSensorType],
    queryFn: () =>
      equipmentService.getSimSensorModels({
        page,
        page_size: pageSize,
        search: debouncedSearchTerm || undefined,
        sensor_type: filterSensorType || undefined,
      }),
    enabled: activeTab === 'sensors',
  })

  // 获取干扰弹模型列表
  const { data: countermeasureData, isLoading: isLoadingCM } = useQuery({
    queryKey: ['sim-models', 'countermeasures', page, pageSize, debouncedSearchTerm],
    queryFn: () =>
      equipmentService.getSimCountermeasureModels({
        page,
        page_size: pageSize,
        search: debouncedSearchTerm || undefined,
      }),
    enabled: activeTab === 'countermeasures',
  })

  const getCurrentData = () => {
    switch (activeTab) {
      case 'aircraft':
        return { data: aircraftData, isLoading: isLoadingAircraft }
      case 'missiles':
        return { data: missileData, isLoading: isLoadingMissiles }
      case 'radars':
        return { data: radarData, isLoading: isLoadingRadars }
      case 'sensors':
        return { data: sensorData, isLoading: isLoadingSensors }
      case 'countermeasures':
        return { data: countermeasureData, isLoading: isLoadingCM }
    }
  }

  const { data: currentData, isLoading } = getCurrentData()
  const rawItems = useMemo(() => currentData?.items ?? [], [currentData?.items])

  // 排序（飞机已由后端排序，其他类型前端排序）
  const sortedItems = useMemo(() => {
    if (activeTab === 'aircraft') {
      // 飞机的筛选和排序全部由后端处理，直接使用返回数据
      return rawItems
    }

    const items = [...rawItems]
    items.sort((a: any, b: any) => {
      let aVal: any
      let bVal: any

      switch (sortField) {
        case 'name':
          aVal = (a.name || '').toLowerCase()
          bVal = (b.name || '').toLowerCase()
          break
        default:
          return 0
      }

      if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1
      if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1
      return 0
    })

    return items
  }, [rawItems, sortField, sortOrder, activeTab])

  const items = sortedItems
  const total = currentData?.total || 0
  const totalPages = currentData?.total_pages || 0
  const aircraftCountryOptions = aircraftFilterOptions?.countries || []
  const aircraftGenerationOptions = aircraftFilterOptions?.generations || []

  const handleView = (item: AircraftModel | MissileModel | RadarModel | SensorModel | CountermeasureModel) => {
    setDetailItem(item)
    setShowDetailModal(true)
  }

  const handleTabChange = (tabId: EquipmentType) => {
    setActiveTab(tabId)
    setPage(1)
    setSearchTerm('')
    setFilterGuidanceType('')
    setFilterSensorType('')
    setFilterCountry('')
    setFilterGeneration('')
    setFilterAirframeType('')
  }

  const hasActiveFilters = filterGuidanceType || filterSensorType || filterCountry || filterGeneration || filterAirframeType

  const clearAllFilters = () => {
    setFilterGuidanceType('')
    setFilterSensorType('')
    setFilterCountry('')
    setFilterGeneration('')
    setFilterAirframeType('')
    setPage(1)
  }

  // 获取制导类型配置
  const getGuidanceConfig = (type: string) => {
    switch (type) {
      case 'IR': return { label: 'IR 红外', color: 'bg-red-100 text-red-700 border-red-200' }
      case 'SARH': return { label: 'SARH 半主动', color: 'bg-amber-100 text-amber-700 border-amber-200' }
      case 'ARH': return { label: 'ARH 主动', color: 'bg-blue-100 text-blue-700 border-blue-200' }
      default: return { label: type, color: 'bg-gray-100 text-gray-700 border-gray-200' }
    }
  }

  // 获取传感器类型配置
  const getSensorConfig = (type: string) => {
    switch (type?.toLowerCase()) {
      case 'irst': return { label: 'IRST', color: 'bg-red-100 text-red-700 border-red-200' }
      case 'rwr': return { label: 'RWR', color: 'bg-amber-100 text-amber-700 border-amber-200' }
      case 'maws': return { label: 'MAWS', color: 'bg-orange-100 text-orange-700 border-orange-200' }
      case 'eo': return { label: 'EO', color: 'bg-purple-100 text-purple-700 border-purple-200' }
      default: return { label: type?.toUpperCase() || '', color: 'bg-gray-100 text-gray-700 border-gray-200' }
    }
  }

  // 各类型的主题配色 - 科技感深色风格
  const cardThemes: Record<string, { gradient: string; iconBg: string; accent: string; glow: string }> = {
    aircraft: { gradient: 'from-cyan-500 to-cyan-600', iconBg: 'bg-cyan-500/20', accent: 'text-cyan-400', glow: 'shadow-cyan-500/20' },
    missiles: { gradient: 'from-emerald-500 to-emerald-600', iconBg: 'bg-emerald-500/20', accent: 'text-emerald-400', glow: 'shadow-emerald-500/20' },
    radars: { gradient: 'from-amber-500 to-orange-600', iconBg: 'bg-amber-500/20', accent: 'text-amber-400', glow: 'shadow-amber-500/20' },
    sensors: { gradient: 'from-teal-500 to-teal-600', iconBg: 'bg-teal-500/20', accent: 'text-teal-400', glow: 'shadow-teal-500/20' },
    countermeasures: { gradient: 'from-purple-500 to-violet-600', iconBg: 'bg-purple-500/20', accent: 'text-purple-400', glow: 'shadow-purple-500/20' },
  }

  // 表格视图 - 数据表格展示
  const renderTableView = () => {
    const theme = cardThemes[activeTab] || cardThemes.aircraft
    
    // 根据类型获取表格列定义
    const getColumns = () => {
      switch (activeTab) {
        case 'aircraft':
          return [
            { key: 'name', label: '名称', width: 'w-48' },
            { key: 'type', label: '构型', width: 'w-24' },
            { key: 'jsbsim', label: '物理模型', width: 'w-24' },
            { key: 'altitude', label: '最大高度', width: 'w-24' },
            { key: 'missiles', label: '挂载', width: 'w-32' },
            { key: 'speed', label: '速度', width: 'w-28' },
          ]
        case 'missiles':
          return [
            { key: 'name', label: '名称', width: 'w-48' },
            { key: 'guidance', label: '制导', width: 'w-24' },
            { key: 'range', label: '射程', width: 'w-24' },
            { key: 'speed', label: '速度', width: 'w-24' },
            { key: 'overload', label: '过载', width: 'w-20' },
          ]
        case 'radars':
          return [
            { key: 'name', label: '名称', width: 'w-48' },
            { key: 'type', label: '类型', width: 'w-28' },
            { key: 'range', label: '探测距离', width: 'w-24' },
            { key: 'fov', label: '视场', width: 'w-20' },
            { key: 'tracks', label: '跟踪数', width: 'w-20' },
          ]
        case 'sensors':
          return [
            { key: 'name', label: '名称', width: 'w-48' },
            { key: 'type', label: '类型', width: 'w-28' },
            { key: 'range', label: '探测距离', width: 'w-24' },
            { key: 'fov', label: '视场', width: 'w-20' },
          ]
        case 'countermeasures':
          return [
            { key: 'name', label: '名称', width: 'w-48' },
            { key: 'type', label: '类型', width: 'w-24' },
            { key: 'cooldown', label: '冷却', width: 'w-24' },
            { key: 'salvo', label: '释放量', width: 'w-24' },
            { key: 'duration', label: '持续时间', width: 'w-24' },
          ]
        default:
          return [{ key: 'name', label: '名称', width: 'w-auto' }]
      }
    }

    // 根据类型获取行数据
    const getRowData = (item: any) => {
      switch (activeTab) {
        case 'aircraft':
          return {
            name: (
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg ${theme.iconBg} border border-${activeTab}-500/30`}>
                  <Plane className={`w-4 h-4 ${theme.accent}`} />
                </div>
                <div>
                  <div className="font-semibold text-slate-100">{(item.display_name || item.name || '').split(' ')[0]}</div>
                  <div className="text-xs text-slate-500 font-mono">{item.model || item.name}</div>
                </div>
              </div>
            ),
            type: (
              <span className={`px-2 py-0.5 rounded text-xs font-medium border ${
                item.airframe_type === 'rotary_wing' || item.aircraft_type === 'rotary_wing'
                  ? 'bg-purple-500/20 text-purple-400 border-purple-500/30'
                  : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
              }`}>
                {item.airframe_type === 'rotary_wing' || item.aircraft_type === 'rotary_wing' ? '旋翼' : '固定翼'}
              </span>
            ),
            jsbsim: (
              <span className="text-xs font-mono text-slate-400">{item.jsbsim_model || '-'}</span>
            ),
            altitude: isDefined(item.max_altitude) ? `${(item.max_altitude / 1000).toFixed(1)} km` : '-',
            missiles: (
              <span className="text-sm">
                {isDefined(item.max_missiles) ? `${item.max_missiles}枚` : '-'}
                {item.default_missiles !== undefined && item.default_missile_type && (
                  <span className="text-slate-500 text-xs ml-1">({item.default_missile_type})</span>
                )}
              </span>
            ),
            speed: isDefined(item.max_speed)
              ? (item.aircraft_type === 'rotary_wing' || item.airframe_type === 'rotary_wing'
                ? `${item.max_speed.toFixed(0)} m/s`
                : `${(item.max_speed / 340.29).toFixed(1)} Ma`)
              : '-',
          }
        case 'missiles':
          return {
            name: (
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg ${theme.iconBg} border border-emerald-500/30`}>
                  <Rocket className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <div className="font-semibold text-slate-100">{(item.display_name || item.name || '').split(' ')[0]}</div>
                  <div className="text-xs text-slate-500 font-mono">{item.model || item.name}</div>
                </div>
              </div>
            ),
            guidance: (
              <span className={`px-2 py-0.5 rounded text-xs font-medium border ${getGuidanceConfig(item.guidance_type).color}`}>
                {item.guidance_type}
              </span>
            ),
            range: isDefined(item.max_range) ? `${(item.max_range / 1000).toFixed(0)}km` : '-',
            speed: isDefined(item.max_speed) ? `${(item.max_speed / 340.29).toFixed(1)}M` : '-',
            overload: isDefined(item.max_overload) || isDefined(item.max_g) ? `${item.max_overload ?? item.max_g}G` : '-',
          }
        case 'radars':
          return {
            name: (
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg ${theme.iconBg} border border-amber-500/30`}>
                  <Radar className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <div className="font-semibold text-slate-100">{item.display_name || item.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{item.model || item.name}</div>
                </div>
              </div>
            ),
            type: item.radar_type || '-',
            range: isDefined(item.max_range) ? `${(item.max_range / 1000).toFixed(0)}km` : '-',
            fov: isDefined(item.azimuth_fov) ? `${item.azimuth_fov}°` : '-',
            tracks: isDefined(item.max_tracks) ? `${item.max_tracks}` : '-',
          }
        case 'sensors':
          return {
            name: (
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg ${theme.iconBg} border border-teal-500/30`}>
                  <Radio className="w-4 h-4 text-teal-400" />
                </div>
                <div>
                  <div className="font-semibold text-slate-100">{item.display_name || item.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{item.model || item.name}</div>
                </div>
              </div>
            ),
            type: item.sensor_type?.toUpperCase() || '-',
            range: isDefined(item.max_range) ? `${(item.max_range / 1000).toFixed(0)}km` : '-',
            fov: isDefined(item.fov) || isDefined(item.azimuth_fov) ? `${item.fov ?? item.azimuth_fov}°` : '-',
          }
        case 'countermeasures':
          return {
            name: (
              <div className="flex items-center gap-3">
                <div className={`p-1.5 rounded-lg ${theme.iconBg} border border-purple-500/30`}>
                  <Shield className="w-4 h-4 text-purple-400" />
                </div>
                <div>
                  <div className="font-semibold text-slate-100">{item.display_name || item.name}</div>
                  <div className="text-xs text-slate-500 font-mono">{item.model_name || item.name}</div>
                </div>
              </div>
            ),
            type: item.cm_type === 'flare' ? '热焰弹' : item.cm_type === 'chaff' ? '箔条' : item.cm_type || '-',
            cooldown: isDefined(item.cooldown_seconds) ? `${item.cooldown_seconds}s` : '-',
            salvo: isDefined(item.salvo_size) ? `${item.salvo_size}颗` : '-',
            duration: isDefined(item.effective_duration_seconds) ? `${item.effective_duration_seconds}s` : '-',
          }
        default:
          return { name: item.display_name || item.name }
      }
    }

    const columns = getColumns()

    return (
      <motion.div
        key="table"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="bg-slate-800/80 backdrop-blur-sm rounded-xl border border-slate-700/50 shadow-xl overflow-hidden"
      >
        {/* 表格头部 */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-700/50 border-b border-slate-600/50">
              <tr>
                {columns.map((col) => (
                  <th 
                    key={col.key} 
                    className={`${col.width} py-4 px-4 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider`}
                  >
                    {col.label}
                  </th>
                ))}
                <th className="w-24 py-4 px-4 text-center text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  操作
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/50">
              {items.map((item: any, index: number) => {
                const rowData = getRowData(item)
                return (
                  <motion.tr
                    key={item.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.03 }}
                    className="hover:bg-slate-700/30 transition-colors cursor-pointer group"
                    onClick={() => handleView(item)}
                  >
                    {columns.map((col) => (
                      <td key={col.key} className={`${col.width} py-4 px-4 text-slate-300`}>
                        {rowData[col.key as keyof typeof rowData] || '-'}
                      </td>
                    ))}
                    <td className="w-24 py-4 px-4 text-center">
                      <motion.button
                        whileHover={{ scale: 1.1 }}
                        whileTap={{ scale: 0.9 }}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleView(item)
                        }}
                        className="p-2 bg-slate-700/50 hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-400 border border-slate-600/50 hover:border-cyan-500/50 rounded-lg transition-all"
                      >
                        <Eye className="w-4 h-4" />
                      </motion.button>
                    </td>
                  </motion.tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 bg-slate-900 min-h-screen">
      {/* 搜索和筛选栏 */}
      <div className="bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl shadow-cyan-500/5 mb-8 sticky top-4 z-30">
        <div className="p-4">
          <div className="flex flex-col md:flex-row gap-4 justify-between">
            <div className="flex flex-1 gap-4">
              {/* 搜索框 */}
              <div className="relative flex-1 max-w-md group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={`搜索${activeTabConfig.name}...`}
                  className="w-full pl-10 pr-10 py-2.5 border border-slate-600/50 rounded-xl focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 transition-all outline-none bg-slate-900/50 text-slate-200 placeholder:text-slate-500"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>
              
              {/* 筛选按钮 */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all ${
                  showAdvancedFilters || hasActiveFilters
                    ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                    : 'text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                }`}
              >
                <Filter className="w-4 h-4" />
                筛选
                {hasActiveFilters && (
                  <span className="bg-cyan-500 text-slate-900 text-[10px] rounded-full w-5 h-5 flex items-center justify-center font-bold">
                    {[filterGuidanceType, filterSensorType, filterCountry, filterGeneration, filterAirframeType].filter(Boolean).length}
                  </span>
                )}
              </motion.button>
            </div>

            {/* 模型类型切换图标 */}
            <div className="flex items-center gap-1 bg-slate-900/50 p-1.5 rounded-xl border border-slate-600/30">
              {equipmentTabs.map((tab) => {
                const Icon = tab.icon
                const isActive = activeTab === tab.id
                return (
                  <motion.button
                    key={tab.id}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => handleTabChange(tab.id)}
                    className={`p-2 rounded-lg transition-all duration-200 ${
                      isActive
                        ? `${tab.color} drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]`
                        : 'text-slate-500 hover:text-slate-300 hover:bg-slate-700/30'
                    }`}
                    title={tab.name}
                  >
                    <Icon className="w-5 h-5" />
                  </motion.button>
                )
              })}
            </div>
          </div>

          {/* 高级筛选面板 */}
          <AnimatePresence>
            {showAdvancedFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex flex-wrap gap-4">
                    {/* 飞机筛选 */}
                    {activeTab === 'aircraft' && (
                      <div className="min-w-[140px]">
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">构型</label>
                        <select
                          value={filterAirframeType}
                          onChange={(e) => { setFilterAirframeType(e.target.value); setPage(1) }}
                          className="w-full px-3 py-2 border border-slate-600/50 rounded-lg focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm outline-none transition-all bg-slate-900/50 text-slate-200"
                        >
                          <option value="">全部</option>
                          <option value="fixed_wing">固定翼</option>
                          <option value="rotary_wing">旋翼</option>
                        </select>
                      </div>
                    )}
                    
                    {/* 导弹筛选 */}
                    {activeTab === 'missiles' && (
                      <div className="min-w-[180px]">
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">制导类型</label>
                        <select
                          value={filterGuidanceType}
                          onChange={(e) => { setFilterGuidanceType(e.target.value); setPage(1) }}
                          className="w-full px-3 py-2 border border-slate-600/50 rounded-lg focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm outline-none transition-all bg-slate-900/50 text-slate-200"
                        >
                          <option value="">全部类型</option>
                          <option value="IR">红外制导 (IR)</option>
                          <option value="SARH">半主动雷达 (SARH)</option>
                          <option value="ARH">主动雷达 (ARH)</option>
                        </select>
                      </div>
                    )}
                    
                    {/* 传感器筛选 */}
                    {activeTab === 'sensors' && (
                      <div className="min-w-[200px]">
                        <label className="block text-xs font-medium text-slate-400 mb-1.5">传感器类型</label>
                        <select
                          value={filterSensorType}
                          onChange={(e) => { setFilterSensorType(e.target.value); setPage(1) }}
                          className="w-full px-3 py-2 border border-slate-600/50 rounded-lg focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 text-sm outline-none transition-all bg-slate-900/50 text-slate-200"
                        >
                          <option value="">全部类型</option>
                          <option value="irst">IRST（红外搜索跟踪）</option>
                          <option value="rwr">RWR（雷达告警接收机）</option>
                          <option value="maws">MAWS（导弹逼近告警）</option>
                          <option value="eo">EO（光电传感器）</option>
                        </select>
                      </div>
                    )}
                    
                    {/* 清除筛选按钮 */}
                    {hasActiveFilters && (
                      <div className="flex items-end">
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={clearAllFilters}
                          className="px-3 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/30 rounded-lg transition-colors flex items-center gap-1.5"
                        >
                          <XCircle className="w-4 h-4" />
                          清除筛选
                        </motion.button>
                      </div>
                    )}
                  </div>
                  
                  {/* 筛选标签展示 */}
                  {hasActiveFilters && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {filterAirframeType && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded-lg text-xs font-medium">
                          {filterAirframeType === 'rotary_wing' ? '旋翼' : '固定翼'}
                          <button onClick={() => setFilterAirframeType('')} className="hover:text-cyan-300 transition-colors">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                      {filterCountry && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-700/50 text-slate-300 border border-slate-600/30 rounded-lg text-xs font-medium">
                          {filterCountry}
                          <button onClick={() => setFilterCountry('')} className="hover:text-slate-100 transition-colors">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                      {filterGeneration && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-medium">
                          {filterGeneration}代
                          <button onClick={() => setFilterGeneration('')} className="hover:text-emerald-300 transition-colors">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                      {filterGuidanceType && (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                          filterGuidanceType === 'IR' ? 'bg-red-500/20 text-red-400 border-red-500/30' :
                          filterGuidanceType === 'SARH' ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' :
                          'bg-cyan-500/20 text-cyan-400 border-cyan-500/30'
                        }`}>
                          {filterGuidanceType}
                          <button onClick={() => setFilterGuidanceType('')} className="hover:opacity-70 transition-opacity">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                      {filterSensorType && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-lg text-xs font-medium">
                          {filterSensorType.toUpperCase()}
                          <button onClick={() => setFilterSensorType('')} className="hover:text-emerald-300 transition-colors">
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 模型列表内容区域 */}
      <LayoutGroup>
        {isLoading ? (
          <div className="p-16 text-center bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 shadow-xl">
            <Loader2 className="w-10 h-10 animate-spin mx-auto text-cyan-400 mb-4" />
            <p className="text-slate-400">正在加载{activeTabConfig.name}...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-16 text-center bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 border-dashed">
            <div className="flex flex-col items-center">
              {debouncedSearchTerm || hasActiveFilters ? (
                <>
                  <div className="w-16 h-16 bg-slate-700/50 rounded-full flex items-center justify-center mb-4 border border-slate-600/30">
                    <Search className="w-8 h-8 text-slate-500" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 text-slate-200">没有找到匹配的{activeTabConfig.name}</h3>
                  <p className="text-slate-500 max-w-sm mx-auto mb-6">
                    {debouncedSearchTerm && `搜索关键词: "${debouncedSearchTerm}"`}
                    {debouncedSearchTerm && hasActiveFilters && '，'}
                    {hasActiveFilters && '已应用筛选条件'}
                  </p>
                  <div className="flex gap-3">
                    {debouncedSearchTerm && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => setSearchTerm('')}
                        className="px-4 py-2 text-sm text-slate-400 bg-slate-700/50 border border-slate-600/30 rounded-lg hover:bg-slate-700/70 hover:text-slate-200 flex items-center gap-2 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        清除搜索
                      </motion.button>
                    )}
                    {hasActiveFilters && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={clearAllFilters}
                        className="px-4 py-2 text-sm text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 rounded-lg hover:bg-cyan-500/20 flex items-center gap-2 transition-colors"
                      >
                        <Filter className="w-4 h-4" />
                        清除筛选
                      </motion.button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 bg-slate-700/50 rounded-full flex items-center justify-center mb-4 border border-slate-600/30">
                    <Package className="w-8 h-8 text-slate-500" />
                  </div>
                  <h3 className="text-xl font-bold mb-2 text-slate-200">暂无{activeTabConfig.name}</h3>
                  <p className="text-slate-500 max-w-sm mx-auto">仿真代码中未定义此类型的模型</p>
                  <p className="text-sm text-slate-600 mt-2 flex items-center gap-1">
                    <Info className="w-4 h-4" />
                    如需添加，请编辑 <code className="bg-slate-700/50 px-1.5 py-0.5 rounded text-xs border border-slate-600/30">envs/JSBSim/system_configs/</code> 中的配置文件
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 模型计数 */}
            <div className="flex items-center justify-end">
              <span className="text-xs text-slate-500">共 {total} 个{activeTabConfig.name}</span>
            </div>

            <AnimatePresence mode="wait">
              {renderTableView()}
            </AnimatePresence>

            {/* 分页控件 */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-700/50">
                <div className="text-sm text-slate-500">
                  显示 {((page - 1) * pageSize) + 1} 到 {Math.min(page * pageSize, total)} 条，共 {total} 条
                </div>
                <div className="flex items-center gap-2">
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setPage(page - 1)}
                    disabled={page === 1}
                    className="p-2 border border-slate-600/50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-700/50 transition-colors text-slate-400"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </motion.button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                      let pageNum: number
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
                        <motion.button
                          key={pageNum}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setPage(pageNum)}
                          className={`w-9 h-9 rounded-lg text-sm font-medium transition-colors
                            ${page === pageNum 
                              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-[0_0_10px_rgba(6,182,212,0.2)]' 
                              : 'text-slate-400 hover:bg-slate-700/50 border border-transparent'
                            }`}
                        >
                          {pageNum}
                        </motion.button>
                      )
                    })}
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setPage(page + 1)}
                    disabled={page >= totalPages}
                    className="p-2 border border-slate-600/50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-slate-700/50 transition-colors text-slate-400"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </motion.button>
                </div>
              </div>
            )}
          </div>
        )}
      </LayoutGroup>

      {/* 详情模态框 */}
      <AnimatePresence>
        {showDetailModal && detailItem && (
          <EquipmentDetailModal
            item={detailItem}
            onClose={() => {
              setShowDetailModal(false)
              setDetailItem(null)
            }}
            type={activeTab}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
