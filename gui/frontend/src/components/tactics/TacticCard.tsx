/**
 * 战术卡片组件
 * 显示战术的基本信息、统计数据和操作按钮
 */
import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  MoreVertical,
  Edit,
  Copy,
  Trash2,
  Download,
  Eye,
  ChevronRight,
  Lock,
  Rocket,
  CircleOff,
} from 'lucide-react'
import { type Tactic, TACTIC_TYPE_CONFIG } from '@/services/tacticsService'

interface TacticCardProps {
  tactic: Tactic
  isSelected?: boolean
  isCompact?: boolean
  onSelect?: () => void
  onView?: () => void
  onEdit?: () => void
  onDuplicate?: () => void
  onDelete?: () => void
  onExport?: () => void
  onDeploy?: (deployed: boolean) => void
}

export function TacticCard({
  tactic,
  isSelected = false,
  isCompact = false,
  onSelect,
  onView,
  onEdit,
  onDuplicate,
  onDelete,
  onExport,
  onDeploy,
}: TacticCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  
  const typeConfig = TACTIC_TYPE_CONFIG[tactic.tactic_type]
  
  // 点击外部关闭菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false)
      }
    }
    
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMenu])
  
  // 格式化成功率
  const formatSuccessRate = (rate: number) => `${(rate * 100).toFixed(1)}%`
  
  // 格式化使用次数
  const formatUsageCount = (count: number) => {
    if (count >= 1000) return `${(count / 1000).toFixed(1)}k`
    return count.toString()
  }
  
  // 紧凑模式
  if (isCompact) {
    return (
      <div
        onClick={onSelect}
        className={`
          group flex items-center gap-3 p-3 rounded-xl cursor-pointer
          transition-all duration-200 border
          ${isSelected 
            ? 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-300 shadow-md' 
            : 'bg-white border-gray-100 hover:border-gray-200 hover:shadow-sm'
          }
        `}
      >
        {/* 类型图标 */}
        <div className={`
          w-10 h-10 rounded-lg flex items-center justify-center text-xl
          ${typeConfig.bgColor} transition-transform group-hover:scale-110
        `}>
          {typeConfig.icon}
        </div>
        
        {/* 信息 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-900 truncate">{tactic.name}</span>
            {tactic.is_builtin && (
              <Lock className="w-3 h-3 text-gray-400 flex-shrink-0" />
            )}
          </div>
          <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
            <span className={`${typeConfig.color}`}>{typeConfig.label}</span>
            <span>成功率 {formatSuccessRate(tactic.success_rate)}</span>
          </div>
        </div>
        
        {/* 操作 */}
        <button
          onClick={(e) => {
            e.stopPropagation()
            onView?.()
          }}
          className="opacity-0 group-hover:opacity-100 p-2 rounded-lg hover:bg-white/80 text-gray-400 hover:text-blue-600 transition-all"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    )
  }
  
  // 标准卡片模式
  const gradientMap: Record<string, string> = {
    OFFENSIVE: 'from-red-500 to-orange-500',
    DEFENSIVE: 'from-blue-500 to-cyan-500',
    EVASIVE: 'from-yellow-500 to-amber-500',
    COOPERATIVE: 'from-purple-500 to-pink-500',
    RECONNAISSANCE: 'from-cyan-500 to-teal-500',
    AMBUSH: 'from-orange-500 to-red-500',
    PINCER: 'from-pink-500 to-rose-500',
    DECOY: 'from-amber-500 to-yellow-500',
    SUPPORT: 'from-green-500 to-emerald-500',
  }
  const gradient = gradientMap[tactic.tactic_type] || 'from-gray-400 to-slate-400'

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      onClick={onSelect}
      className={`
        group relative bg-white rounded-2xl border overflow-hidden cursor-pointer
        transition-all duration-300 hover:shadow-xl
        ${isSelected 
          ? 'border-blue-300 shadow-lg ring-2 ring-blue-100' 
          : 'border-gray-100 hover:border-blue-100'
        }
      `}
    >
      {/* 顶部色线 */}
      <div className={`h-1 bg-gradient-to-r ${gradient} opacity-50 group-hover:opacity-100 transition-opacity duration-300`} />

      <div className="p-4">
        {/* 图标 + 名称 + 标签 + 菜单 */}
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0 ${typeConfig.bgColor} transition-transform group-hover:scale-110 group-hover:rotate-3`}>
              {typeConfig.icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-bold text-gray-900 text-[15px] truncate group-hover:text-blue-600 transition-colors">{tactic.name}</h3>
                <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-md ring-1 ring-inset ${
                  tactic.is_builtin ? 'bg-gray-50 text-gray-400 ring-gray-200/60' : 'bg-green-50 text-green-600 ring-green-500/20'
                }`}>
                  {tactic.is_builtin ? '内置' : '自定义'}
                </span>
                {!tactic.is_builtin && tactic.deployed && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md ring-1 ring-inset bg-violet-50 text-violet-600 ring-violet-500/20 flex items-center gap-0.5">
                    <Rocket className="w-2.5 h-2.5" /> 已部署
                  </span>
                )}
              </div>
              <span className={`text-xs ${typeConfig.color} font-medium`}>{typeConfig.label}战术</span>
            </div>
          </div>

          {/* 菜单 */}
          <div className="relative flex-shrink-0" ref={menuRef}>
            <button
              onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu) }}
              className={`p-1 rounded-md transition-all duration-150 ${showMenu ? 'bg-gray-100 text-gray-600' : 'opacity-0 group-hover:opacity-100 hover:bg-gray-100 text-gray-400'}`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {showMenu && (
              <div className="absolute right-0 top-7 z-30 w-40 bg-white rounded-xl shadow-xl border border-gray-100 py-1 text-sm">
                <MenuBtn icon={Eye} label="查看详情" onClick={() => { setShowMenu(false); onView?.() }} />
                {!tactic.is_builtin && <MenuBtn icon={Edit} label="编辑" onClick={() => { setShowMenu(false); onEdit?.() }} />}
                <MenuBtn icon={Copy} label="复制" onClick={() => { setShowMenu(false); onDuplicate?.() }} />
                <MenuBtn icon={Download} label="导出" onClick={() => { setShowMenu(false); onExport?.() }} />
                {!tactic.is_builtin && onDeploy && (
                  <MenuBtn
                    icon={tactic.deployed ? CircleOff : Rocket}
                    label={tactic.deployed ? '取消部署' : '部署到训练'}
                    onClick={() => { setShowMenu(false); onDeploy?.(!tactic.deployed) }}
                  />
                )}
                {!tactic.is_builtin && (
                  <>
                    <div className="my-1 mx-2 border-t border-gray-100" />
                    <MenuBtn icon={Trash2} label="删除" danger onClick={() => { setShowMenu(false); onDelete?.() }} />
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 描述 */}
        <p className="text-xs text-gray-500 mb-3 line-clamp-1">{tactic.description || '暂无描述'}</p>

        {/* 统计 */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="text-center py-2 bg-gray-50/80 rounded-lg">
            <div className="text-sm font-bold text-emerald-600">{formatSuccessRate(tactic.success_rate)}</div>
            <div className="text-[9px] text-gray-400 font-medium mt-0.5">成功率</div>
          </div>
          <div className="text-center py-2 bg-gray-50/80 rounded-lg">
            <div className="text-sm font-bold text-blue-600">{formatUsageCount(tactic.usage_count)}</div>
            <div className="text-[9px] text-gray-400 font-medium mt-0.5">使用次数</div>
          </div>
          <div className="text-center py-2 bg-gray-50/80 rounded-lg">
            <div className="text-sm font-bold text-amber-600">{tactic.elo_rating}</div>
            <div className="text-[9px] text-gray-400 font-medium mt-0.5">ELO评分</div>
          </div>
        </div>

        {/* 适用场景 */}
        {tactic.applicable_scenarios.length > 0 && (
          <div className="flex flex-wrap gap-1 mb-3">
            {tactic.applicable_scenarios.slice(0, 3).map((s) => (
              <span key={s} className="px-2 py-0.5 bg-gray-50 text-gray-500 text-[10px] rounded-md font-medium ring-1 ring-inset ring-gray-200/60">{s}</span>
            ))}
            {tactic.applicable_scenarios.length > 3 && (
              <span className="px-2 py-0.5 text-gray-400 text-[10px]">+{tactic.applicable_scenarios.length - 3}</span>
            )}
          </div>
        )}

        {/* 底部 */}
        <div className="flex items-center justify-between pt-3 border-t border-gray-100">
          <div className="flex items-center gap-1">
            <button onClick={(e) => { e.stopPropagation(); onView?.() }} className="px-2.5 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 rounded-md flex items-center gap-1 transition-colors">
              <Eye className="w-3 h-3" /> 详情
            </button>
            {!tactic.is_builtin && (
              <button onClick={(e) => { e.stopPropagation(); onEdit?.() }} className="px-2.5 py-1 text-[11px] font-medium text-gray-500 hover:bg-gray-50 rounded-md flex items-center gap-1 transition-colors">
                <Edit className="w-3 h-3" /> 编辑
              </button>
            )}
            {!tactic.is_builtin && onDeploy && (
              <button
                onClick={(e) => { e.stopPropagation(); onDeploy?.(!tactic.deployed) }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 transition-colors ${
                  tactic.deployed
                    ? 'text-violet-600 hover:bg-violet-50'
                    : 'text-gray-500 hover:bg-gray-50'
                }`}
              >
                {tactic.deployed ? <CircleOff className="w-3 h-3" /> : <Rocket className="w-3 h-3" />}
                {tactic.deployed ? '取消部署' : '部署'}
              </button>
            )}
          </div>
          <span className="text-[10px] text-gray-300 font-mono">{tactic.tactic_type}</span>
        </div>
      </div>

      {/* 选中指示器 */}
      {isSelected && (
        <div className="absolute top-3 right-10 w-5 h-5 bg-blue-500 rounded-full flex items-center justify-center shadow-md">
          <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}
    </motion.div>
  )
}

function MenuBtn({ icon: Icon, label, onClick, danger }: {
  icon: any; label: string; onClick: () => void; danger?: boolean
}) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick() }}
      className={`w-full px-3 py-1.5 text-left flex items-center gap-2 transition-colors ${
        danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-50'
      }`}
    >
      <Icon className={`w-3.5 h-3.5 ${danger ? 'text-red-400' : 'text-gray-400'}`} />
      <span className="text-xs">{label}</span>
    </button>
  )
}

export default TacticCard
