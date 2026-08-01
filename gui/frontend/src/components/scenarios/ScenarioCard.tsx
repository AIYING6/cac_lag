/**
 * 场景卡片组件
 */
import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Play,
  Edit,
  Copy,
  Trash2,
  Download,
  Eye,
  MoreHorizontal,
  Clock,
  HardDrive,
  FileCode,
} from 'lucide-react'
import type { ScenarioFile } from '@/services/scenarioService'

// ============================================================
//                        类型定义
// ============================================================

export interface ScenarioCardProps {
  scenario: ScenarioFile
  isSelected?: boolean
  onSelect?: () => void
  onTrain?: () => void
  onEdit?: () => void
  onView?: () => void
  onCopy?: () => void
  onDownload?: () => void
  onDelete?: () => void
  showActions?: boolean
  compact?: boolean
}

// ============================================================
//                        工具函数
// ============================================================

const parseScenarioMeta = (path: string) => {
  const lower = path.toLowerCase()
  const fileName = path.split('/').pop()?.replace('.yaml', '') || ''

  const tags: Array<{ label: string; color: string }> = []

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

const formatSize = (size: number) => {
  if (size < 1024) return `${size}B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)}KB`
  return `${(size / (1024 * 1024)).toFixed(2)}MB`
}

const formatDate = (time: string) => {
  const now = new Date()
  const date = new Date(time)
  const diffMs = now.getTime() - date.getTime()
  const diffDay = Math.floor(diffMs / 86400000)

  if (diffDay === 0) return '今天'
  if (diffDay === 1) return '昨天'
  if (diffDay < 7) return `${diffDay}天前`
  return date.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}

// ============================================================
//                        主组件
// ============================================================

export default function ScenarioCard({
  scenario,
  onTrain,
  onEdit,
  onView,
  onCopy,
  onDownload,
  onDelete,
  showActions = true,
}: ScenarioCardProps) {
  const [showMenu, setShowMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const { fileName, tags } = parseScenarioMeta(scenario.path)

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowMenu(false)
      }
    }
    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMenu])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      className="relative bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl hover:border-blue-100 transition-all duration-300 group overflow-hidden flex flex-col"
    >
      {/* 顶部色线 */}
      <div className="h-1 bg-gradient-to-r from-blue-500 to-indigo-500 opacity-40 group-hover:opacity-100 transition-opacity duration-300" />

      <div className="p-4 flex-1 flex flex-col">
        {/* 图标 + 标签 + 菜单 */}
        <div className="flex items-start justify-between mb-3">
          <motion.div
            whileHover={{ scale: 1.1, rotate: 5 }}
            className="p-2.5 rounded-xl bg-blue-500/10 flex-shrink-0"
          >
            <FileCode className="w-5 h-5 text-blue-600" />
          </motion.div>

          <div className="flex items-center gap-1.5">
            <div className="flex items-center gap-1.5 flex-wrap justify-end max-w-[70%]">
              {tags.map((tag, i) => (
                <span
                  key={i}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ring-1 ring-inset ${tag.color}`}
                >
                  {tag.label}
                </span>
              ))}
            </div>

            {showActions && (
              <div className="relative flex-shrink-0" ref={menuRef}>
                <button
                  onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu) }}
                  className={`p-1 rounded-md transition-all duration-150 ${
                    showMenu
                      ? 'bg-gray-100 text-gray-600'
                      : 'opacity-0 group-hover:opacity-100 hover:bg-gray-100 text-gray-400 hover:text-gray-600'
                  }`}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>

                <AnimatePresence>
                  {showMenu && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      className="absolute right-0 top-7 z-30 w-40 bg-white rounded-xl shadow-xl border border-gray-100 py-1 text-sm"
                    >
                      <MenuBtn icon={Eye} label="预览" onClick={() => { setShowMenu(false); onView?.() }} />
                      <MenuBtn icon={Copy} label="复制路径" onClick={() => { setShowMenu(false); onCopy?.() }} />
                      <MenuBtn icon={Download} label="下载" onClick={() => { setShowMenu(false); onDownload?.() }} />
                      <div className="my-1 mx-2 border-t border-gray-100" />
                      <MenuBtn icon={Trash2} label="删除" danger onClick={() => { setShowMenu(false); onDelete?.() }} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </div>

        {/* 名称 */}
        <h3 className="text-[15px] font-bold text-gray-900 line-clamp-1 group-hover:text-blue-600 transition-colors mb-1">
          {fileName}
        </h3>

        {/* 元信息 */}
        <div className="flex items-center gap-3 text-[11px] text-gray-400 mt-auto mb-3">
          <span className="flex items-center gap-1">
            <HardDrive className="w-3 h-3" />
            {formatSize(scenario.size)}
          </span>
          <span className="w-px h-3 bg-gray-200" />
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formatDate(scenario.modified_time)}
          </span>
        </div>

        {/* 底部操作 */}
        {showActions && (
          <div className="flex items-center justify-between pt-3 border-t border-gray-100">
            <div className="flex items-center gap-1">
              <button
                onClick={(e) => { e.stopPropagation(); onTrain?.() }}
                className="px-2.5 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 rounded-md flex items-center gap-1 transition-colors"
              >
                <Play className="w-3 h-3" />
                训练
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); onEdit?.() }}
                className="px-2.5 py-1 text-[11px] font-medium text-gray-500 hover:bg-gray-50 rounded-md flex items-center gap-1 transition-colors"
              >
                <Edit className="w-3 h-3" />
                编辑
              </button>
            </div>
            <span className="text-[10px] text-gray-300 group-hover:text-blue-500 flex items-center gap-0.5 transition-colors cursor-pointer" onClick={(e) => { e.stopPropagation(); onView?.() }}>
              <Eye className="w-3 h-3" />
              预览
            </span>
          </div>
        )}
      </div>
    </motion.div>
  )
}

// ============================================================
//                    下拉菜单按钮子组件
// ============================================================

function MenuBtn({ icon: Icon, label, onClick, danger }: {
  icon: any; label: string; onClick: () => void; danger?: boolean
}) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick() }}
      className={`w-full px-3 py-1.5 text-left flex items-center gap-2 transition-colors ${
        danger
          ? 'text-red-600 hover:bg-red-50'
          : 'text-gray-600 hover:bg-gray-50'
      }`}
    >
      <Icon className={`w-3.5 h-3.5 ${danger ? 'text-red-400' : 'text-gray-400'}`} />
      <span className="text-xs">{label}</span>
    </button>
  )
}
