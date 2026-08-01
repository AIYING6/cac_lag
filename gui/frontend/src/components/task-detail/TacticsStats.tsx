/**
 * 战术统计组件
 * 展示战术使用频率、胜率、机动统计、武器统计等
 */
import { useQuery } from '@tanstack/react-query'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts'
import {
  Loader2, AlertCircle, Target, Crosshair, Swords,
  Shield, Zap, BarChart3,
} from 'lucide-react'
import { trainingService } from '@/services/trainingService'

interface TacticsStatsProps {
  taskId: number
}

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4', '#F97316']

export default function TacticsStats({ taskId }: TacticsStatsProps) {
  const { data: stats, isLoading, error } = useQuery({
    queryKey: ['tactics-stats', taskId],
    queryFn: () => trainingService.getTacticsStats(taskId),
    enabled: !!taskId,
    staleTime: 30000,
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mr-3" />
        <span className="text-gray-600">加载战术统计...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
        <p className="text-gray-600">加载战术统计失败</p>
      </div>
    )
  }

  if (!stats || stats.total_episodes === 0) {
    return (
      <div className="text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300">
        <Target className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">暂无战术统计数据</p>
        <p className="text-sm text-gray-500 mt-1">需要训练回合中包含战术数据 (extra_data)</p>
      </div>
    )
  }

  const tooltipStyle = {
    backgroundColor: '#1F2937',
    border: '1px solid #374151',
    borderRadius: '8px',
    color: '#F3F4F6',
  }
  const tooltipLabelStyle = { color: '#F9FAFB', fontWeight: 600 }
  const tooltipItemStyle = { color: '#F3F4F6' }

  // 战术使用数据
  const tacticsUsageData = Object.entries(stats.tactics_usage).map(([name, count]) => ({
    name,
    count,
    winRate: (stats.tactics_win_rate[name] || 0) * 100,
  })).sort((a, b) => b.count - a.count)

  // 机动统计数据
  const maneuverData = Object.entries(stats.maneuver_counts).map(([name, count]) => ({
    name,
    count,
  })).sort((a, b) => b.count - a.count).slice(0, 10)

  // 武器统计数据
  const weaponData = Object.entries(stats.weapon_stats).map(([name, data]) => ({
    name,
    ...data,
  }))

  // 阶段统计数据
  const phaseData = Object.entries(stats.phase_stats).map(([name, data]) => ({
    name,
    count: data.count,
    avgReward: data.avg_reward,
    winRate: data.win_rate * 100,
  }))

  const hasData = tacticsUsageData.length > 0 || maneuverData.length > 0 ||
    weaponData.length > 0 || phaseData.length > 0

  if (!hasData) {
    return (
      <div className="text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300">
        <Target className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">暂无战术统计数据</p>
        <p className="text-sm text-gray-500 mt-1">
          训练回合的 extra_data 中需包含 tactic_name、maneuvers、weapon_stats 等字段
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* 摘要统计 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 border border-blue-200">
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <BarChart3 className="w-4 h-4" />
            <p className="text-xs font-medium">总回合数</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.total_episodes}</p>
        </div>
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-4 border border-green-200">
          <div className="flex items-center gap-2 text-green-600 mb-2">
            <Target className="w-4 h-4" />
            <p className="text-xs font-medium">战术种类</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{tacticsUsageData.length}</p>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-4 border border-orange-200">
          <div className="flex items-center gap-2 text-orange-600 mb-2">
            <Crosshair className="w-4 h-4" />
            <p className="text-xs font-medium">机动类型</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{maneuverData.length}</p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 border border-purple-200">
          <div className="flex items-center gap-2 text-purple-600 mb-2">
            <Swords className="w-4 h-4" />
            <p className="text-xs font-medium">武器类型</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{weaponData.length}</p>
        </div>
      </div>

      {/* 战术使用频率和胜率 */}
      {tacticsUsageData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-blue-600" />
            战术使用频率与胜率
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 饼图 */}
            <div>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={tacticsUsageData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="count"
                    nameKey="name"
                  >
                    {tacticsUsageData.map((_, idx) => (
                      <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                    wrapperStyle={{ outline: 'none' }}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            {/* 胜率条形图 */}
            <div>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tacticsUsageData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis type="number" domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                    wrapperStyle={{ outline: 'none' }}
                    formatter={(v: number) => [`${v.toFixed(1)}%`, '胜率']}
                  />
                  <Bar dataKey="winRate" fill="#10B981" radius={[0, 4, 4, 0]} name="胜率" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 机动统计 */}
      {maneuverData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Zap className="w-5 h-5 text-orange-600" />
            机动统计 (Top 10)
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={maneuverData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="name" tick={{ fill: '#6B7280', fontSize: 11 }} angle={-20} textAnchor="end" height={60} />
              <YAxis tick={{ fill: '#6B7280', fontSize: 12 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={tooltipLabelStyle}
                itemStyle={tooltipItemStyle}
                wrapperStyle={{ outline: 'none' }}
              />
              <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} name="使用次数" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 武器统计 */}
      {weaponData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-red-600" />
            武器统计
          </h3>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">武器类型</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">发射次数</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">命中次数</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">击杀数</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase">命中率</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {weaponData.map((weapon) => (
                  <tr key={weapon.name} className="hover:bg-gray-50">
                    <td className="px-6 py-3 text-sm font-medium text-gray-900">{weapon.name}</td>
                    <td className="px-6 py-3 text-sm text-gray-700">{weapon.fired}</td>
                    <td className="px-6 py-3 text-sm text-gray-700">{weapon.hit}</td>
                    <td className="px-6 py-3 text-sm text-gray-700">{weapon.kills}</td>
                    <td className="px-6 py-3 text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-16 bg-gray-200 rounded-full h-2 overflow-hidden">
                          <div
                            className="h-full bg-green-500 rounded-full"
                            style={{ width: `${(weapon.hit_rate || 0) * 100}%` }}
                          />
                        </div>
                        <span className="text-gray-700 font-medium">
                          {((weapon.hit_rate || 0) * 100).toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 战斗阶段统计 */}
      {phaseData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Crosshair className="w-5 h-5 text-indigo-600" />
            战斗阶段统计
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {phaseData.map((phase, idx) => (
              <div
                key={phase.name}
                className="p-4 rounded-xl border border-gray-200 bg-gradient-to-br from-white to-gray-50"
              >
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[idx % COLORS.length] }} />
                  <h4 className="font-semibold text-gray-900 text-sm">{phase.name}</h4>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-gray-500">次数</p>
                    <p className="font-bold text-gray-900">{phase.count}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">平均奖励</p>
                    <p className="font-bold text-gray-900">{phase.avgReward}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">胜率</p>
                    <p className={`font-bold ${phase.winRate >= 50 ? 'text-green-700' : 'text-red-600'}`}>
                      {phase.winRate.toFixed(1)}%
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
