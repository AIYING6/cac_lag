/**
 * 实时日志流组件
 * 轮询 /logs 端点，支持过滤/搜索
 */
import { useEffect, useState, useRef, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Terminal, Loader2, Filter, Search, X } from 'lucide-react'
import { trainingService } from '@/services/trainingService'

interface LogStreamProps {
  taskId: number
  taskStatus?: string
}

export default function LogStream({ taskId, taskStatus }: LogStreamProps) {
  const [filter, setFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const logContainerRef = useRef<HTMLDivElement>(null)
  const isAtBottomRef = useRef(true)

  const isTaskActive = taskStatus === 'running' || taskStatus === 'starting' || taskStatus === 'paused'

  const { data: logs, isLoading } = useQuery({
    queryKey: ['logs', taskId],
    queryFn: () => trainingService.getLogs(taskId, 500),
    enabled: !!taskId,
    refetchInterval: !isTaskActive ? false : 2000,
  })

  // 自动滚动到底部
  useEffect(() => {
    if (logContainerRef.current && !searchTerm && isAtBottomRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight
    }
  }, [logs, searchTerm])

  const filteredLogs = useMemo(() => {
    let result = logs || []
    if (filter !== 'all') {
      result = result.filter(log => log.level === filter)
    }
    if (searchTerm) {
      const searchLower = searchTerm.toLowerCase()
      result = result.filter(log => log.message.toLowerCase().includes(searchLower))
    }
    return result
  }, [logs, filter, searchTerm])

  const getLevelColor = (level: string) => {
    switch (level) {
      case 'error': return 'text-red-400'
      case 'warning': return 'text-yellow-400'
      case 'debug': return 'text-gray-500'
      default: return 'text-green-400'
    }
  }

  // 高亮搜索匹配文本
  const highlightText = (text: string) => {
    if (!searchTerm) return text
    const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
    const parts = text.split(regex)
    return parts.map((part, i) =>
      regex.test(part) ? <mark key={i} className="bg-yellow-400/40 text-yellow-200 rounded px-0.5">{part}</mark> : part
    )
  }

  const handleLogScroll = () => {
    const el = logContainerRef.current
    if (!el) return
    const threshold = 80
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    isAtBottomRef.current = distanceFromBottom <= threshold
  }

  return (
    <div className="space-y-4">
      {/* 工具栏 */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-500" />
            <select
              value={filter}
              onChange={e => setFilter(e.target.value)}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">全部级别</option>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
              <option value="debug">Debug</option>
            </select>
          </div>
          {/* 搜索框 */}
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="搜索日志内容..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-8 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {filteredLogs.length}{searchTerm ? ` / ${(logs || []).length}` : ''} 条
          </span>
        </div>
      </div>

      {/* 日志内容 */}
      <div
        ref={logContainerRef}
        onScroll={handleLogScroll}
        className="bg-gray-900 rounded-xl p-4 font-mono text-sm h-[500px] overflow-y-auto border-2 border-gray-700"
      >
        {isLoading ? (
          <div className="flex items-center justify-center h-full text-gray-400">
            <Loader2 className="w-6 h-6 animate-spin mr-2" />
            加载日志中...
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-gray-500">
            <Terminal className="w-12 h-12 mb-3 opacity-50" />
            <p>{searchTerm ? '没有找到匹配的日志' : '暂无日志数据'}</p>
            <p className="text-xs mt-1">{searchTerm ? '尝试调整搜索关键词' : '训练开始后将在此显示实时日志'}</p>
          </div>
        ) : (
          filteredLogs.map(log => (
            <div key={log.id} className="flex gap-3 py-0.5 hover:bg-gray-800/50 px-1 rounded">
              <span className="text-gray-600 whitespace-nowrap text-xs leading-5">
                {log.timestamp || '--:--:--'}
              </span>
              <span className={`uppercase font-bold text-xs leading-5 w-14 ${getLevelColor(log.level)}`}>
                [{log.level}]
              </span>
              <span className="text-gray-300 text-xs leading-5 break-all">
                {highlightText(log.message)}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
