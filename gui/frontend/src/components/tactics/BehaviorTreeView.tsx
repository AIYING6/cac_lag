/**
 * 行为树可视化组件
 * 以树形结构展示战术的行为树逻辑
 */
import { useState, useMemo } from 'react'
import {
  ChevronRight,
  ChevronDown,
  GitBranch,
  GitMerge,
  Layers,
  CheckCircle2,
  AlertCircle,
  Zap,
  Shield,
  Target,
  Radio,
  Send,
  Navigation,
  Eye,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from 'lucide-react'
import { type BehaviorTreeNode } from '@/services/tacticsService'

interface BehaviorTreeViewProps {
  tree: BehaviorTreeNode
  className?: string
}

// 节点类型配置
const NODE_TYPE_CONFIG: Record<string, {
  label: string
  color: string
  bgColor: string
  borderColor: string
  icon: React.ComponentType<{ className?: string }>
  description: string
}> = {
  sequence: {
    label: '顺序',
    color: 'text-blue-600',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    icon: GitBranch,
    description: '按顺序执行所有子节点，全部成功才成功',
  },
  selector: {
    label: '选择',
    color: 'text-purple-600',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200',
    icon: GitMerge,
    description: '依次尝试子节点，一个成功即成功',
  },
  parallel: {
    label: '并行',
    color: 'text-orange-600',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
    icon: Layers,
    description: '同时执行所有子节点',
  },
  condition: {
    label: '条件',
    color: 'text-green-600',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
    icon: CheckCircle2,
    description: '检查条件是否满足',
  },
  action: {
    label: '动作',
    color: 'text-red-600',
    bgColor: 'bg-red-50',
    borderColor: 'border-red-200',
    icon: Zap,
    description: '执行具体动作',
  },
  decorator: {
    label: '装饰器',
    color: 'text-cyan-600',
    bgColor: 'bg-cyan-50',
    borderColor: 'border-cyan-200',
    icon: RefreshCw,
    description: '修饰子节点的行为',
  },
}

// 动作节点图标映射
const getActionIcon = (name: string): React.ComponentType<{ className?: string }> => {
  const lowerName = name.toLowerCase()
  if (lowerName.includes('雷达') || lowerName.includes('radar')) return Radio
  if (lowerName.includes('发射') || lowerName.includes('launch')) return Target
  if (lowerName.includes('通知') || lowerName.includes('notify') || lowerName.includes('通信')) return Send
  if (lowerName.includes('机动') || lowerName.includes('maneuver')) return Navigation
  if (lowerName.includes('干扰') || lowerName.includes('countermeasure')) return Shield
  if (lowerName.includes('锁定') || lowerName.includes('lock')) return Eye
  if (lowerName.includes('告警') || lowerName.includes('warning')) return AlertCircle
  return Zap
}

// 单个节点组件
function TreeNode({
  node,
  depth = 0,
  isLast = false,
  parentLines = [],
}: {
  node: BehaviorTreeNode
  depth?: number
  isLast?: boolean
  parentLines?: boolean[]
}) {
  const [isExpanded, setIsExpanded] = useState(depth < 2)
  
  const config = NODE_TYPE_CONFIG[node.type] || NODE_TYPE_CONFIG.action
  const hasChildren = node.children && node.children.length > 0
  const ActionIcon = node.type === 'action' ? getActionIcon(node.name) : config.icon
  
  // 参数格式化
  const formatParams = (params?: Record<string, any>) => {
    if (!params || Object.keys(params).length === 0) return null
    return Object.entries(params)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .join(', ')
  }
  
  const paramsStr = formatParams(node.parameters)
  
  return (
    <div className="relative">
      {/* 连接线 */}
      {depth > 0 && (
        <div className="absolute left-0 top-0 bottom-0" style={{ width: depth * 24 }}>
          {parentLines.map((show, i) => (
            show && (
              <div
                key={i}
                className="absolute top-0 bottom-0 w-px bg-gray-200"
                style={{ left: i * 24 + 12 }}
              />
            )
          ))}
          <div
            className="absolute top-5 h-px bg-gray-200"
            style={{ left: (depth - 1) * 24 + 12, width: 12 }}
          />
          {!isLast && (
            <div
              className="absolute top-5 bottom-0 w-px bg-gray-200"
              style={{ left: (depth - 1) * 24 + 12 }}
            />
          )}
        </div>
      )}
      
      {/* 节点内容 */}
      <div
        className="relative flex items-start gap-2 py-1.5"
        style={{ paddingLeft: depth * 24 }}
      >
        {/* 展开/折叠按钮 */}
        {hasChildren ? (
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className={`
              flex-shrink-0 w-5 h-5 rounded flex items-center justify-center
              transition-colors hover:bg-gray-100
              ${isExpanded ? 'text-gray-600' : 'text-gray-400'}
            `}
          >
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </button>
        ) : (
          <div className="w-5 h-5 flex-shrink-0" />
        )}
        
        {/* 节点卡片 */}
        <div
          className={`
            flex-1 flex items-center gap-2.5 px-3 py-2 rounded-lg border
            ${config.bgColor} ${config.borderColor}
            transition-all hover:shadow-md cursor-default
          `}
        >
          {/* 类型图标 */}
          <div className={`
            w-7 h-7 rounded-lg flex items-center justify-center
            bg-white/80 ${config.color}
          `}>
            <ActionIcon className="w-4 h-4" />
          </div>
          
          {/* 节点信息 */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${config.bgColor} ${config.color}`}>
                {config.label}
              </span>
              <span className="font-medium text-gray-900 truncate">{node.name}</span>
            </div>
            {paramsStr && (
              <div className="text-xs text-gray-500 mt-0.5 truncate font-mono">
                {paramsStr}
              </div>
            )}
          </div>
        </div>
      </div>
      
      {/* 子节点 */}
      {hasChildren && isExpanded && (
        <div>
          {node.children!.map((child, index) => (
            <TreeNode
              key={child.id}
              node={child}
              depth={depth + 1}
              isLast={index === node.children!.length - 1}
              parentLines={[...parentLines, !isLast]}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// 图例组件
function Legend() {
  return (
    <div className="flex flex-wrap gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
      <span className="text-xs font-medium text-gray-500">图例:</span>
      {Object.entries(NODE_TYPE_CONFIG).map(([type, config]) => (
        <div
          key={type}
          className="flex items-center gap-1.5 text-xs"
          title={config.description}
        >
          <div className={`w-4 h-4 rounded flex items-center justify-center ${config.bgColor} ${config.color}`}>
            <config.icon className="w-2.5 h-2.5" />
          </div>
          <span className="text-gray-600">{config.label}</span>
        </div>
      ))}
    </div>
  )
}

// 主组件
export function BehaviorTreeView({ tree, className = '' }: BehaviorTreeViewProps) {
  const [scale, setScale] = useState(1)
  
  // 统计节点数量
  const nodeStats = useMemo(() => {
    const stats = { total: 0, byType: {} as Record<string, number> }
    
    const countNodes = (node: BehaviorTreeNode) => {
      stats.total++
      stats.byType[node.type] = (stats.byType[node.type] || 0) + 1
      node.children?.forEach(countNodes)
    }
    
    countNodes(tree)
    return stats
  }, [tree])
  
  return (
    <div className={`flex flex-col h-full ${className}`}>
      {/* 工具栏 */}
      <div className="flex items-center justify-between p-3 border-b border-gray-100 bg-white/50">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <GitBranch className="w-4 h-4 text-blue-500" />
            <span>共 <strong className="text-gray-900">{nodeStats.total}</strong> 个节点</span>
          </div>
          <div className="h-4 w-px bg-gray-200" />
          <div className="flex items-center gap-2 text-xs text-gray-500">
            {Object.entries(nodeStats.byType).map(([type, count]) => {
              const config = NODE_TYPE_CONFIG[type]
              return (
                <span key={type} className={`${config?.color || 'text-gray-600'}`}>
                  {config?.label || type}: {count}
                </span>
              )
            })}
          </div>
        </div>
        
        <div className="flex items-center gap-1">
          <button
            onClick={() => setScale(Math.max(0.5, scale - 0.1))}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            title="缩小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="text-xs text-gray-500 w-12 text-center">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={() => setScale(Math.min(1.5, scale + 0.1))}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            title="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            onClick={() => setScale(1)}
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            title="重置"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      {/* 图例 */}
      <div className="p-3 border-b border-gray-100">
        <Legend />
      </div>
      
      {/* 树形结构 */}
      <div className="flex-1 overflow-auto p-4 bg-gradient-to-br from-gray-50 to-white">
        <div
          style={{
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            transition: 'transform 0.2s ease',
          }}
        >
          <TreeNode node={tree} />
        </div>
      </div>
    </div>
  )
}

export default BehaviorTreeView
