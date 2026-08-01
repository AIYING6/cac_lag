/**
 * 战场统计组件
 * 展示胜负统计、交换比、ELO曲线、奖励/长度分布等
 */
import { useQuery } from '@tanstack/react-query'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend,
  AreaChart, Area, Line,
} from 'recharts'
import {
  Loader2, AlertCircle, Shield, Trophy, Target, TrendingUp,
  Crosshair, Activity, Gauge,
} from 'lucide-react'
import { trainingService } from '@/services/trainingService'

interface BattleStatsProps {
  taskId: number
}

const PIE_COLORS = ['#22C55E', '#EF4444', '#9CA3AF']

export default function BattleStats({ taskId }: BattleStatsProps) {
  const { data: stats, isLoading, error } = useQuery({
    queryKey: ['battle-stats', taskId],
    queryFn: () => trainingService.getBattleStats(taskId),
    enabled: !!taskId,
    staleTime: 30000,
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mr-3" />
        <span className="text-gray-600">加载战场统计...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
        <p className="text-gray-600">加载战场统计失败</p>
      </div>
    )
  }

  if (!stats || stats.total_episodes === 0) {
    return (
      <div className="text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300">
        <Shield className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <p className="text-gray-600 font-medium">暂无战场统计数据</p>
        <p className="text-sm text-gray-500 mt-1">训练开始后将自动生成战场统计</p>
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

  // 胜负分布
  const winLossData = [
    { name: '胜', value: stats.wins, color: PIE_COLORS[0] },
    { name: '负', value: stats.losses, color: PIE_COLORS[1] },
    ...(stats.draws > 0 ? [{ name: '平', value: stats.draws, color: PIE_COLORS[2] }] : []),
  ].filter(d => d.value > 0)

  // 奖励分布
  const rewardDistData = Object.entries(stats.reward_distribution).map(([range, count]) => ({
    range,
    count,
  }))

  // 回合长度分布
  const lengthDistData = Object.entries(stats.length_distribution).map(([range, count]) => ({
    range,
    count,
  }))

  // 阶段胜率数据
  const phaseWinRateData = stats.phase_win_rates.map(p => ({
    range: `${p.start}-${p.end}`,
    winRate: p.win_rate * 100,
    avgReward: p.avg_reward,
  }))

  return (
    <div className="space-y-6">
      {/* 核心指标 */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-4 border border-green-200">
          <div className="flex items-center gap-2 text-green-600 mb-2">
            <Trophy className="w-4 h-4" />
            <p className="text-xs font-medium">胜率</p>
          </div>
          <p className={`text-2xl font-bold ${stats.win_rate >= 0.5 ? 'text-green-700' : 'text-red-600'}`}>
            {(stats.win_rate * 100).toFixed(1)}%
          </p>
          <p className="text-[10px] text-green-600 mt-1">{stats.wins}胜 / {stats.losses}负</p>
        </div>
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-4 border border-blue-200">
          <div className="flex items-center gap-2 text-blue-600 mb-2">
            <Activity className="w-4 h-4" />
            <p className="text-xs font-medium">总回合</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.total_episodes}</p>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-4 border border-orange-200">
          <div className="flex items-center gap-2 text-orange-600 mb-2">
            <Crosshair className="w-4 h-4" />
            <p className="text-xs font-medium">交换比</p>
          </div>
          <p className={`text-2xl font-bold ${stats.exchange_ratio >= 1 ? 'text-green-700' : 'text-red-600'}`}>
            {stats.exchange_ratio.toFixed(2)}
          </p>
          <p className="text-[10px] text-orange-600 mt-1">{stats.exchange_ratio >= 1 ? '优势' : '劣势'}</p>
        </div>
        <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 rounded-xl p-4 border border-cyan-200">
          <div className="flex items-center gap-2 text-cyan-600 mb-2">
            <Shield className="w-4 h-4" />
            <p className="text-xs font-medium">存活率</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{(stats.survival_rate * 100).toFixed(1)}%</p>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-4 border border-purple-200">
          <div className="flex items-center gap-2 text-purple-600 mb-2">
            <Target className="w-4 h-4" />
            <p className="text-xs font-medium">首发命中率</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{(stats.first_shot_kill_rate * 100).toFixed(1)}%</p>
        </div>
        <div className="bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-xl p-4 border border-indigo-200">
          <div className="flex items-center gap-2 text-indigo-600 mb-2">
            <Gauge className="w-4 h-4" />
            <p className="text-xs font-medium">平局</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{stats.draws}</p>
        </div>
      </div>

      {/* 胜负分布 + 阶段胜率 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 胜负饼图 */}
        {winLossData.length > 0 && (
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-green-600" />
              胜负分布
            </h3>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={winLossData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                  nameKey="name"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {winLossData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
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
        )}

        {/* 阶段胜率曲线 */}
        {phaseWinRateData.length > 1 && (
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-blue-600" />
              阶段胜率变化
              <span className="text-xs text-gray-400 font-normal">(每50回合)</span>
            </h3>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={phaseWinRateData}>
                <defs>
                  <linearGradient id="winRatePhaseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="range" tick={{ fill: '#6B7280', fontSize: 11 }} />
                <YAxis yAxisId="left" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fill: '#10B981', fontSize: 12 }} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#F97316', fontSize: 12 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  wrapperStyle={{ outline: 'none' }}
                  formatter={(v: number, name: string) => [
                    name === 'winRate' ? `${v.toFixed(1)}%` : v.toFixed(2),
                    name === 'winRate' ? '胜率' : '平均奖励',
                  ]}
                />
                <Area type="monotone" dataKey="winRate" stroke="#10B981" strokeWidth={2} fillOpacity={1} fill="url(#winRatePhaseGrad)" name="winRate" yAxisId="left" />
                <Line type="monotone" dataKey="avgReward" stroke="#F97316" strokeWidth={2} dot={false} name="avgReward" yAxisId="right" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ELO 曲线 */}
      {stats.elo_history.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-indigo-600" />
            ELO 评分变化
          </h3>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={stats.elo_history}>
              <defs>
                <linearGradient id="eloGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366F1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="episode" tick={{ fill: '#6B7280', fontSize: 12 }} label={{ value: '回合', position: 'insideBottom', offset: -5 }} />
              <YAxis tick={{ fill: '#6B7280', fontSize: 12 }} label={{ value: 'ELO', angle: -90, position: 'insideLeft' }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={tooltipLabelStyle}
                itemStyle={tooltipItemStyle}
                wrapperStyle={{ outline: 'none' }}
              />
              <Area type="monotone" dataKey="elo" stroke="#6366F1" strokeWidth={2} fillOpacity={1} fill="url(#eloGrad)" name="ELO评分" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* 分布图表 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 奖励分布 */}
        {rewardDistData.length > 0 && (
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5 text-orange-600" />
              奖励分布
            </h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={rewardDistData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="range" tick={{ fill: '#6B7280', fontSize: 11 }} />
                <YAxis tick={{ fill: '#6B7280', fontSize: 12 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  wrapperStyle={{ outline: 'none' }}
                />
                <Bar dataKey="count" fill="#F59E0B" radius={[4, 4, 0, 0]} name="回合数" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* 回合长度分布 */}
        {lengthDistData.length > 0 && (
          <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Gauge className="w-5 h-5 text-cyan-600" />
              回合长度分布
            </h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={lengthDistData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="range" tick={{ fill: '#6B7280', fontSize: 11 }} />
                <YAxis tick={{ fill: '#6B7280', fontSize: 12 }} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                  wrapperStyle={{ outline: 'none' }}
                />
                <Bar dataKey="count" fill="#06B6D4" radius={[4, 4, 0, 0]} name="回合数" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  )
}
