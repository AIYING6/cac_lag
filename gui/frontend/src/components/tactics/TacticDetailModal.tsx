/**
 * 战术详情弹窗组件
 * 显示战术的完整信息、行为树和前置条件
 */
import { useState } from 'react'
import {
  X,
  Copy,
  Download,
  Edit,
  Star,
  TrendingUp,
  Target,
  Info,
  AlertTriangle,
  Zap,
  Fuel,
  Crosshair,
  Users,
  Mountain,
  Gauge,
  Lock,
  Unlock,
  GitBranch,
  Settings,
  FileText,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { type Tactic, TACTIC_TYPE_CONFIG } from '@/services/tacticsService'
import BehaviorTreeView from './BehaviorTreeView'

interface TacticDetailModalProps {
  tactic: Tactic
  isOpen: boolean
  onClose: () => void
  onEdit?: () => void
  onDuplicate?: () => void
  onExport?: () => void
}

type TabType = 'overview' | 'behavior_tree' | 'preconditions'

export function TacticDetailModal({
  tactic,
  isOpen,
  onClose,
  onEdit,
  onDuplicate,
  onExport,
}: TacticDetailModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('overview')
  
  if (!isOpen) return null
  
  const typeConfig = TACTIC_TYPE_CONFIG[tactic.tactic_type]
  
  // 格式化数字
  const formatNumber = (num: number, decimals = 1) => {
    if (num >= 1000) return `${(num / 1000).toFixed(decimals)}k`
    return num.toString()
  }
  
  // 复制战术ID
  const handleCopyId = () => {
    navigator.clipboard.writeText(tactic.tactic_id)
    toast.success('已复制战术ID')
  }
  
  // 前置条件列表
  const preconditionItems = [
    {
      icon: Mountain,
      label: '高度范围',
      value: `${tactic.preconditions.min_altitude} - ${tactic.preconditions.max_altitude} m`,
      description: '战术执行时允许的高度范围',
    },
    {
      icon: Gauge,
      label: '最低速度',
      value: `${tactic.preconditions.min_speed} m/s`,
      description: '执行战术所需的最低速度',
    },
    {
      icon: AlertTriangle,
      label: '最大威胁等级',
      value: tactic.preconditions.max_threat_level.toString(),
      description: '允许执行战术的最大威胁等级',
    },
    {
      icon: Fuel,
      label: '燃油要求',
      value: `${(tactic.preconditions.min_fuel_percent * 100).toFixed(0)}% - ${(tactic.preconditions.max_fuel_percent * 100).toFixed(0)}%`,
      description: '执行战术所需的燃油百分比范围',
    },
    {
      icon: Target,
      label: '最少导弹',
      value: tactic.preconditions.min_missiles.toString(),
      description: '执行战术所需的最少导弹数量',
    },
    {
      icon: Crosshair,
      label: '需要雷达锁定',
      value: tactic.preconditions.requires_radar_lock ? '是' : '否',
      isBoolean: true,
      isTrue: tactic.preconditions.requires_radar_lock,
      description: '是否需要先锁定目标',
    },
    {
      icon: Users,
      label: '需要僚机',
      value: tactic.preconditions.requires_wingman ? '是' : '否',
      isBoolean: true,
      isTrue: tactic.preconditions.requires_wingman,
      description: '是否需要僚机配合',
    },
    {
      icon: Target,
      label: '最大敌机数',
      value: tactic.preconditions.max_enemies.toString(),
      description: '允许执行战术的最大敌机数量',
    },
  ]
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* 背景遮罩 */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* 弹窗内容 */}
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        {/* 顶部渐变 */}
        <div className={`h-2 bg-gradient-to-r ${
          tactic.tactic_type === 'OFFENSIVE' ? 'from-red-400 via-orange-400 to-red-500' :
          tactic.tactic_type === 'DEFENSIVE' ? 'from-blue-400 via-cyan-400 to-blue-500' :
          tactic.tactic_type === 'EVASIVE' ? 'from-yellow-400 via-amber-400 to-yellow-500' :
          tactic.tactic_type === 'COOPERATIVE' ? 'from-purple-400 via-pink-400 to-purple-500' :
          tactic.tactic_type === 'RECONNAISSANCE' ? 'from-cyan-400 via-teal-400 to-cyan-500' :
          tactic.tactic_type === 'AMBUSH' ? 'from-orange-400 via-red-400 to-orange-500' :
          tactic.tactic_type === 'PINCER' ? 'from-pink-400 via-rose-400 to-pink-500' :
          tactic.tactic_type === 'DECOY' ? 'from-amber-400 via-yellow-400 to-amber-500' :
          tactic.tactic_type === 'SUPPORT' ? 'from-green-400 via-emerald-400 to-green-500' :
          'from-gray-400 via-slate-400 to-gray-500'
        }`} />
        
        {/* 头部 */}
        <div className="flex items-start justify-between p-6 border-b border-gray-100">
          <div className="flex items-start gap-4">
            {/* 类型图标 */}
            <div className={`
              w-16 h-16 rounded-2xl flex items-center justify-center text-3xl
              ${typeConfig.bgColor} border-2 ${typeConfig.borderColor}
              shadow-lg
            `}>
              {typeConfig.icon}
            </div>
            
            <div>
              <div className="flex items-center gap-3 mb-1">
                <h2 className="text-2xl font-bold text-gray-900">{tactic.name}</h2>
                {tactic.is_builtin ? (
                  <span className="flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-600 text-xs rounded-full font-medium">
                    <Lock className="w-3 h-3" />
                    内置战术
                  </span>
                ) : (
                  <span className="flex items-center gap-1 px-2.5 py-1 bg-green-50 text-green-600 text-xs rounded-full font-medium">
                    <Unlock className="w-3 h-3" />
                    自定义
                  </span>
                )}
              </div>
              
              <div className="flex items-center gap-3 text-sm">
                <span className={`${typeConfig.color} font-medium`}>
                  {typeConfig.label}战术
                </span>
                <span className="text-gray-400">•</span>
                <button
                  onClick={handleCopyId}
                  className="flex items-center gap-1 text-gray-500 hover:text-blue-600 transition-colors"
                >
                  <code className="text-xs bg-gray-100 px-2 py-0.5 rounded font-mono">
                    {tactic.tactic_id}
                  </code>
                  <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {!tactic.is_builtin && onEdit && (
              <button
                onClick={onEdit}
                className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <Edit className="w-4 h-4" />
                编辑
              </button>
            )}
            {onDuplicate && (
              <button
                onClick={onDuplicate}
                className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <Copy className="w-4 h-4" />
                复制
              </button>
            )}
            {onExport && (
              <button
                onClick={onExport}
                className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                导出
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        
        {/* 标签页 */}
        <div className="flex items-center gap-1 px-6 py-3 border-b border-gray-100 bg-gray-50/50">
          {[
            { id: 'overview', label: '概览', icon: Info },
            { id: 'behavior_tree', label: '行为树', icon: GitBranch },
            { id: 'preconditions', label: '前置条件', icon: Settings },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              className={`
                flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all
                ${activeTab === tab.id
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
                }
              `}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
        
        {/* 内容区域 */}
        <div className="flex-1 overflow-auto">
          {/* 概览标签页 */}
          {activeTab === 'overview' && (
            <div className="p-6 space-y-6">
              {/* 描述 */}
              <div className="bg-gradient-to-br from-gray-50 to-white p-5 rounded-2xl border border-gray-100">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
                  <FileText className="w-4 h-4 text-blue-500" />
                  战术描述
                </h3>
                <p className="text-gray-600 leading-relaxed">
                  {tactic.description || '暂无描述'}
                </p>
              </div>
              
              {/* 统计数据 */}
              <div className="grid grid-cols-4 gap-4">
                <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-5 rounded-2xl border border-green-100">
                  <div className="flex items-center gap-2 text-green-600 mb-2">
                    <TrendingUp className="w-5 h-5" />
                    <span className="text-sm font-medium">成功率</span>
                  </div>
                  <div className="text-3xl font-bold text-green-700">
                    {(tactic.success_rate * 100).toFixed(1)}%
                  </div>
                  <div className="text-xs text-green-600 mt-1">
                    基于 {tactic.outcome_count} 次结果
                  </div>
                </div>
                
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-5 rounded-2xl border border-blue-100">
                  <div className="flex items-center gap-2 text-blue-600 mb-2">
                    <Target className="w-5 h-5" />
                    <span className="text-sm font-medium">使用次数</span>
                  </div>
                  <div className="text-3xl font-bold text-blue-700">
                    {formatNumber(tactic.usage_count)}
                  </div>
                  <div className="text-xs text-blue-600 mt-1">
                    累计执行次数
                  </div>
                </div>
                
                <div className="bg-gradient-to-br from-amber-50 to-orange-50 p-5 rounded-2xl border border-amber-100">
                  <div className="flex items-center gap-2 text-amber-600 mb-2">
                    <Star className="w-5 h-5" />
                    <span className="text-sm font-medium">ELO评分</span>
                  </div>
                  <div className="text-3xl font-bold text-amber-700">
                    {tactic.elo_rating}
                  </div>
                  <div className="text-xs text-amber-600 mt-1">
                    基准分 1000
                  </div>
                </div>
                
                <div className="bg-gradient-to-br from-purple-50 to-pink-50 p-5 rounded-2xl border border-purple-100">
                  <div className="flex items-center gap-2 text-purple-600 mb-2">
                    <Zap className="w-5 h-5" />
                    <span className="text-sm font-medium">平均奖励</span>
                  </div>
                  <div className="text-3xl font-bold text-purple-700">
                    {tactic.average_reward.toFixed(1)}
                  </div>
                  <div className="text-xs text-purple-600 mt-1">
                    每次执行平均
                  </div>
                </div>
              </div>
              
              {/* 适用场景 */}
              <div className="bg-gradient-to-br from-gray-50 to-white p-5 rounded-2xl border border-gray-100">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
                  <Target className="w-4 h-4 text-purple-500" />
                  适用场景
                </h3>
                <div className="flex flex-wrap gap-2">
                  {tactic.applicable_scenarios.length > 0 ? (
                    tactic.applicable_scenarios.map((scenario) => (
                      <span
                        key={scenario}
                        className="px-3 py-1.5 bg-white border border-gray-200 text-gray-700 text-sm rounded-lg font-medium shadow-sm"
                      >
                        {scenario}
                      </span>
                    ))
                  ) : (
                    <span className="text-gray-400 text-sm">未指定适用场景</span>
                  )}
                </div>
              </div>
              
              {/* 类型说明 */}
              <div className={`p-5 rounded-2xl border ${typeConfig.bgColor} ${typeConfig.borderColor}`}>
                <h3 className={`flex items-center gap-2 text-sm font-semibold ${typeConfig.color} mb-2`}>
                  <span className="text-xl">{typeConfig.icon}</span>
                  {typeConfig.label}战术
                </h3>
                <p className="text-gray-600 text-sm">
                  {typeConfig.description}
                </p>
              </div>
            </div>
          )}
          
          {/* 行为树标签页 */}
          {activeTab === 'behavior_tree' && (
            <div className="h-[500px]">
              {tactic.behavior_tree ? (
                <BehaviorTreeView tree={tactic.behavior_tree} />
              ) : (
                <div className="flex items-center justify-center h-full text-gray-400">
                  <div className="text-center">
                    <GitBranch className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>此战术没有关联的行为树</p>
                  </div>
                </div>
              )}
            </div>
          )}
          
          {/* 前置条件标签页 */}
          {activeTab === 'preconditions' && (
            <div className="p-6">
              <div className="grid grid-cols-2 gap-4">
                {preconditionItems.map((item, index) => (
                  <div
                    key={index}
                    className="flex items-start gap-4 p-4 bg-gradient-to-br from-gray-50 to-white rounded-xl border border-gray-100 hover:border-gray-200 hover:shadow-sm transition-all"
                  >
                    <div className={`
                      w-10 h-10 rounded-xl flex items-center justify-center
                      ${item.isBoolean
                        ? item.isTrue
                          ? 'bg-green-100 text-green-600'
                          : 'bg-gray-100 text-gray-400'
                        : 'bg-blue-100 text-blue-600'
                      }
                    `}>
                      <item.icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-700">{item.label}</span>
                        <span className={`
                          text-sm font-bold
                          ${item.isBoolean
                            ? item.isTrue
                              ? 'text-green-600'
                              : 'text-gray-400'
                            : 'text-gray-900'
                          }
                        `}>
                          {item.value}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{item.description}</p>
                    </div>
                  </div>
                ))}
              </div>
              
              {/* 能量优势 */}
              <div className="mt-4 p-4 bg-gradient-to-br from-amber-50 to-orange-50 rounded-xl border border-amber-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                      <Zap className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-sm font-medium text-gray-700">最小能量优势</span>
                      <p className="text-xs text-gray-500">相对敌机的能量优势要求</p>
                    </div>
                  </div>
                  <span className="text-lg font-bold text-amber-700">
                    {tactic.preconditions.min_energy_advantage.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default TacticDetailModal
