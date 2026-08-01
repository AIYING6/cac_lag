/**
 * 场景编辑页面。
 * 业务逻辑和步骤组件统一由 EditorContext 管理。
 */
import { useEffect, useRef, useState, useCallback, type MouseEvent as ReactMouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  Save,
  FileText,
  Settings,
  Plane,
  Award,
  Zap,
  CheckCircle,
  Loader2,
  Code2,
  Copy,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import {
  EditorProvider,
  useEditor,
  StepBasicSetup,
  StepSimConfig,
  StepAircraftConfig,
  StepRewardConfig,
  StepAdvancedFeatures,
  StepPreview,
} from '@/components/scenarios/editor'

// ============================================================
// 步骤定义
// ============================================================

const STEPS = [
  { id: 1, name: '基础设置', icon: FileText, description: '选择场景类型与对抗模式' },
  { id: 2, name: '仿真参数', icon: Settings, description: '配置仿真与任务参数' },
  { id: 3, name: '飞机配置', icon: Plane, description: '配置参战飞机' },
  { id: 4, name: '高级功能', icon: Zap, description: '配置传感器、编队、战术与规划' },
  { id: 5, name: '奖励配置', icon: Award, description: '配置终止条件与奖励参数' },
  { id: 6, name: '预览保存', icon: CheckCircle, description: '检查并保存 YAML 配置' },
]

// ============================================================
// 内部组件
// ============================================================

function EditorContent() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {
    currentStep,
    setCurrentStep,
    isLoading,
    editPath,
    handleNext,
    handlePrevious,
    saveMutation,
    showSaveSuccessModal,
    setShowSaveSuccessModal,
    filePath,
    generateYamlContent,
  } = useEditor()
  const [isPreviewOpen, setIsPreviewOpen] = useState(true)
  const [isPreviewCollapsed, setIsPreviewCollapsed] = useState(true)
  const [isPreviewDragging, setIsPreviewDragging] = useState(false)
  const [isPreviewResizing, setIsPreviewResizing] = useState(false)
  const [previewPos, setPreviewPos] = useState<{ x: number; y: number } | null>(null)
  const [previewSize, setPreviewSize] = useState({ width: 440, height: 420 })
  const previewRef = useRef<HTMLDivElement | null>(null)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const resizeStartRef = useRef({ x: 0, y: 0, width: 440, height: 420 })
  const yamlContent = generateYamlContent()
  const yamlLines = yamlContent.split('\n')
  const isEmbedded = searchParams.get('embedded') === '1'

  const notifyHost = useCallback((type: string, payload?: Record<string, unknown>) => {
    if (!isEmbedded || typeof window === 'undefined' || window.parent === window) return
    window.parent.postMessage({ source: 'cac-scenario-editor', type, ...payload }, window.location.origin)
  }, [isEmbedded])

  const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
  const getMinPreviewWidth = useCallback(() => Math.min(320, window.innerWidth - 16), [])
  const getMinPreviewHeight = useCallback(() => Math.min(220, window.innerHeight - 88), [])
  const getMaxPreviewWidth = useCallback(() => Math.max(getMinPreviewWidth(), window.innerWidth - 16), [getMinPreviewWidth])
  const getMaxPreviewHeight = useCallback(() => Math.max(getMinPreviewHeight(), window.innerHeight - 80), [getMinPreviewHeight])

  const getPreviewBounds = useCallback(() => {
    const panelWidth = previewRef.current?.offsetWidth ?? previewSize.width
    const panelHeight = previewRef.current?.offsetHeight ?? 460
    const minX = 8
    const minY = 72
    const maxX = Math.max(minX, window.innerWidth - panelWidth - 8)
    const maxY = Math.max(minY, window.innerHeight - panelHeight - 8)
    return { minX, minY, maxX, maxY }
  }, [previewSize.width])

  useEffect(() => {
    setPreviewPos(prev => {
      if (prev) return prev
      const width = 420
      return { x: Math.max(8, window.innerWidth - width - 24), y: 110 }
    })
  }, [getMaxPreviewHeight, getMaxPreviewWidth, getMinPreviewHeight, getMinPreviewWidth, getPreviewBounds])

  useEffect(() => {
    const onResize = () => {
      setPreviewSize(prev => ({
        width: clamp(prev.width, getMinPreviewWidth(), getMaxPreviewWidth()),
        height: clamp(prev.height, getMinPreviewHeight(), getMaxPreviewHeight()),
      }))
      setPreviewPos(prev => {
        if (!prev) return prev
        const { minX, minY, maxX, maxY } = getPreviewBounds()
        return {
          x: clamp(prev.x, minX, maxX),
          y: clamp(prev.y, minY, maxY),
        }
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [getMaxPreviewHeight, getMaxPreviewWidth, getMinPreviewHeight, getMinPreviewWidth, getPreviewBounds])

  useEffect(() => {
    if (!isPreviewDragging) return

    const onMouseMove = (e: MouseEvent) => {
      const { minX, minY, maxX, maxY } = getPreviewBounds()
      setPreviewPos({
        x: clamp(e.clientX - dragOffsetRef.current.x, minX, maxX),
        y: clamp(e.clientY - dragOffsetRef.current.y, minY, maxY),
      })
    }

    const onMouseUp = () => {
      setIsPreviewDragging(false)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [isPreviewDragging, getPreviewBounds])

  const handlePreviewDragStart = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!previewRef.current) return
    const rect = previewRef.current.getBoundingClientRect()
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
    setIsPreviewDragging(true)
    e.preventDefault()
  }

  useEffect(() => {
    if (!isPreviewResizing) return

    const onMouseMove = (e: MouseEvent) => {
      if (!previewPos) return
      const minWidth = getMinPreviewWidth()
      const minHeight = getMinPreviewHeight()
      const maxWidth = Math.max(minWidth, window.innerWidth - previewPos.x - 8)
      const maxHeight = Math.max(minHeight, window.innerHeight - previewPos.y - 8)

      const nextWidth = clamp(
        resizeStartRef.current.width + (e.clientX - resizeStartRef.current.x),
        minWidth,
        maxWidth
      )
      const nextHeight = clamp(
        resizeStartRef.current.height + (e.clientY - resizeStartRef.current.y),
        minHeight,
        maxHeight
      )
      setPreviewSize({ width: nextWidth, height: nextHeight })
    }

    const onMouseUp = () => setIsPreviewResizing(false)

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [isPreviewResizing, previewPos, getMinPreviewHeight, getMinPreviewWidth])

  const handlePreviewResizeStart = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.stopPropagation()
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      width: previewRef.current?.offsetWidth ?? previewSize.width,
      height: previewRef.current?.offsetHeight ?? previewSize.height,
    }
    setIsPreviewResizing(true)
  }

  useEffect(() => {
    if (!showSaveSuccessModal || !filePath) return
    // 通知父页面场景已保存
    notifyHost('scenario-saved', {
      filePath,
    })
  }, [filePath, notifyHost, showSaveSuccessModal])

  // ==================== 加载状态 ====================
  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-cyan-400 mx-auto mb-3" />
          <p className="text-slate-400">正在加载场景...</p>
        </div>
      </div>
    )
  }

  const currentStepInfo = STEPS[currentStep - 1]

  // ==================== 渲染步骤内容 ====================
  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return <StepBasicSetup />
      case 2:
        return <StepSimConfig />
      case 3:
        return <StepAircraftConfig />
      case 4:
        return <StepAdvancedFeatures />
      case 5:
        return <StepRewardConfig />
      case 6:
        return <StepPreview />
      default:
        return null
    }
  }

  const handleCopyYaml = () => {
    if (!navigator?.clipboard?.writeText) {
      toast.error('当前浏览器不支持剪贴板')
      return
    }

    void navigator.clipboard
      .writeText(yamlContent)
      .then(() => toast.success('YAML 已复制'))
      .catch(() => toast.error('复制失败'))
  }

  return (
    <div className="min-h-screen bg-slate-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* ===== 顶部区域 ===== */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                if (isEmbedded) {
                  notifyHost('close')
                  return
                }
                navigate('/scenarios')
              }}
              className="p-2.5 hover:bg-slate-800 rounded-xl transition-all text-slate-400 hover:text-slate-200"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                <div className="p-2 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl">
                  <FileText className="w-5 h-5 text-white" />
                </div>
                {editPath ? '编辑场景' : '新建场景'}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsPreviewOpen(v => !v)}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg border border-slate-700 hover:border-slate-600 transition-all text-xs font-medium"
            >
              {isPreviewOpen ? '隐藏 YAML 窗口' : '显示 YAML 窗口'}
            </button>
            <div className="text-sm text-slate-400">
              步骤 <span className="font-bold text-cyan-400">{currentStep}</span> / {STEPS.length}
            </div>
          </div>
        </div>

        {/* ===== 步骤指示器 ===== */}
        <div className="mb-6 bg-slate-800/80 backdrop-blur-xl rounded-2xl p-4 border border-slate-700/50 shadow-xl">
          <div className="flex items-center justify-between">
            {STEPS.map((step, index) => {
              const isActive = currentStep === step.id
              const isCompleted = currentStep > step.id
              const isAccessible = isCompleted || isActive
              const Icon = step.icon

              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center flex-1 group relative">
                    <button
                      onClick={() => isAccessible && setCurrentStep(step.id)}
                      disabled={!isAccessible}
                      title={step.description}
                      className={`
                        relative flex items-center justify-center w-12 h-12 rounded-2xl transition-all duration-300
                        ${
                          isActive
                            ? 'bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/30 scale-110'
                            : isCompleted
                              ? 'bg-gradient-to-br from-emerald-500 to-green-600 text-white cursor-pointer hover:scale-105 hover:shadow-lg hover:shadow-emerald-500/20'
                              : 'bg-slate-700 text-slate-500'
                        }
                      `}
                    >
                      {isCompleted && !isActive ? (
                        <CheckCircle className="w-5 h-5" />
                      ) : (
                        <Icon className="w-5 h-5" />
                      )}
                      {isActive && <span className="absolute inset-0 rounded-2xl animate-ping bg-cyan-400/20" />}
                    </button>
                    <p
                      className={`text-xs mt-2 text-center font-medium transition-colors ${
                        isActive ? 'text-cyan-400' : isCompleted ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {step.name}
                    </p>
                    <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10">
                      <div className="bg-slate-800 text-slate-200 text-[10px] px-2 py-1 rounded-md whitespace-nowrap shadow-lg border border-slate-700">
                        {step.description}
                      </div>
                    </div>
                  </div>
                  {index < STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-1 mx-2 rounded-full transition-colors duration-300 ${
                        currentStep > step.id ? 'bg-gradient-to-r from-emerald-500 to-green-500' : 'bg-slate-700'
                      }`}
                    />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* ===== 步骤内容 ===== */}
        <div className="bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl p-6 mb-6">
          <div className="mb-6 pb-4 border-b border-slate-700/50">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-xl ${
                  currentStep === 6
                    ? 'bg-gradient-to-br from-emerald-500 to-green-600'
                    : 'bg-gradient-to-br from-cyan-500 to-blue-600'
                }`}
              >
                {(() => {
                  const Icon = currentStepInfo.icon
                  return <Icon className="w-5 h-5 text-white" />
                })()}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-100">{currentStepInfo.name}</h2>
                <p className="text-sm text-slate-400">{currentStepInfo.description}</p>
              </div>
            </div>
          </div>
          {renderStepContent()}
        </div>

        {/* ===== 底部导航 ===== */}
        <div className="flex items-center justify-between bg-slate-800/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl p-4">
          <button
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className="px-5 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl flex items-center gap-2 font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
          >
            <ArrowLeft className="w-4 h-4" /> 上一步
          </button>
          <div className="hidden sm:flex items-center gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i + 1 === currentStep ? 'w-6 bg-cyan-500' : i + 1 < currentStep ? 'bg-emerald-500' : 'bg-slate-600'
                }`}
              />
            ))}
          </div>
          {currentStep < STEPS.length ? (
            <button
              onClick={handleNext}
              className="px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl flex items-center gap-2 font-medium shadow-lg shadow-cyan-500/25 hover:shadow-xl hover:shadow-cyan-500/30 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
            >
              下一步<ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white rounded-xl flex items-center gap-2 font-semibold shadow-lg shadow-emerald-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0"
            >
              {saveMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> 保存中...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" /> 保存场景
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ===== 可拖动 YAML 浮窗 ===== */}
      {isPreviewOpen && previewPos && (
        <div
          ref={previewRef}
          className={`fixed z-[60] bg-[#111827] rounded-2xl shadow-2xl border border-gray-700 overflow-hidden flex flex-col ${
            isPreviewDragging || isPreviewResizing ? 'select-none' : ''
          }`}
          style={{
            left: previewPos.x,
            top: previewPos.y,
            width: previewSize.width,
            ...(isPreviewCollapsed ? {} : { height: previewSize.height }),
            maxWidth: 'calc(100vw - 16px)',
            maxHeight: 'calc(100vh - 80px)',
          }}
        >
          <div className="px-4 py-3 border-b border-gray-700 flex items-center justify-between">
            <div
              onMouseDown={handlePreviewDragStart}
              className="flex items-center gap-2 text-gray-100 cursor-move"
              title="拖动窗口"
            >
              <Code2 className="w-4 h-4 text-emerald-400" />
              <span className="font-semibold text-sm">实时 YAML 预览</span>
              <span className="hidden sm:inline text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                自动更新
              </span>
              <span className="hidden lg:inline text-[11px] text-gray-400">{yamlLines.length} 行</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsPreviewCollapsed(v => !v)}
                className="px-2 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs flex items-center gap-1 border border-gray-600"
              >
                {isPreviewCollapsed ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    展开
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    收起
                  </>
                )}
              </button>
              <button
                onClick={handleCopyYaml}
                className="px-2.5 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs flex items-center gap-1.5 border border-gray-600"
              >
                <Copy className="w-3.5 h-3.5" />
                复制
              </button>
              <button
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600"
                title="关闭窗口"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {!isPreviewCollapsed && (
            <div className="overflow-auto p-4 flex-1 min-h-0">
              <pre className="text-sm font-mono leading-relaxed">
                {yamlLines.map((line, i) => {
                  const isComment = line.trim().startsWith('#')
                  const hasColon = line.includes(':')
                  const key = hasColon ? line.split(':')[0] : ''
                  const value = hasColon ? line.slice(line.indexOf(':') + 1) : ''

                  if (isComment) return <div key={i} className="text-gray-500">{line}</div>

                  if (hasColon) {
                    return (
                      <div key={i}>
                        <span className="text-sky-400">{key}</span>
                        <span className="text-gray-500">:</span>
                        <span
                          className={`${
                            value.trim() === 'true'
                              ? 'text-emerald-400'
                              : value.trim() === 'false'
                                ? 'text-rose-400'
                                : /^-?\d+\.?\d*$/.test(value.trim())
                                  ? 'text-amber-400'
                                  : value.trim().startsWith('[')
                                    ? 'text-violet-400'
                                    : 'text-gray-300'
                          }`}
                        >
                          {value}
                        </span>
                      </div>
                    )
                  }

                  return <div key={i} className="text-gray-300">{line || ' '}</div>
                })}
              </pre>
            </div>
          )}
          {!isPreviewCollapsed && (
            <button
              type="button"
              onMouseDown={handlePreviewResizeStart}
              className="absolute right-0 bottom-0 w-4 h-4 cursor-se-resize bg-gradient-to-br from-transparent via-gray-500/30 to-gray-400/70"
              title="拖拽调整窗口大小"
              aria-label="拖拽调整窗口大小"
            />
          )}
        </div>
      )}

      {/* ===== 保存成功弹窗 ===== */}
      {showSaveSuccessModal && (
        <div
          className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-[70] p-4"
          onClick={() => setShowSaveSuccessModal(false)}
        >
          <div
            className="bg-slate-800 rounded-2xl shadow-2xl max-w-md w-full animate-in zoom-in-95 fade-in duration-200 border border-slate-700"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-6 text-center">
              <div className="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-emerald-400 to-green-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <CheckCircle className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-xl font-bold text-slate-100 mb-2">保存成功</h2>
              <p className="text-slate-400 mb-4">场景配置已保存。</p>
              <div className="bg-slate-900 rounded-xl p-3 mb-6 border border-slate-700">
                <p className="font-mono text-sm text-cyan-400 break-all">{filePath}</p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowSaveSuccessModal(false)}
                  className="flex-1 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-xl font-medium transition-colors"
                >
                  继续编辑
                </button>
                <button
                  onClick={() => {
                    setShowSaveSuccessModal(false)
                    if (isEmbedded) {
                      notifyHost('close')
                      return
                    }
                    navigate('/scenarios')
                  }}
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white rounded-xl font-medium transition-all shadow-md shadow-cyan-500/25"
                >
                  返回列表
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
// 页面入口
// ============================================================

export default function ScenarioEditorPage() {
  return (
    <EditorProvider>
      <EditorContent />
    </EditorProvider>
  )
}
