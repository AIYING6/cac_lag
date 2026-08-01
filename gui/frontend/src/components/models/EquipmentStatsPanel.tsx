import { useState, useRef, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Plane, Rocket, Radar, Radio, Shield, Loader2 } from 'lucide-react'
import equipmentService from '@/services/equipmentService'
import { motion } from 'framer-motion'

interface EquipmentStatsPanelProps {
  activeTab?: string
  onTabClick?: (tabId: string) => void
}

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

// ============================================================
//                        统计卡片组件
// ============================================================

interface StatCardProps {
  title: string
  total: number
  icon: typeof Plane
  color: string
  isLoading?: boolean
  onClick?: () => void
  isActive?: boolean
}

function StatCard({ title, total, icon: Icon, color, isLoading, onClick, isActive }: StatCardProps) {
  const colorMap: Record<string, { ring: string; iconBg: string; border: string; glow: string; text: string }> = {
    blue: {
      ring: 'ring-cyan-500/30',
      iconBg: 'bg-gradient-to-br from-cyan-500 to-cyan-600',
      border: 'border-cyan-500/50',
      glow: 'shadow-cyan-500/20',
      text: 'text-cyan-400',
    },
    red: {
      ring: 'ring-emerald-500/30',
      iconBg: 'bg-gradient-to-br from-emerald-500 to-emerald-600',
      border: 'border-emerald-500/50',
      glow: 'shadow-emerald-500/20',
      text: 'text-emerald-400',
    },
    yellow: {
      ring: 'ring-amber-500/30',
      iconBg: 'bg-gradient-to-br from-amber-500 to-amber-600',
      border: 'border-amber-500/50',
      glow: 'shadow-amber-500/20',
      text: 'text-amber-400',
    },
    green: {
      ring: 'ring-teal-500/30',
      iconBg: 'bg-gradient-to-br from-teal-500 to-teal-600',
      border: 'border-teal-500/50',
      glow: 'shadow-teal-500/20',
      text: 'text-teal-400',
    },
    purple: {
      ring: 'ring-purple-500/30',
      iconBg: 'bg-gradient-to-br from-purple-500 to-purple-600',
      border: 'border-purple-500/50',
      glow: 'shadow-purple-500/20',
      text: 'text-purple-400',
    },
  }

  const colors = colorMap[color] || colorMap.blue

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={`relative bg-slate-800/80 backdrop-blur-sm rounded-xl p-4 border transition-all duration-300 cursor-pointer group overflow-hidden h-full ${
        isActive
          ? `${colors.border} shadow-lg ${colors.glow} ring-1 ${colors.ring}`
          : 'border-slate-700/50 shadow-md hover:shadow-xl hover:border-slate-600/50'
      }`}
      onClick={onClick}
    >
      {/* 顶部发光条 */}
      <div className={`absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r ${colors.iconBg} opacity-60 group-hover:opacity-100 transition-opacity`} />
      
      {/* 角落装饰 */}
      <div className={`absolute top-0 left-0 w-2 h-2 border-l border-t ${colors.border} rounded-tl-sm`} />
      <div className={`absolute top-0 right-0 w-2 h-2 border-r border-t ${colors.border} rounded-tr-sm`} />
      <div className={`absolute bottom-0 left-0 w-2 h-2 border-l border-b ${colors.border} rounded-bl-sm`} />
      <div className={`absolute bottom-0 right-0 w-2 h-2 border-r border-b ${colors.border} rounded-br-sm`} />

      <div className="relative flex items-start gap-3">
        <motion.div
          whileHover={{ rotate: 5 }}
          className={`p-2.5 rounded-lg ${colors.iconBg} text-white shadow-lg flex-shrink-0`}
        >
          <Icon className="w-5 h-5" />
        </motion.div>

        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-slate-400 mb-1">{title}</p>
          {isLoading ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
              <span className="text-xs text-slate-500">加载中...</span>
            </div>
          ) : (
            <p className={`text-2xl font-bold ${isActive ? colors.text : 'text-slate-200'}`}>
              <AnimatedNumber value={total} />
            </p>
          )}
        </div>

        {/* 选中指示器 */}
        {isActive && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${colors.iconBg} shadow-[0_0_6px_currentColor]`}
          />
        )}
      </div>
    </motion.div>
  )
}

// ============================================================
//                        主组件
// ============================================================

export default function EquipmentStatsPanel({ activeTab, onTabClick }: EquipmentStatsPanelProps) {
  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ['sim-models', 'stats'],
    queryFn: () => equipmentService.getSimStats(),
    staleTime: 30000,
  })

  const stats = [
    { title: '飞机模型', total: statsData?.aircraft?.total || 0, icon: Plane, color: 'blue', tabId: 'aircraft' },
    { title: '导弹模型', total: statsData?.missiles?.total || 0, icon: Rocket, color: 'red', tabId: 'missiles' },
    { title: '雷达模型', total: statsData?.radars?.total || 0, icon: Radar, color: 'yellow', tabId: 'radars' },
    { title: '传感器模型', total: statsData?.sensors?.total || 0, icon: Radio, color: 'green', tabId: 'sensors' },
    { title: '干扰弹', total: statsData?.countermeasures?.total || 0, icon: Shield, color: 'purple', tabId: 'countermeasures' },
  ]

  return (
    <div className="mb-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {stats.map((stat, index) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className="h-full"
          >
            <StatCard
              {...stat}
              isLoading={statsLoading}
              onClick={onTabClick ? () => onTabClick(stat.tabId) : undefined}
              isActive={activeTab === stat.tabId}
            />
          </motion.div>
        ))}
      </div>
    </div>
  )
}
