/**
 * 评估渲染组件
 * 选择检查点进行渲染评估，生成ACMI文件
 */
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  Play, Loader2, Download, FileVideo, CheckCircle2,
  XCircle, AlertCircle, Monitor, Star, Swords,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { trainingService, type CheckpointDetail } from '@/services/trainingService'
import { formatDateTime } from '@/utils/date'

interface EvalRendererProps {
  taskId: number
}

export default function EvalRenderer({ taskId }: EvalRendererProps) {
  const [selectedCheckpointId, setSelectedCheckpointId] = useState<number | null>(null)
  const [enemyCheckpointId, setEnemyCheckpointId] = useState<number | null>(null)
  const [numEpisodes, setNumEpisodes] = useState(1)
  const [useSelfplay, setUseSelfplay] = useState(false)
  const [useDualModel, setUseDualModel] = useState(false)
  const [activeRenderId, setActiveRenderId] = useState<string | null>(null)
  const [showAllFiles, setShowAllFiles] = useState(false)

  // 获取检查点列表
  const { data: checkpoints, isLoading: isLoadingCheckpoints } = useQuery({
    queryKey: ['checkpoints', taskId],
    queryFn: () => trainingService.getCheckpoints(taskId),
    enabled: !!taskId,
  })

  const formatWinRate = (winRate: number | null) => {
    if (winRate == null || Number.isNaN(winRate)) return null
    const percentage = winRate > 1 ? winRate : winRate * 100
    return `${percentage.toFixed(1)}%`
  }

  const getShortError = (message: string | null | undefined, maxLen: number = 140) => {
    const text = (message || '').replace(/\s+/g, ' ').trim()
    if (!text) return '未知错误'
    return text.length > maxLen ? `${text.slice(0, maxLen)}...` : text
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

  const availableEnemyCheckpoints = useMemo(
    () => displayCheckpoints.filter(cp => cp.id !== selectedCheckpointId),
    [displayCheckpoints, selectedCheckpointId],
  )

  // 默认选中一个可渲染检查点，避免用户每次手动选择
  useEffect(() => {
    if (displayCheckpoints.length === 0) {
      if (selectedCheckpointId != null) setSelectedCheckpointId(null)
      return
    }
    if (selectedCheckpointId && displayCheckpoints.some(cp => cp.id === selectedCheckpointId)) {
      return
    }
    setSelectedCheckpointId(displayCheckpoints[0].id)
  }, [displayCheckpoints, selectedCheckpointId])

  // 双模型模式下确保敌方检查点有效
  useEffect(() => {
    if (!useDualModel) {
      if (enemyCheckpointId != null) setEnemyCheckpointId(null)
      return
    }
    if (availableEnemyCheckpoints.length === 0) {
      if (enemyCheckpointId != null) setEnemyCheckpointId(null)
      return
    }
    if (!enemyCheckpointId || !availableEnemyCheckpoints.some(cp => cp.id === enemyCheckpointId)) {
      setEnemyCheckpointId(availableEnemyCheckpoints[0].id)
    }
  }, [useDualModel, availableEnemyCheckpoints, enemyCheckpointId])

  // 轮询渲染状态
  const { data: renderStatus } = useQuery({
    queryKey: ['eval-render', taskId, activeRenderId],
    queryFn: () => trainingService.getEvalRenderStatus(taskId, activeRenderId!),
    enabled: !!activeRenderId,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status === 'completed' || status === 'failed') return false
      return 2000
    },
  })

  // 渲染完成时提示
  useEffect(() => {
    if (renderStatus?.status === 'completed') {
      toast.success(`渲染完成，生成 ${renderStatus.acmi_files.length} 个 ACMI 文件`)
    } else if (renderStatus?.status === 'failed') {
      toast.error(`渲染失败: ${getShortError(renderStatus.error)}`)
    }
  }, [renderStatus?.status, renderStatus?.acmi_files.length, renderStatus?.error])

  // 启动渲染
  const renderMutation = useMutation({
    mutationFn: () => {
      if (!selectedCheckpointId) throw new Error('请选择检查点')
      if (useDualModel && !enemyCheckpointId) throw new Error('双模型模式下请选择敌方检查点')
      return trainingService.startEvalRender(taskId, {
        checkpoint_id: selectedCheckpointId,
        num_episodes: numEpisodes,
        use_selfplay: useSelfplay,
        enemy_checkpoint_id: useDualModel ? enemyCheckpointId : null,
      })
    },
    onSuccess: (data) => {
      setActiveRenderId(data.render_id)
      toast.success('渲染任务已启动')
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.detail || error?.message || '启动渲染失败')
    },
  })

  // 下载 ACMI 文件
  const handleDownloadAcmi = async (filename: string) => {
    if (!activeRenderId) return
    try {
      const url = trainingService.getAcmiDownloadUrl(taskId, activeRenderId, filename)
      const token = localStorage.getItem('access_token')
      const resp = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      if (!resp.ok) throw new Error('下载失败')
      const blob = await resp.blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = filename
      a.click()
      URL.revokeObjectURL(a.href)
      toast.success('下载完成')
    } catch {
      toast.error('下载 ACMI 文件失败')
    }
  }

  const isRendering = renderStatus?.status === 'pending' || renderStatus?.status === 'running'
  const totalCheckpoints = checkpoints?.length || 0

  return (
    <div className="space-y-6">
      {/* 配置面板 */}
      <div className="bg-gradient-to-br from-white to-gray-50 rounded-xl p-6 border border-gray-200 shadow-sm">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Monitor className="w-5 h-5 text-purple-600" />
          评估渲染配置
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 检查点选择 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-gray-700">
                选择检查点 <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500">
                  ({displayCheckpoints.length} / {totalCheckpoints} 个)
                </span>
                <div className="inline-flex rounded-lg border border-gray-200 p-0.5 bg-white">
                  <button
                    onClick={() => setShowAllFiles(false)}
                    className={`px-2 py-1 text-xs rounded-md transition-colors ${
                      !showAllFiles ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    推荐
                  </button>
                  <button
                    onClick={() => setShowAllFiles(true)}
                    className={`px-2 py-1 text-xs rounded-md transition-colors ${
                      showAllFiles ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    全部
                  </button>
                </div>
              </div>
            </div>

            {isLoadingCheckpoints ? (
              <div className="flex items-center gap-2 text-gray-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                加载检查点...
              </div>
            ) : totalCheckpoints === 0 ? (
              <div className="p-4 bg-yellow-50 rounded-lg border border-yellow-200 text-sm text-yellow-700">
                <AlertCircle className="w-4 h-4 inline mr-1" />
                暂无可用检查点，请先在"模型检查点"标签页扫描
              </div>
            ) : displayCheckpoints.length === 0 ? (
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-200 text-sm text-blue-700">
                <AlertCircle className="w-4 h-4 inline mr-1" />
                当前仅显示可渲染策略文件（Actor/Policy），可切换到“全部”查看其他文件
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-2">
                {displayCheckpoints.map((cp) => {
                  const meta = getCheckpointMeta(cp)
                  const fileName = cp.name ? (cp.name.endsWith('.pt') ? cp.name : `${cp.name}.pt`) : null
                  return (
                    <label
                      key={cp.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${
                        selectedCheckpointId === cp.id
                          ? 'border-purple-500 bg-purple-50 shadow-md'
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="checkpoint"
                        value={cp.id}
                        checked={selectedCheckpointId === cp.id}
                        onChange={() => setSelectedCheckpointId(cp.id)}
                        className="w-4 h-4 text-purple-600"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-gray-900">
                            {cp.episode > 0 ? `Episode ${cp.episode}` : (cp.name || `Checkpoint ${cp.id}`)}
                          </span>
                          <span className={`px-1.5 py-0.5 text-xs rounded-full ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          {cp.is_best && (
                            <span className="flex items-center gap-0.5 px-1.5 py-0.5 bg-yellow-100 text-yellow-700 text-xs rounded-full">
                              <Star className="w-3 h-3 fill-yellow-500" />
                              最佳
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5 flex-wrap">
                          {fileName && <span className="font-mono">{fileName}</span>}
                          {cp.reward != null && <span>奖励: {cp.reward.toFixed(2)}</span>}
                          {formatWinRate(cp.win_rate) != null && <span>胜率: {formatWinRate(cp.win_rate)}</span>}
                          {cp.size && <span>{cp.size}</span>}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          {/* 渲染参数 */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">渲染回合数</label>
              <input
                type="number"
                min={1}
                max={20}
                value={numEpisodes}
                onChange={(e) => setNumEpisodes(Math.max(1, Math.min(20, parseInt(e.target.value) || 1)))}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-xs text-gray-400 mt-1">每个回合生成一个 ACMI 文件 (1-20)</p>
            </div>

            <div className="space-y-3">
              <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSelfplay}
                  onChange={(e) => { setUseSelfplay(e.target.checked); if (e.target.checked) setUseDualModel(false) }}
                  className="w-4 h-4 text-purple-600 rounded"
                />
                <div>
                  <span className="text-sm font-medium text-gray-900">自对弈模式</span>
                  <p className="text-xs text-gray-500">红蓝双方使用相同模型</p>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useDualModel}
                  onChange={(e) => { setUseDualModel(e.target.checked); if (e.target.checked) setUseSelfplay(false) }}
                  className="w-4 h-4 text-purple-600 rounded"
                />
                <div>
                  <span className="text-sm font-medium text-gray-900 flex items-center gap-1">
                    <Swords className="w-4 h-4 text-gray-500" />
                    双模型对抗
                  </span>
                  <p className="text-xs text-gray-500">红蓝方使用不同检查点</p>
                </div>
              </label>
            </div>

            {/* 敌方检查点选择 */}
            {useDualModel && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">敌方检查点</label>
                <select
                  value={enemyCheckpointId ?? ''}
                  onChange={(e) => setEnemyCheckpointId(e.target.value ? Number(e.target.value) : null)}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
                  disabled={availableEnemyCheckpoints.length === 0}
                >
                  {availableEnemyCheckpoints.length === 0 && (
                    <option value="">暂无可选敌方检查点</option>
                  )}
                  {availableEnemyCheckpoints.map(cp => {
                    const meta = getCheckpointMeta(cp)
                    return (
                      <option key={cp.id} value={cp.id}>
                        [{meta.label}] {cp.episode > 0 ? `Episode ${cp.episode}` : (cp.name || `Checkpoint ${cp.id}`)}
                        {cp.is_best ? ' (最佳)' : ''}
                        {cp.reward != null ? ` - 奖励: ${cp.reward.toFixed(2)}` : ''}
                      </option>
                    )
                  })}
                </select>
              </div>
            )}

            {/* 启动按钮 */}
            <button
              onClick={() => renderMutation.mutate()}
              disabled={!selectedCheckpointId || (useDualModel && !enemyCheckpointId) || isRendering || renderMutation.isPending}
              className="w-full px-6 py-3 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white rounded-xl font-semibold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg hover:shadow-xl"
            >
              {isRendering || renderMutation.isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  渲染中...
                </>
              ) : (
                <>
                  <Play className="w-5 h-5" />
                  开始渲染
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* 渲染状态 */}
      {renderStatus && (
        <div className={`rounded-xl p-6 border-2 shadow-sm ${
          renderStatus.status === 'completed' ? 'bg-green-50 border-green-200' :
          renderStatus.status === 'failed' ? 'bg-red-50 border-red-200' :
          'bg-blue-50 border-blue-200'
        }`}>
          <div className="flex items-center gap-3 mb-4">
            {renderStatus.status === 'completed' ? (
              <CheckCircle2 className="w-6 h-6 text-green-600" />
            ) : renderStatus.status === 'failed' ? (
              <XCircle className="w-6 h-6 text-red-600" />
            ) : (
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            )}
            <div>
              <h4 className="font-semibold text-gray-900">
                {renderStatus.status === 'completed' ? '渲染完成' :
                 renderStatus.status === 'failed' ? '渲染失败' :
                 renderStatus.status === 'running' ? '正在渲染...' : '等待启动...'}
              </h4>
              <p className="text-xs text-gray-500">
                渲染 ID: {activeRenderId}
                {renderStatus.started_at && ` | 开始: ${formatDateTime(renderStatus.started_at)}`}
              </p>
            </div>
          </div>

          {/* 进度条 */}
          {(renderStatus.status === 'running' || renderStatus.status === 'pending') && (
            <div className="mb-4">
              <div className="w-full bg-blue-200 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full transition-all"
                  style={{ width: `${renderStatus.progress}%` }}
                />
              </div>
            </div>
          )}

          {/* 错误信息 */}
          {renderStatus.error && (
            <div className="p-3 bg-red-100 rounded-lg border border-red-200 mb-4">
              <p className="text-sm text-red-700 font-mono whitespace-pre-wrap break-words">{renderStatus.error}</p>
            </div>
          )}

          {/* ACMI 文件列表 */}
          {renderStatus.acmi_files.length > 0 && (
            <div className="space-y-2">
              <h5 className="text-sm font-medium text-gray-700">生成的 ACMI 文件</h5>
              {renderStatus.acmi_files.map((file, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-200"
                >
                  <div className="flex items-center gap-2">
                    <FileVideo className="w-4 h-4 text-purple-600" />
                    <span className="text-sm font-mono text-gray-700">{file}</span>
                  </div>
                  <button
                    onClick={() => handleDownloadAcmi(file)}
                    className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-medium flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    下载
                  </button>
                </div>
              ))}
              <p className="text-xs text-gray-500 mt-2">
                提示: 下载后可使用 Tacview 软件打开 ACMI 文件进行 3D 回放分析
              </p>
            </div>
          )}
        </div>
      )}

      {/* 使用说明 */}
      {!renderStatus && (
        <div className="p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
          <h4 className="font-medium text-purple-900 mb-2 flex items-center gap-2">
            <FileVideo className="w-4 h-4" />
            关于评估渲染
          </h4>
          <ul className="text-sm text-purple-700 space-y-1 list-disc list-inside">
            <li>建议优先选择 Actor/Policy 检查点进行渲染评估</li>
            <li>ACMI 文件可使用 Tacview 软件打开，支持 3D 战场态势回放</li>
            <li>支持自对弈模式（红蓝同模型）和双模型对抗模式</li>
            <li>每次渲染最多支持 20 个回合</li>
          </ul>
        </div>
      )}
    </div>
  )
}
