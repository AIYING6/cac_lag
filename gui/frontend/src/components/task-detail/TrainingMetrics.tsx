import { useMemo, useState } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity, AlertCircle, BarChart3, TrendingUp } from 'lucide-react'
import { trainingService } from '@/services/trainingService'
import type { TrainingEpisode, TrainingEpisodeResult } from '@/types'

interface TrainingMetricsProps {
  taskId: number
  taskStatus?: string
}

type TimeRange = 'all' | 'last100' | 'last500'
type SmoothingWindow = 5 | 10 | 20

interface EpochMetricsViewData {
  rewardData: Array<{ epoch: number; reward: number; ma: number }>
  actorLossData: Array<{ epoch: number; actor_loss: number }>
  criticLossData: Array<{ epoch: number; critic_loss: number }>
  sampleCount: number
}

interface EpisodeRewardViewData {
  rewardData: Array<{ episode: number; reward: number; ma: number }>
  sampleCount: number
}

const average = (values: number[]): number => {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

const movingAverageAt = (values: number[], index: number, window: number): number => {
  const start = Math.max(0, index - window + 1)
  const slice = values.slice(start, index + 1)
  return average(slice)
}

const toFiniteNumber = (value: number | null | undefined): number | null => {
  if (value == null) return null
  return Number.isFinite(value) ? value : null
}

const getSortedByRange = <T extends { episode_num: number }>(items: T[], timeRange: TimeRange): T[] => {
  let sorted = [...items].sort((a, b) => a.episode_num - b.episode_num)
  if (timeRange === 'last100') {
    sorted = sorted.slice(-100)
  } else if (timeRange === 'last500') {
    sorted = sorted.slice(-500)
  }
  return sorted
}

type IconComponent = ComponentType<{ className?: string }>

function MetricCard({ title, icon: Icon, children }: { title: string; icon: IconComponent; children: ReactNode }) {
  return (
    <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <Icon className="w-5 h-5 text-blue-600" />
        {title}
      </h3>
      {children}
    </div>
  )
}

function ChartStatus({
  title,
  description,
  icon: Icon = BarChart3,
  height = 300,
  iconClassName,
}: {
  title: string
  description?: string
  icon?: IconComponent
  height?: number
  iconClassName?: string
}) {
  return (
    <div
      className="flex flex-col items-center justify-center text-center bg-gray-50 rounded-xl border-2 border-dashed border-gray-300"
      style={{ height }}
    >
      <Icon className={iconClassName ?? 'w-12 h-12 text-gray-400 mb-3'} />
      <p className="text-gray-600 font-medium">{title}</p>
      {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
    </div>
  )
}

export default function TrainingMetrics({ taskId, taskStatus }: TrainingMetricsProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('all')
  const [smoothingWindow, setSmoothingWindow] = useState<SmoothingWindow>(10)

  const { data: episodes, isLoading, error } = useQuery({
    queryKey: ['episodes', taskId, 'metrics'],
    queryFn: () => trainingService.getEpisodes(taskId, { skip: 0, limit: 2000 }),
    enabled: taskId > 0,
    refetchInterval: taskStatus === 'running' || taskStatus === 'starting' ? 5000 : false,
  })

  const { data: episodeResults, isLoading: isEpisodeResultsLoading, error: episodeResultsError } = useQuery({
    queryKey: ['episode-results', taskId, 'metrics'],
    queryFn: () => trainingService.getEpisodeResults(taskId, { skip: 0, limit: 2000 }),
    enabled: taskId > 0,
    refetchInterval: taskStatus === 'running' || taskStatus === 'starting' ? 5000 : false,
  })

  const epochMetricsData = useMemo<EpochMetricsViewData>(() => {
    if (!episodes || episodes.length === 0) {
      return {
        rewardData: [],
        actorLossData: [],
        criticLossData: [],
        sampleCount: 0,
      }
    }

    const sorted = getSortedByRange<TrainingEpisode>(episodes, timeRange)
    const rewardValues = sorted.map((episode) => episode.reward ?? 0)

    const rewardData = sorted.map((episode, index) => ({
      epoch: episode.episode_num,
      reward: episode.reward ?? 0,
      ma: movingAverageAt(rewardValues, index, smoothingWindow),
    }))

    const actorLossData = sorted
      .map((episode) => ({
        epoch: episode.episode_num,
        actor_loss: toFiniteNumber(episode.actor_loss),
      }))
      .filter((episode): episode is { epoch: number; actor_loss: number } => episode.actor_loss != null)

    const criticLossData = sorted
      .map((episode) => ({
        epoch: episode.episode_num,
        critic_loss: toFiniteNumber(episode.critic_loss),
      }))
      .filter((episode): episode is { epoch: number; critic_loss: number } => episode.critic_loss != null)

    return {
      rewardData,
      actorLossData,
      criticLossData,
      sampleCount: sorted.length,
    }
  }, [episodes, timeRange, smoothingWindow])

  const episodeRewardData = useMemo<EpisodeRewardViewData>(() => {
    if (!episodeResults || episodeResults.length === 0) {
      return { rewardData: [], sampleCount: 0 }
    }

    const sorted = getSortedByRange<TrainingEpisodeResult>(episodeResults, timeRange)
    const rewardValues = sorted.map((episode) => episode.reward)

    return {
      rewardData: sorted.map((episode, index) => ({
        episode: episode.episode_num,
        reward: episode.reward,
        ma: movingAverageAt(rewardValues, index, smoothingWindow),
      })),
      sampleCount: sorted.length,
    }
  }, [episodeResults, timeRange, smoothingWindow])

  if (isLoading && isEpisodeResultsLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Activity className="w-8 h-8 animate-spin text-blue-600 mr-3" />
        <span className="text-gray-600">加载训练指标...</span>
      </div>
    )
  }

  if ((!episodes && error) && (!episodeResults && episodeResultsError)) {
    return (
      <div className="text-center py-16">
        <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
        <p className="text-gray-600">加载训练指标失败</p>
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

  let episodeRewardBody: ReactNode
  if (isEpisodeResultsLoading && !episodeResults) {
    episodeRewardBody = <ChartStatus title="加载中..." icon={Activity} iconClassName="w-8 h-8 text-blue-600 animate-spin mb-3" />
  } else if (episodeResultsError && !episodeResults) {
    episodeRewardBody = <ChartStatus title="Episode Reward 数据加载失败" icon={AlertCircle} iconClassName="w-10 h-10 text-red-400 mb-3" />
  } else if (episodeRewardData.rewardData.length > 0) {
    episodeRewardBody = (
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={episodeRewardData.rewardData}>
          <defs>
            <linearGradient id="episodeRewardGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="episode" stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
          <YAxis stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={tooltipLabelStyle}
            itemStyle={tooltipItemStyle}
            wrapperStyle={{ outline: 'none' }}
            formatter={(value: number | string, name: string) => {
              const numeric = typeof value === 'number' ? value : Number(value)
              return Number.isFinite(numeric) ? [numeric.toFixed(2), name] : ['-', name]
            }}
          />
          <Legend />
          <ReferenceLine y={0} stroke="#9CA3AF" strokeDasharray="3 3" />
          <Area type="monotone" dataKey="reward" stroke="#3B82F6" strokeWidth={1.5} fillOpacity={1} fill="url(#episodeRewardGrad)" name="Reward" />
          <Line type="monotone" dataKey="ma" stroke="#F97316" strokeWidth={2} dot={false} name={`MA(${smoothingWindow})`} />
        </AreaChart>
      </ResponsiveContainer>
    )
  } else {
    episodeRewardBody = <ChartStatus title="暂无 Episode Reward 数据" description="训练开始后将显示" />
  }

  let epochRewardBody: ReactNode
  if (isLoading && !episodes) {
    epochRewardBody = <ChartStatus title="加载中..." icon={Activity} iconClassName="w-8 h-8 text-blue-600 animate-spin mb-3" />
  } else if (error && !episodes) {
    epochRewardBody = <ChartStatus title="训练指标加载失败" icon={AlertCircle} iconClassName="w-10 h-10 text-red-400 mb-3" />
  } else if (epochMetricsData.rewardData.length > 0) {
    epochRewardBody = (
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={epochMetricsData.rewardData}>
          <defs>
            <linearGradient id="epochRewardGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="epoch" stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
          <YAxis stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
          <Tooltip
            contentStyle={tooltipStyle}
            labelStyle={tooltipLabelStyle}
            itemStyle={tooltipItemStyle}
            wrapperStyle={{ outline: 'none' }}
            formatter={(value: number | string, name: string) => {
              const numeric = typeof value === 'number' ? value : Number(value)
              return Number.isFinite(numeric) ? [numeric.toFixed(2), name] : ['-', name]
            }}
          />
          <Legend />
          <ReferenceLine y={0} stroke="#9CA3AF" strokeDasharray="3 3" />
          <Area type="monotone" dataKey="reward" stroke="#3B82F6" strokeWidth={1.5} fillOpacity={1} fill="url(#epochRewardGrad)" name="Reward" />
          <Line type="monotone" dataKey="ma" stroke="#F97316" strokeWidth={2} dot={false} name={`MA(${smoothingWindow})`} />
        </AreaChart>
      </ResponsiveContainer>
    )
  } else {
    epochRewardBody = <ChartStatus title="暂无训练指标数据" description="训练开始后将显示指标图表" />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">数据范围:</span>
            <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
              {([
                { value: 'all', label: '全部' },
                { value: 'last500', label: '最近500' },
                { value: 'last100', label: '最近100' },
              ] as Array<{ value: TimeRange; label: string }>).map((option) => (
                <button
                  key={option.value}
                  onClick={() => setTimeRange(option.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    timeRange === option.value ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-500">平滑窗口:</span>
            <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
              {([5, 10, 20] as SmoothingWindow[]).map((value) => (
                <button
                  key={value}
                  onClick={() => setSmoothingWindow(value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    smoothingWindow === value ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  MA{value}
                </button>
              ))}
            </div>
          </div>
        </div>

        <span className="text-xs text-gray-400">
          Epoch 样本 {epochMetricsData.sampleCount}/{episodes?.length ?? 0} · Episode 样本 {episodeRewardData.sampleCount}/{episodeResults?.length ?? 0}
        </span>
      </div>

      <MetricCard title="Episode Reward" icon={TrendingUp}>
        {episodeRewardBody}
      </MetricCard>

      <MetricCard title="Avg Episode Reward (Epoch)" icon={TrendingUp}>
        {epochRewardBody}
      </MetricCard>

      {epochMetricsData.actorLossData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-600" />
            Actor Loss
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={epochMetricsData.actorLossData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="epoch" stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
              <YAxis stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={tooltipLabelStyle}
                itemStyle={tooltipItemStyle}
                wrapperStyle={{ outline: 'none' }}
                formatter={(value: number | string) => {
                  const numeric = typeof value === 'number' ? value : Number(value)
                  return Number.isFinite(numeric) ? [numeric.toFixed(4), 'Actor Loss'] : ['-', 'Actor Loss']
                }}
              />
              <Line type="monotone" dataKey="actor_loss" stroke="#F97316" strokeWidth={2} dot={false} name="Actor Loss" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {epochMetricsData.criticLossData.length > 0 && (
        <div className="bg-white rounded-xl p-6 border border-gray-200 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600" />
            Critic Loss
          </h3>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={epochMetricsData.criticLossData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="epoch" stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
              <YAxis stroke="#6B7280" tick={{ fill: '#6B7280', fontSize: 12 }} />
              <Tooltip
                contentStyle={tooltipStyle}
                labelStyle={tooltipLabelStyle}
                itemStyle={tooltipItemStyle}
                wrapperStyle={{ outline: 'none' }}
                formatter={(value: number | string) => {
                  const numeric = typeof value === 'number' ? value : Number(value)
                  return Number.isFinite(numeric) ? [numeric.toFixed(4), 'Critic Loss'] : ['-', 'Critic Loss']
                }}
              />
              <Line type="monotone" dataKey="critic_loss" stroke="#10B981" strokeWidth={2} dot={false} name="Critic Loss" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

    </div>
  )
}
