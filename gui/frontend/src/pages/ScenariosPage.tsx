/**
 * 场景管理页面
 * 对齐用户管理/个人资料页面的设计风格
 * - motion 动画、渐变按钮、毛玻璃工具栏、交互式统计卡片
 */
import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion'
import {
  Search,
  Plus,
  FileText,
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Eye,
  Edit,
  Trash2,
  Loader2,
  AlertCircle,
  X,
  Play,
  Copy,
  LayoutGrid,
  List,
  Download,
  Filter,
  FileCode,
  FolderTree,
  Clock,
  Crosshair,
  Swords,
} from 'lucide-react'
import toast from 'react-hot-toast'
import scenarioService, { type ScenarioFile } from '@/services/scenarioService'
import { ScenarioCard } from '@/components/scenarios'

// ============================================================
//                        类型定义
// ============================================================

type SortField = 'name' | 'size' | 'time'
type SortOrder = 'asc' | 'desc'
type ViewMode = 'list' | 'card'

interface TreeNode {
  name: string
  path: string
  type: 'directory' | 'file'
  children?: Record<string, TreeNode>
  file?: ScenarioFile
}

// ============================================================
//                        常量定义
// ============================================================

const QUICK_FILTERS = [
  { id: 'all', label: '全部' },
  { id: '1', label: '1' },
  { id: '1v1', label: '1v1' },
  { id: 'nvm', label: 'NvM' },
  { id: 'noweapon', label: '对抗' },
  { id: 'shoot', label: '射击' },
  { id: 'hierarchy', label: '分层' },
  { id: 'selfplay', label: '自对弈' },
  { id: 'baseline', label: '基线' },
]

// ============================================================
//                        工具函数
// ============================================================

const formatSize = (size: number) => {
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`
  return `${(size / (1024 * 1024)).toFixed(2)}MB`
}

const formatRelativeTime = (time: string) => {
  const now = new Date()
  const date = new Date(time)
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHr = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHr / 24)

  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin}分钟前`
  if (diffHr < 24) return `${diffHr}小时前`
  if (diffDay < 7) return `${diffDay}天前`
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

const getCategoryDescription = (dirPath: string): string => {
  if (!dirPath) return '顶层场景文件'
  const lower = dirPath.toLowerCase()

  if (lower === '1') return '单机控制任务'
  if (lower === '1v1') return '一对一对抗'
  if (lower === '2v2') return '二对二编队对抗'
  if (/^\d+v\d+$/.test(lower)) return '多机编队对抗'
  if (lower.includes('noweapon')) return '无武器机动对抗'
  if (lower.includes('shootmissile')) return '导弹射击对抗'
  if (lower.includes('dodgemissile')) return '导弹规避训练'

  return ''
}

// ============================================================
//                    场景元数据解析（与卡片视图一致）
// ============================================================

interface ScenarioTag {
  label: string
  color: string
}

const parseScenarioMeta = (path: string): { fileName: string; tags: ScenarioTag[] } => {
  const lower = path.toLowerCase()
  const fileName = path.split('/').pop()?.replace('.yaml', '') || ''

  const tags: ScenarioTag[] = []

  if (lower.includes('1v1')) tags.push({ label: '1v1', color: 'bg-blue-50 text-blue-600 ring-blue-500/20' })
  else if (lower.includes('2v2')) tags.push({ label: '2v2', color: 'bg-purple-50 text-purple-600 ring-purple-500/20' })
  else if (lower.includes('3v')) tags.push({ label: 'NvM', color: 'bg-violet-50 text-violet-600 ring-violet-500/20' })
  else if (lower.startsWith('1/')) tags.push({ label: '单机', color: 'bg-slate-50 text-slate-600 ring-slate-500/20' })

  if (lower.includes('shootmissile') || lower.includes('shoot'))
    tags.push({ label: '射击', color: 'bg-orange-50 text-orange-600 ring-orange-500/20' })
  if (lower.includes('dodgemissile') || lower.includes('dodge'))
    tags.push({ label: '躲弹', color: 'bg-rose-50 text-rose-600 ring-rose-500/20' })
  if (lower.includes('selfplay'))
    tags.push({ label: '自对弈', color: 'bg-emerald-50 text-emerald-600 ring-emerald-500/20' })
  else if (lower.includes('baseline') || lower.includes('vsbaseline'))
    tags.push({ label: '基线', color: 'bg-sky-50 text-sky-600 ring-sky-500/20' })
  if (lower.includes('hierarchy'))
    tags.push({ label: '分层', color: 'bg-indigo-50 text-indigo-600 ring-indigo-500/20' })
  if (lower.includes('cooperative'))
    tags.push({ label: '协同', color: 'bg-teal-50 text-teal-600 ring-teal-500/20' })

  return { fileName, tags: tags.slice(0, 4) }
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

function StatCard({ label, value, total, icon: Icon, color, isActive, onClick }: {
  label: string
  value: number | string
  total: number
  icon: any
  color: string
  isActive?: boolean
  onClick?: () => void
}) {
  const numericValue = typeof value === 'number' ? value : 0
  const percentage = total > 0 && typeof value === 'number' ? Math.round((value / total) * 100) : 0

  const colors: Record<string, { text: string; ring: string; iconBg: string; border: string; barFrom: string; barTo: string }> = {
    blue: {
      text: 'text-cyan-400',
      ring: 'ring-cyan-500/30',
      iconBg: 'bg-gradient-to-br from-cyan-500 to-cyan-600',
      border: 'border-cyan-500/50',
      barFrom: 'from-cyan-400',
      barTo: 'to-cyan-500',
    },
    indigo: {
      text: 'text-blue-400',
      ring: 'ring-blue-500/30',
      iconBg: 'bg-gradient-to-br from-blue-500 to-blue-600',
      border: 'border-blue-500/50',
      barFrom: 'from-blue-400',
      barTo: 'to-blue-500',
    },
    emerald: {
      text: 'text-emerald-400',
      ring: 'ring-emerald-500/30',
      iconBg: 'bg-gradient-to-br from-emerald-500 to-emerald-600',
      border: 'border-emerald-500/50',
      barFrom: 'from-emerald-400',
      barTo: 'to-emerald-500',
    },
    amber: {
      text: 'text-amber-400',
      ring: 'ring-amber-500/30',
      iconBg: 'bg-gradient-to-br from-amber-500 to-amber-600',
      border: 'border-amber-500/50',
      barFrom: 'from-amber-400',
      barTo: 'to-amber-500',
    },
  }

  const c = colors[color] || colors.blue

  return (
    <motion.div
      whileHover={{ scale: 1.02, y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className={`relative bg-slate-800/80 backdrop-blur-sm rounded-xl p-4 border transition-all duration-300 cursor-pointer group overflow-hidden h-full ${
        isActive
          ? `${c.border} shadow-lg ${c.ring} ring-1`
          : 'border-slate-700/50 hover:border-slate-600/50'
      }`}
    >
      {/* 顶部发光条 */}
      <div className={`absolute top-0 left-0 right-0 h-0.5 ${c.iconBg} opacity-60 group-hover:opacity-100 transition-opacity`} />

      <div className="relative flex items-start gap-3">
        <motion.div
          whileHover={{ rotate: 5 }}
          className={`p-2.5 rounded-lg ${c.iconBg} text-white shadow-lg flex-shrink-0`}
        >
          <Icon className="w-5 h-5" />
        </motion.div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-slate-400 mb-1">{label}</p>
          <div className="flex items-baseline gap-2">
            {typeof value === 'number' ? (
              <p className="text-2xl font-bold text-slate-100">
                <AnimatedNumber value={numericValue} />
              </p>
            ) : (
              <p className={`text-lg font-bold ${c.text} truncate`}>{value}</p>
            )}
          </div>
        </div>

        {isActive && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className={`absolute top-2 right-2 w-1.5 h-1.5 rounded-full ${c.iconBg}`}
          />
        )}
      </div>

      {/* 底部进度条 */}
      {typeof value === 'number' && label !== '场景总数' && total > 0 && (
        <div className="mt-3 pt-2 border-t border-slate-700/50">
          <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
            <span>占比</span>
            <span className={`font-medium ${c.text}`}>{percentage}%</span>
          </div>
          <div className="h-1 bg-slate-700/50 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${percentage}%` }}
              transition={{ duration: 0.8, ease: 'easeOut', delay: 0.2 }}
              className={`h-full rounded-full bg-gradient-to-r ${c.barFrom} ${c.barTo}`}
            />
          </div>
        </div>
      )}
    </motion.div>
  )
}

// ============================================================
//                        主组件
// ============================================================

export default function ScenariosPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // ==================== 状态 ====================
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField] = useState<SortField>('time')
  const [sortOrder] = useState<SortOrder>('desc')
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set())
  const [viewMode, setViewMode] = useState<ViewMode>('card')
  const [activeFilter, setActiveFilter] = useState('all')       // 筛选标签状态
  const [statCardFilter, setStatCardFilter] = useState('all')  // 统计卡片筛选状态
  const [showFilters, setShowFilters] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const collapsedGroupsInitialized = useRef(false)

  // 模态框状态
  const [viewingFile, setViewingFile] = useState<{ path: string; name: string; content: string } | null>(null)
  const [deletingFile, setDeletingFile] = useState<{ path: string; name: string } | null>(null)

  // ==================== 查询 ====================
  const { data: files, isLoading, error, refetch } = useQuery({
    queryKey: ['scenario-files'],
    queryFn: () => scenarioService.getScenarioFiles(),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  const { data: stats } = useQuery({
    queryKey: ['scenario-stats'],
    queryFn: () => scenarioService.getStats(),
    staleTime: 5 * 60 * 1000,
  })

  // ==================== 过滤和排序 ====================
  const filteredFiles = useMemo(() => {
    if (!files) return []

    return files.filter(file => {
      const pathLower = file.path.toLowerCase()
      const nameLower = file.name.toLowerCase()

      // 搜索过滤
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase()
        if (!nameLower.includes(searchLower) && !pathLower.includes(searchLower)) {
          return false
        }
      }

      // 统计卡片过滤（对抗/射击）
      if (statCardFilter !== 'all') {
        if (statCardFilter === 'combat' && pathLower.includes('shoot')) return false
        if (statCardFilter === 'shoot' && !pathLower.includes('shoot')) return false
      }

      // 筛选标签过滤
      if (activeFilter !== 'all') {
        if (activeFilter === '1' && !pathLower.startsWith('1/')) return false
        if (activeFilter === '1v1' && !pathLower.includes('1v1')) return false
        if (activeFilter === 'nvm' && !pathLower.match(/\d+v\d+/) ) return false
        if (activeFilter === 'noweapon' && !pathLower.includes('noweapon')) return false
        if (activeFilter === 'shoot' && !pathLower.includes('shoot')) return false
        if (activeFilter === 'hierarchy' && !pathLower.includes('hierarchy')) return false
        if (activeFilter === 'selfplay' && !pathLower.includes('selfplay')) return false
        if (activeFilter === 'baseline' && !pathLower.includes('baseline')) return false
      }

      return true
    })
  }, [files, searchTerm, activeFilter, statCardFilter])

  // 构建文件树
  const fileTree = useMemo(() => {
    const tree: Record<string, TreeNode> = {}

    filteredFiles.forEach(file => {
      const pathParts = file.path.split('/')
      const fileName = pathParts[pathParts.length - 1]
      const dirParts = pathParts.slice(0, -1)

      let current = tree

      dirParts.forEach((dirName, index) => {
        const currentPath = dirParts.slice(0, index + 1).join('/')
        if (!current[dirName]) {
          current[dirName] = {
            name: dirName,
            path: currentPath,
            type: 'directory',
            children: {},
          }
        }
        if (!current[dirName].children) {
          current[dirName].children = {}
        }
        current = current[dirName].children!
      })

      current[fileName] = {
        name: fileName,
        path: file.path,
        type: 'file',
        file: file,
      }
    })

    const sortTree = (nodes: Record<string, TreeNode>): Record<string, TreeNode> => {
      const sorted: Record<string, TreeNode> = {}
      const sortedKeys = Object.keys(nodes).sort((a, b) => {
        const nodeA = nodes[a]
        const nodeB = nodes[b]

        if (nodeA.type !== nodeB.type) {
          return nodeA.type === 'directory' ? -1 : 1
        }

        if (nodeA.type === 'file' && nodeB.type === 'file' && nodeA.file && nodeB.file) {
          let comparison = 0
          switch (sortField) {
            case 'name':
              comparison = nodeA.file.name.localeCompare(nodeB.file.name)
              break
            case 'size':
              comparison = nodeA.file.size - nodeB.file.size
              break
            case 'time':
              comparison = new Date(nodeA.file.modified_time).getTime() - new Date(nodeB.file.modified_time).getTime()
              break
          }
          return sortOrder === 'asc' ? comparison : -comparison
        }

        return a.localeCompare(b)
      })

      sortedKeys.forEach(key => {
        sorted[key] = nodes[key]
        if (sorted[key].children) {
          sorted[key].children = sortTree(sorted[key].children!)
        }
      })

      return sorted
    }

    return sortTree(tree)
  }, [filteredFiles, sortField, sortOrder])

  // 按顶层目录分组（卡片视图使用，与列表视图树结构一致）
  const topLevelGroups = useMemo(() => {
    const groupMap = new Map<string, ScenarioFile[]>()

    filteredFiles.forEach(file => {
      const topDir = file.path.split('/')[0]
      // 如果文件在根目录（路径不含 /），topDir 就是文件名，归入 '根目录'
      const key = file.path.includes('/') ? topDir : ''
      if (!groupMap.has(key)) groupMap.set(key, [])
      groupMap.get(key)!.push(file)
    })

    const sorted = [...groupMap.entries()]
      .sort(([a], [b]) => {
        if (!a) return -1
        if (!b) return 1
        return a.localeCompare(b)
      })
      .map(([dirPath, dirFiles]) => {
        dirFiles.sort((a, b) => {
          let cmp = 0
          switch (sortField) {
            case 'name': cmp = a.name.localeCompare(b.name); break
            case 'size': cmp = a.size - b.size; break
            case 'time': cmp = new Date(a.modified_time).getTime() - new Date(b.modified_time).getTime(); break
          }
          return sortOrder === 'asc' ? cmp : -cmp
        })
        return {
          path: dirPath,
          label: dirPath || '根目录',
          description: getCategoryDescription(dirPath),
          files: dirFiles,
        }
      })

    return sorted
  }, [filteredFiles, sortField, sortOrder])

  // 卡片视图：默认折叠所有分组
  useEffect(() => {
    if (!collapsedGroupsInitialized.current && topLevelGroups.length > 0) {
      collapsedGroupsInitialized.current = true
      setCollapsedGroups(new Set(topLevelGroups.map(g => g.path)))
    }
  }, [topLevelGroups])

  // 统计信息衍生
  const derivedStats = useMemo(() => {
    if (!files || files.length === 0) return null
    const sorted = [...files].sort((a, b) => new Date(b.modified_time).getTime() - new Date(a.modified_time).getTime())
    const lastModified = sorted[0]
    const totalSize = files.reduce((sum, f) => sum + f.size, 0)
    const dirSet = new Set(files.map(f => f.path.split('/')[0]))

    // 计算按类型分类数量（互斥：射击 + 对抗(无武器) = 总数）
    const shootCount = files.filter(f => f.path.toLowerCase().includes('shoot')).length
    const combatCount = files.length - shootCount // 对抗场景 = 无武器场景（总数 - 射击）

    return { lastModified, totalSize, dirCount: dirSet.size, combatCount, shootCount }
  }, [files])

  // ==================== 操作 ====================
  const toggleDir = useCallback((dirPath: string) => {
    setExpandedDirs(prev => {
      const newSet = new Set(prev)
      if (newSet.has(dirPath)) newSet.delete(dirPath)
      else newSet.add(dirPath)
      return newSet
    })
  }, [])

  const toggleGroup = useCallback((groupPath: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(groupPath)) next.delete(groupPath)
      else next.add(groupPath)
      return next
    })
  }, [])

  // 查看文件
  const viewFileMutation = useMutation({
    mutationFn: (path: string) => scenarioService.getFileContent(path),
    onSuccess: (data) => {
      setViewingFile({ path: data.path, name: data.name, content: data.content })
    },
    onError: (error: any) => {
      toast.error('加载文件失败: ' + (error?.response?.data?.detail || error?.message || '未知错误'))
    },
  })

  // 删除文件
  const deleteFileMutation = useMutation({
    mutationFn: (path: string) => scenarioService.deleteFile(path),
    onSuccess: () => {
      toast.success('文件已删除')
      setDeletingFile(null)
      queryClient.invalidateQueries({ queryKey: ['scenario-files'] })
      queryClient.invalidateQueries({ queryKey: ['scenario-stats'] })
    },
    onError: (error: any) => {
      toast.error('删除失败: ' + (error?.response?.data?.detail || error?.message || '未知错误'))
    },
  })

  // 下载文件
  const handleDownload = async (file: ScenarioFile) => {
    try {
      const blob = await scenarioService.downloadFile(file.path)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = file.name
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      toast.success('下载成功')
    } catch (error: any) {
      toast.error('下载失败: ' + (error?.response?.data?.detail || error?.message || '未知错误'))
    }
  }

  // 复制路径
  const handleCopyPath = async (path: string) => {
    await navigator.clipboard.writeText(path)
    toast.success('路径已复制')
  }

  const resetFilters = () => {
    setActiveFilter('all')
    setSearchTerm('')
  }

  const hasActiveFilters = activeFilter !== 'all' || searchTerm

  // ==================== 渲染树节点 ====================
  const renderTreeNode = (node: TreeNode, level: number = 0, parentPath: string = '') => {
    const nodePath = parentPath ? `${parentPath}/${node.name}` : node.name
    const isExpanded = expandedDirs.has(nodePath)
    const indent = level * 20

    if (node.type === 'directory' && node.children) {
      const childNodes = Object.values(node.children)
      const hasChildren = childNodes.length > 0
      const totalFiles = countFiles(node)

      return (
        <div key={nodePath} className="group">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className={`
              flex items-center gap-2.5 px-4 py-3 cursor-pointer select-none
              hover:bg-slate-700/40 transition-all duration-200
              border-b border-slate-700/20
              ${isExpanded ? 'bg-slate-700/20' : ''}
            `}
            style={{ paddingLeft: `${16 + indent}px` }}
            onClick={() => hasChildren && toggleDir(nodePath)}
          >
            <div className="w-5 h-5 flex items-center justify-center flex-shrink-0">
              {hasChildren ? (
                isExpanded ? (
                  <ChevronDown className="w-4 h-4 text-cyan-400 transition-transform" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-slate-500 transition-transform" />
                )
              ) : null}
            </div>
            <div className="flex-shrink-0">
              {isExpanded ? (
                <FolderOpen className="w-[18px] h-[18px] text-cyan-400" />
              ) : (
                <Folder className="w-[18px] h-[18px] text-cyan-400/70" />
              )}
            </div>
            <span className={`text-sm font-medium flex-1 ${isExpanded ? 'text-slate-100' : 'text-slate-300'}`}>
              {node.name}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums font-medium">
              {totalFiles}
            </span>
          </motion.div>
          {isExpanded && hasChildren && (
            <div className="relative">
              <div
                className="absolute top-0 bottom-0 border-l border-slate-600/30"
                style={{ left: `${28 + indent}px` }}
              />
              {childNodes.map(child => renderTreeNode(child, level + 1, nodePath))}
            </div>
          )}
        </div>
      )
    } else if (node.type === 'file' && node.file) {
      const file = node.file
      const { tags } = parseScenarioMeta(file.path)

      return (
        <motion.div
          key={nodePath}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center gap-2.5 px-4 py-3 hover:bg-slate-700/40 transition-all duration-200 group rounded-lg mx-2 my-0.5"
          style={{ paddingLeft: `${16 + indent}px` }}
        >
          <div className="w-5 h-5 flex-shrink-0" />
          <div className="flex-shrink-0 p-1.5 rounded-lg bg-blue-500/10">
            <FileCode className="w-4 h-4 text-blue-400" />
          </div>
          <div className="flex-1 min-w-0 flex items-center gap-2">
            <span className="text-sm text-slate-200 truncate font-medium">
              {node.name.replace('.yaml', '')}
            </span>
            {/* 标签展示 - 与卡片视图一致 */}
            <div className="flex items-center gap-1 flex-shrink-0">
              {tags.map((tag, i) => (
                <span
                  key={i}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium ring-1 ring-inset ${tag.color.replace('bg-', 'bg-opacity-20 bg-').replace('text-', 'text-opacity-80 text-')}`}
                >
                  {tag.label}
                </span>
              ))}
            </div>
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums mr-2">{formatSize(file.size)}</span>
          <span className="text-[11px] text-slate-500 mr-3 hidden lg:inline">{formatRelativeTime(file.modified_time)}</span>
          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
            <button
              onClick={() => viewFileMutation.mutate(file.path)}
              className="p-1.5 text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 rounded-lg transition-colors"
              title="预览"
            >
              <Eye className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => navigate(`/tasks/create?scenario=${encodeURIComponent(file.path)}`)}
              className="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors"
              title="开始训练"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => navigate(`/scenarios/editor?path=${encodeURIComponent(file.path)}`)}
              className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition-colors"
              title="编辑"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setDeletingFile({ path: file.path, name: file.name })}
              className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
              title="删除"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )
    }
    return null
  }

  // ==================== 主渲染 ====================
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 bg-slate-900 min-h-screen flex flex-col h-screen">
      {/* ===== 搜索和筛选栏 ===== */}
      <div className="bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl shadow-cyan-500/5 mb-8 sticky top-4 z-30">
        <div className="p-4">
          <div className="flex flex-col md:flex-row gap-4 justify-between">
            {/* 左侧：搜索 + 筛选按钮 */}
            <div className="flex flex-1 gap-4">
              <div className="relative flex-1 max-w-md group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-cyan-400 transition-colors" />
                <input
                  type="text"
                  placeholder="搜索场景名称或路径..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 border border-slate-600/50 rounded-xl focus:border-cyan-500/50 focus:ring-2 focus:ring-cyan-500/20 transition-all outline-none bg-slate-900/50 text-slate-200 placeholder:text-slate-500"
                />
                {searchTerm && (
                  <button
                    onClick={() => setSearchTerm('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 筛选按钮 */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setShowFilters(!showFilters)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all ${
                  showFilters
                    ? 'text-cyan-400 drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]'
                    : 'text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]'
                }`}
              >
                <Filter className="w-4 h-4" />
                筛选
              </motion.button>

            </div>

            {/* 右侧：创建场景按钮 */}
            <div className="flex items-center gap-3">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate('/scenarios/editor')}
                className="flex items-center gap-2 px-4 py-2.5 text-cyan-400 hover:text-cyan-300 transition-all"
              >
                <Plus className="w-4 h-4" />
                创建场景
              </motion.button>
            </div>
          </div>

          {/* 快捷筛选标签（点击筛选按钮展开） */}
          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 pt-4 border-t border-slate-700/50">
                  <div className="flex flex-wrap gap-2">
                    {QUICK_FILTERS.map((filter) => {
                      const isActive = activeFilter === filter.id
                      return (
                        <button
                          key={filter.id}
                          onClick={() => setActiveFilter(isActive ? 'all' : filter.id)}
                          className={`
                            px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200
                            ${isActive
                              ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 shadow-lg shadow-cyan-500/10'
                              : 'text-slate-400 hover:bg-slate-700/50 hover:text-slate-300 bg-slate-800/50 border border-slate-700/50'
                            }
                          `}
                        >
                          {filter.label}
                        </button>
                      )
                    })}

                    {/* 筛选结果 & 清除 */}
                    {hasActiveFilters && (
                      <div className="flex items-center gap-3 ml-auto">
                        <span className="text-sm text-slate-500">
                          找到 <span className="font-semibold text-cyan-400">{filteredFiles.length}</span> 个场景
                        </span>
                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={resetFilters}
                          className="px-3 py-1.5 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          清除筛选
                        </motion.button>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ===== 主内容区 ===== */}
      <LayoutGroup>
        {isLoading ? (
          <div className="p-16 text-center bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50">
            <Loader2 className="w-10 h-10 animate-spin mx-auto text-cyan-400 mb-4" />
            <p className="text-slate-400">正在加载场景列表...</p>
          </div>
        ) : error ? (
          <div className="p-16 text-center bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-red-500/30">
            <div className="w-16 h-16 bg-red-500/20 border border-red-500/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-8 h-8 text-red-400" />
            </div>
            <h3 className="text-lg font-medium text-slate-200 mb-1">加载失败</h3>
            <p className="text-slate-400 text-sm max-w-md mx-auto mb-5">
              {error instanceof Error ? error.message : '无法加载场景文件列表，请检查网络连接后重试'}
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => refetch()}
              className="px-5 py-2.5 bg-cyan-500 hover:bg-cyan-600 text-white text-sm rounded-xl font-medium transition-colors shadow-lg shadow-cyan-500/25"
            >
              重新加载
            </motion.button>
          </div>
        ) : filteredFiles.length === 0 ? (
          <div className="p-16 text-center bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 border-dashed">
            <div className="w-16 h-16 bg-slate-700/50 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-600/30">
              <FileText className="w-8 h-8 text-slate-500" />
            </div>
            <h3 className="text-lg font-medium text-slate-200 mb-1">
              {hasActiveFilters ? '没有匹配的场景' : '暂无场景文件'}
            </h3>
            <p className="text-slate-400 text-sm max-w-sm mx-auto mb-5">
              {hasActiveFilters ? '尝试调整搜索关键词或筛选条件' : '开始创建您的第一个训练场景配置'}
            </p>
            {hasActiveFilters ? (
              <button
                onClick={resetFilters}
                className="px-5 py-2.5 text-cyan-400 bg-cyan-500/10 border border-cyan-500/30 rounded-xl hover:bg-cyan-500/20 text-sm font-medium transition-colors"
              >
                清除所有筛选
              </button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate('/scenarios/editor')}
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-600 hover:to-cyan-700 text-white rounded-xl flex items-center gap-2 mx-auto text-sm font-medium transition-all shadow-lg shadow-cyan-500/25"
              >
                <Plus className="w-4 h-4" /> 创建场景
              </motion.button>
            )}
          </div>
        ) : (
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bg-slate-800/80 backdrop-blur-sm rounded-2xl border border-slate-700/50 overflow-hidden shadow-xl flex flex-col flex-1 min-h-0 h-full"
          >
            <div className="px-5 py-3.5 bg-slate-700/50 border-b border-slate-700/50 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <FolderTree className="w-4 h-4" />
                <span>{filteredFiles.length} 个场景文件</span>
              </div>
              <button
                onClick={() => {
                  const allPaths = new Set<string>()
                  const collectPaths = (nodes: Record<string, TreeNode>, prefix = '') => {
                    Object.values(nodes).forEach(node => {
                      if (node.type === 'directory') {
                        const path = prefix ? `${prefix}/${node.name}` : node.name
                        allPaths.add(path)
                        if (node.children) collectPaths(node.children, path)
                      }
                    })
                  }
                  collectPaths(fileTree)
                  if (expandedDirs.size === allPaths.size) {
                    setExpandedDirs(new Set())
                  } else {
                    setExpandedDirs(allPaths)
                  }
                }}
                className="text-xs text-slate-400 hover:text-cyan-400 hover:drop-shadow-[0_0_8px_rgba(34,211,238,0.8)] font-medium px-3 py-1.5 rounded-lg transition-colors"
              >
                {expandedDirs.size > 0 ? '全部折叠' : '全部展开'}
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {Object.values(fileTree).map(node => renderTreeNode(node, 0))}
            </div>
          </motion.div>
        )}
      </LayoutGroup>

      {/* ===== 文件预览模态框 ===== */}
      <AnimatePresence>
        {viewingFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setViewingFile(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.2 }}
              className="bg-slate-800 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-700/50"
              onClick={e => e.stopPropagation()}
            >
              {/* 头部 */}
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-700/50 flex-shrink-0 bg-slate-800">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 bg-slate-700/50 rounded-lg flex-shrink-0 border border-slate-600/50">
                    <FileCode className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-100 truncate">{viewingFile.name}</h2>
                    <p className="text-[11px] text-slate-400 font-mono truncate">{viewingFile.path}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0 ml-4">
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(viewingFile.content)
                      toast.success('内容已复制')
                    }}
                    className="p-2 text-slate-400 hover:text-cyan-400 hover:bg-slate-700/50 rounded-lg transition-colors"
                    title="复制内容"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDownload({ path: viewingFile.path, name: viewingFile.name } as ScenarioFile)}
                    className="p-2 text-slate-400 hover:text-cyan-400 hover:bg-slate-700/50 rounded-lg transition-colors"
                    title="下载文件"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <div className="w-px h-5 bg-slate-600/50 mx-1" />
                  <button
                    onClick={() => setViewingFile(null)}
                    className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* YAML 代码区 - 带行号 */}
              <div className="flex-1 overflow-auto bg-slate-900/50">
                <table className="w-full text-[13px] font-mono leading-relaxed">
                  <tbody>
                    {viewingFile.content.split('\n').map((line, i) => {
                      const isComment = line.trim().startsWith('#')
                      const hasColon = line.includes(':')
                      const key = hasColon ? line.split(':')[0] : ''
                      const value = hasColon ? line.slice(line.indexOf(':') + 1) : ''

                      let content
                      if (isComment) {
                        content = <span className="text-slate-500 italic">{line}</span>
                      } else if (hasColon) {
                        content = (
                          <>
                            <span className="text-cyan-400">{key}</span>
                            <span className="text-slate-400">:</span>
                            <span className={
                              value.trim() === 'true' ? 'text-emerald-400' :
                              value.trim() === 'false' ? 'text-rose-400' :
                              /^-?\d+\.?\d*$/.test(value.trim()) ? 'text-amber-400' :
                              value.trim().startsWith('[') ? 'text-violet-400' :
                              'text-slate-300'
                            }>{value}</span>
                          </>
                        )
                      } else {
                        content = <span className="text-slate-300">{line || ' '}</span>
                      }

                      return (
                        <tr key={i} className="hover:bg-slate-700/30 transition-colors">
                          <td className="text-right text-slate-600 select-none pr-4 pl-5 py-0 w-1 whitespace-nowrap align-top">{i + 1}</td>
                          <td className="pr-5 py-0 whitespace-pre">{content}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* 底部操作栏 */}
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-700/50 bg-slate-800 flex-shrink-0">
                <span className="text-xs text-slate-500">{viewingFile.content.split('\n').length} 行 · YAML</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      navigate(`/tasks/create?scenario=${encodeURIComponent(viewingFile.path)}`)
                      setViewingFile(null)
                    }}
                    className="px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    训练
                  </button>
                  <button
                    onClick={() => {
                      setViewingFile(null)
                      navigate(`/scenarios/editor?path=${encodeURIComponent(viewingFile.path)}`)
                    }}
                    className="px-3.5 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Edit className="w-3 h-3" />
                    编辑
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ===== 删除确认模态框 ===== */}
      <AnimatePresence>
        {deletingFile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setDeletingFile(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', duration: 0.5 }}
              className="bg-slate-800 rounded-2xl shadow-2xl max-w-sm w-full border border-slate-700/50"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6">
                <div className="w-14 h-14 mx-auto mb-4 bg-red-500/10 rounded-full flex items-center justify-center border border-red-500/30">
                  <Trash2 className="w-7 h-7 text-red-400" />
                </div>
                <h2 className="text-lg font-bold text-slate-100 text-center mb-2">确认删除</h2>
                <p className="text-sm text-slate-400 text-center mb-2">
                  确定要删除以下场景文件吗？
                </p>
                <p className="text-sm font-medium text-slate-200 text-center font-mono bg-slate-900/50 py-2 px-3 rounded-xl mb-1 border border-slate-700/50">
                  {deletingFile.name}
                </p>
                <p className="text-xs text-red-400 text-center mb-6">此操作无法撤销</p>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setDeletingFile(null)}
                    className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl text-sm font-medium transition-colors"
                  >
                    取消
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => deleteFileMutation.mutate(deletingFile.path)}
                    disabled={deleteFileMutation.isPending}
                    className="flex-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl flex items-center justify-center gap-1.5 text-sm font-medium disabled:opacity-50 transition-colors"
                  >
                    {deleteFileMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    {deleteFileMutation.isPending ? '删除中...' : '确认删除'}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ============================================================
//                    辅助函数
// ============================================================

/** 递归统计文件数 */
function countFiles(node: TreeNode): number {
  if (node.type === 'file') return 1
  if (!node.children) return 0
  return Object.values(node.children).reduce((sum, child) => sum + countFiles(child), 0)
}
