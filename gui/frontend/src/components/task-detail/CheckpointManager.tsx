/**
 * 检查点管理组件
 * 支持查看列表、下载、手动扫描
 */
import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Star, HardDrive, Loader2, FolderSearch } from 'lucide-react'
import toast from 'react-hot-toast'
import { trainingService } from '@/services/trainingService'
import { formatDateTime } from '@/utils/date'
import type { CheckpointDetail } from '@/services/trainingService'

interface CheckpointManagerProps {
  taskId: number
  taskStatus?: string
}

export default function CheckpointManager({ taskId, taskStatus }: CheckpointManagerProps) {
  const queryClient = useQueryClient()
  const [showAllFiles, setShowAllFiles] = useState(false)

  const isTaskActive = taskStatus === 'running' || taskStatus === 'starting'
  const scanToastId = 'checkpoint-scan'

  const { data: checkpoints, isLoading } = useQuery({
    queryKey: ['checkpoints', taskId],
    queryFn: () => trainingService.getCheckpoints(taskId),
    enabled: !!taskId,
    refetchInterval: isTaskActive ? 15000 : false,
  })

  const checkpointCount = (checkpoints || []).length

  const scanMutation = useMutation({
    mutationFn: () => trainingService.scanCheckpoints(taskId),
    onMutate: () => {
      toast.loading('正在扫描检查点...', { id: scanToastId })
    },
    onSuccess: async (allCheckpoints) => {
      queryClient.invalidateQueries({ queryKey: ['checkpoints', taskId] })
      const added = Math.max(0, allCheckpoints.length - checkpointCount)
      toast.success(`扫描完成，新增 ${added} 个（共 ${allCheckpoints.length} 个）`, { id: scanToastId })
    },
    onError: (error: any) => {
      const detail = error?.response?.data?.detail
      toast.error(detail ? `扫描失败：${detail}` : '扫描失败', { id: scanToastId })
    },
  })

  const handleScan = () => {
    if (scanMutation.isPending) return
    scanMutation.mutate()
  }

  const handleDownload = async (checkpointId: number, name: string) => {
    try {
      const url = trainingService.getCheckpointDownloadUrl(taskId, checkpointId)
      const token = localStorage.getItem('access_token')
      const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      if (!resp.ok) throw new Error('下载失败')
      const blob = await resp.blob()
      const a = document.createElement('a')
      const objectUrl = URL.createObjectURL(blob)
      a.href = objectUrl
      a.download = `${name || 'checkpoint'}.pt`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(objectUrl)
      toast.success('下载完成')
    } catch {
      toast.error('下载检查点失败')
    }
  }

  const formatWinRate = (winRate: number | null) => {
    if (winRate == null || Number.isNaN(winRate)) return null
    const percentage = winRate > 1 ? winRate : winRate * 100
    return `${percentage.toFixed(1)}%`
  }

  const getCheckpointMeta = (cp: CheckpointDetail) => {
    const name = (cp.name || '').toLowerCase()
    if (name.includes('actor')) {
      return { type: 'actor', label: 'Actor', isEvaluable: true, badgeClass: 'bg-emerald-100 text-emerald-700' }
    }
    if (name.includes('policy')) {
      return { type: 'policy', label: 'Policy', isEvaluable: true, badgeClass: 'bg-blue-100 text-blue-700' }
    }
    if (name.includes('critic')) {
      return { type: 'critic', label: 'Critic', isEvaluable: false, badgeClass: 'bg-amber-100 text-amber-700' }
    }
    if (name.includes('value_normalizer')) {
      return { type: 'value_normalizer', label: 'Normalizer', isEvaluable: false, badgeClass: 'bg-purple-100 text-purple-700' }
    }
    return { type: 'other', label: 'Other', isEvaluable: false, badgeClass: 'bg-gray-100 text-gray-700' }
  }

  const getScore = (cp: CheckpointDetail) => {
    const name = (cp.name || '').toLowerCase()
    let score = 0
    if (cp.is_best) score += 30
    if (name.includes('best')) score += 20
    if (name.includes('latest')) score += 15
    if (name.includes('actor')) score += 8
    if (name.includes('policy')) score += 6
    if (name.includes('critic')) score += 3
    score += cp.episode > 0 ? 2 : 0
    return score
  }

  const sortedCheckpoints = useMemo(() => {
    return [...(checkpoints || [])].sort((a, b) => {
      if (b.episode !== a.episode) return b.episode - a.episode
      if (Number(Boolean(b.is_best)) !== Number(Boolean(a.is_best))) return Number(Boolean(b.is_best)) - Number(Boolean(a.is_best))
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })
  }, [checkpoints])

  const recommendedCheckpoints = useMemo(() => {
    const candidates = sortedCheckpoints.filter(cp => getCheckpointMeta(cp).isEvaluable)
    const dedupMap = new Map<string, CheckpointDetail>()
    for (const cp of candidates) {
      const meta = getCheckpointMeta(cp)
      const key = cp.episode > 0 ? `${cp.episode}-${meta.type}` : `${meta.type}-${cp.name || cp.id}`
      const prev = dedupMap.get(key)
      if (!prev) {
        dedupMap.set(key, cp)
        continue
      }
      const prevScore = getScore(prev)
      const currentScore = getScore(cp)
      if (currentScore > prevScore) {
        dedupMap.set(key, cp)
        continue
      }
      if (currentScore === prevScore && new Date(cp.created_at).getTime() > new Date(prev.created_at).getTime()) {
        dedupMap.set(key, cp)
      }
    }
    return Array.from(dedupMap.values()).sort((a, b) => b.episode - a.episode)
  }, [sortedCheckpoints])

  const displayCheckpoints = showAllFiles ? sortedCheckpoints : recommendedCheckpoints

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mr-3" />
        <span className="text-gray-600">加载检查点...</span>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <HardDrive className="w-5 h-5 text-purple-600" />
          <h3 className="font-semibold text-gray-900">模型检查点</h3>
          <span className="text-sm text-gray-500">
            ({showAllFiles ? checkpointCount : displayCheckpoints.length} / {checkpointCount} 个)
          </span>
          <div className="ml-2 inline-flex rounded-lg border border-gray-200 p-0.5 bg-white">
            <button
              onClick={() => setShowAllFiles(false)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                !showAllFiles ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              推荐检查点
            </button>
            <button
              onClick={() => setShowAllFiles(true)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                showAllFiles ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              全部文件
            </button>
          </div>
        </div>
        <button
          onClick={handleScan}
          disabled={scanMutation.isPending}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-sm font-medium flex items-center gap-2 transition-colors"
        >
          {scanMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <FolderSearch className="w-4 h-4" />}
          {scanMutation.isPending ? '扫描中...' : '扫描检查点'}
        </button>
      </div>

      {/* 检查点列表 */}
      {displayCheckpoints.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-xl border-2 border-dashed border-gray-300">
          <HardDrive className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-600 font-medium">{showAllFiles ? '暂无检查点' : '暂无推荐检查点'}</p>
          <p className="text-sm text-gray-500 mt-1">
            {showAllFiles ? '训练过程中会自动保存检查点，或点击上方按钮手动扫描' : '当前仅显示可评估模型（Actor/Policy），可切换到“全部文件”'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {displayCheckpoints.map(cp => {
            const meta = getCheckpointMeta(cp)
            return (
            <div
              key={cp.id}
              className={`flex items-center justify-between p-4 bg-white rounded-xl border-2 shadow-sm transition-all hover:shadow-md ${
                cp.is_best ? 'border-yellow-300 bg-yellow-50/30' : 'border-gray-200'
              }`}
            >
              <div className="flex items-center gap-4">
                {cp.is_best && <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-900">
                      {cp.episode > 0 ? `Episode ${cp.episode}` : (cp.name || '未命名检查点')}
                    </span>
                    <span className={`px-2 py-0.5 text-xs rounded-full ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    {cp.is_best && (
                      <span className="px-2 py-0.5 bg-yellow-100 text-yellow-800 text-xs font-medium rounded-full">
                        最佳
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500 mt-1">
                    {cp.name && <span className="font-mono">{cp.name}.pt</span>}
                    {cp.reward != null && <span>奖励: {cp.reward.toFixed(2)}</span>}
                    {formatWinRate(cp.win_rate) != null && <span>胜率: {formatWinRate(cp.win_rate)}</span>}
                    {cp.size && <span>{cp.size}</span>}
                    <span>{formatDateTime(cp.created_at)}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => handleDownload(cp.id, cp.name || `checkpoint_ep${cp.episode}`)}
                className="p-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                title="下载检查点"
              >
                <Download className="w-5 h-5" />
              </button>
            </div>
          )})}
        </div>
      )}
    </div>
  )
}
