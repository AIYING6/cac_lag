/**
 * 场景可视化预览组件
 * 优化版：更精美的渲染效果、更好的交互体验
 */
import { useRef, useEffect, useCallback, useState } from 'react'
import { ZoomIn, ZoomOut, Move, Maximize2, Crosshair } from 'lucide-react'

// ============================================================
//                        类型定义
// ============================================================

export interface AircraftPosition {
  id: string
  coalition: 'Red' | 'Blue'
  longitude: number
  latitude: number
  altitude: number
  heading: number
  label?: string
}

export interface ScenarioVisualPreviewProps {
  aircrafts: AircraftPosition[]
  battleFieldCenter: [number, number, number]
  interactive?: boolean
  onAircraftMove?: (id: string, longitude: number, latitude: number) => void
  onAircraftSelect?: (id: string | null) => void
  selectedAircraftId?: string | null
  size?: 'small' | 'medium' | 'large'
  showGrid?: boolean
  showLabels?: boolean
  showAttackRange?: boolean
  attackRange?: number
  className?: string
}

// ============================================================
//                        常量定义
// ============================================================

const SIZE_CONFIG = {
  small: { width: 200, height: 150, fontSize: 10, aircraftSize: 12 },
  medium: { width: 400, height: 300, fontSize: 11, aircraftSize: 16 },
  large: { width: 600, height: 450, fontSize: 13, aircraftSize: 22 },
}

// 优化的配色方案
const COLORS = {
  grid: '#f1f5f9',
  gridMajor: '#e2e8f0',
  background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
  bgStart: '#f8fafc',
  bgEnd: '#f1f5f9',
  red: {
    fill: '#ef4444',
    stroke: '#b91c1c',
    glow: 'rgba(239, 68, 68, 0.25)',
    trail: 'rgba(239, 68, 68, 0.15)',
  },
  blue: {
    fill: '#3b82f6',
    stroke: '#1d4ed8',
    glow: 'rgba(59, 130, 246, 0.25)',
    trail: 'rgba(59, 130, 246, 0.15)',
  },
  center: '#8b5cf6',
  label: '#475569',
  labelBg: 'rgba(255, 255, 255, 0.9)',
  attackRange: 'rgba(239, 68, 68, 0.08)',
  attackRangeStroke: 'rgba(239, 68, 68, 0.25)',
  selected: '#f59e0b',
}

// ============================================================
//                        工具函数
// ============================================================

/**
 * 经纬度转画布坐标
 */
const geoToCanvas = (
  lon: number,
  lat: number,
  center: [number, number],
  scale: number,
  canvasWidth: number,
  canvasHeight: number,
  offset: { x: number; y: number }
): { x: number; y: number } => {
  // 1度经度约 111km * cos(lat)，1度纬度约 111km
  const lonDiff = (lon - center[0]) * 111 * Math.cos((center[1] * Math.PI) / 180)
  const latDiff = (lat - center[1]) * 111

  const x = canvasWidth / 2 + lonDiff * scale + offset.x
  const y = canvasHeight / 2 - latDiff * scale + offset.y // Y轴反转

  return { x, y }
}

/**
 * 画布坐标转经纬度
 */
const canvasToGeo = (
  x: number,
  y: number,
  center: [number, number],
  scale: number,
  canvasWidth: number,
  canvasHeight: number,
  offset: { x: number; y: number }
): { lon: number; lat: number } => {
  const lonDiff = (x - canvasWidth / 2 - offset.x) / scale / (111 * Math.cos((center[1] * Math.PI) / 180))
  const latDiff = -(y - canvasHeight / 2 - offset.y) / scale / 111

  return {
    lon: center[0] + lonDiff,
    lat: center[1] + latDiff,
  }
}

/**
 * 绘制飞机图标 - 更精美的设计
 */
const drawAircraft = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  heading: number,
  coalition: 'Red' | 'Blue',
  size: number,
  isSelected: boolean
) => {
  const colors = coalition === 'Red' ? COLORS.red : COLORS.blue
  const headingRad = ((heading - 90) * Math.PI) / 180 // 0度指向北

  ctx.save()
  ctx.translate(x, y)

  // 选中状态 - 脉冲光圈
  if (isSelected) {
    ctx.beginPath()
    ctx.arc(0, 0, size * 1.2, 0, Math.PI * 2)
    ctx.strokeStyle = COLORS.selected
    ctx.lineWidth = 2
    ctx.setLineDash([4, 4])
    ctx.stroke()
    ctx.setLineDash([])
    
    ctx.beginPath()
    ctx.arc(0, 0, size * 0.9, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(251, 191, 36, 0.15)'
    ctx.fill()
  }

  // 航向尾迹
  ctx.rotate(headingRad)
  ctx.beginPath()
  ctx.moveTo(-size * 0.3, 0)
  ctx.lineTo(-size * 1.5, 0)
  const trailGradient = ctx.createLinearGradient(-size * 0.3, 0, -size * 1.5, 0)
  trailGradient.addColorStop(0, colors.trail)
  trailGradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.strokeStyle = trailGradient
  ctx.lineWidth = size * 0.15
  ctx.lineCap = 'round'
  ctx.stroke()

  // 外层光晕
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2)
  ctx.fillStyle = colors.glow
  ctx.fill()

  // 飞机形状 - 更流线型的设计
  ctx.beginPath()
  ctx.moveTo(size * 0.5, 0) // 机头
  ctx.quadraticCurveTo(size * 0.2, -size * 0.15, -size * 0.1, -size * 0.3) // 左翼前缘
  ctx.lineTo(-size * 0.35, -size * 0.35) // 左翼尖
  ctx.lineTo(-size * 0.2, -size * 0.1) // 左翼后缘
  ctx.lineTo(-size * 0.25, 0) // 机尾
  ctx.lineTo(-size * 0.2, size * 0.1) // 右翼后缘
  ctx.lineTo(-size * 0.35, size * 0.35) // 右翼尖
  ctx.lineTo(-size * 0.1, size * 0.3) // 右翼前缘
  ctx.quadraticCurveTo(size * 0.2, size * 0.15, size * 0.5, 0) // 机头
  ctx.closePath()

  // 渐变填充
  const fillGradient = ctx.createLinearGradient(-size * 0.3, -size * 0.3, size * 0.3, size * 0.3)
  fillGradient.addColorStop(0, colors.fill)
  fillGradient.addColorStop(1, colors.stroke)
  ctx.fillStyle = fillGradient
  ctx.fill()

  // 描边
  ctx.strokeStyle = colors.stroke
  ctx.lineWidth = 1
  ctx.stroke()

  // 航向指示箭头
  ctx.beginPath()
  ctx.moveTo(size * 0.55, 0)
  ctx.lineTo(size * 0.85, 0)
  ctx.moveTo(size * 0.75, -size * 0.1)
  ctx.lineTo(size * 0.85, 0)
  ctx.lineTo(size * 0.75, size * 0.1)
  ctx.strokeStyle = colors.stroke
  ctx.lineWidth = 1.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.restore()
}

/**
 * 绘制网格 - 更优雅的点阵样式
 */
const drawGrid = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scale: number,
  offset: { x: number; y: number }
) => {
  const gridSize = 10 * scale // 10km 网格

  // 绘制点阵而非线条，更现代的视觉效果
  const startX = (offset.x % gridSize) - gridSize
  const startY = (offset.y % gridSize) - gridSize

  ctx.fillStyle = COLORS.grid
  
  for (let x = startX; x < width + gridSize; x += gridSize) {
    for (let y = startY; y < height + gridSize; y += gridSize) {
      ctx.beginPath()
      ctx.arc(x, y, 1.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // 主网格点 (50km) - 更大的点
  const majorGridSize = 50 * scale
  ctx.fillStyle = COLORS.gridMajor

  const majorStartX = (offset.x % majorGridSize) - majorGridSize
  const majorStartY = (offset.y % majorGridSize) - majorGridSize

  for (let x = majorStartX; x < width + majorGridSize; x += majorGridSize) {
    for (let y = majorStartY; y < height + majorGridSize; y += majorGridSize) {
      ctx.beginPath()
      ctx.arc(x, y, 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

/**
 * 绘制战场中心标记 - 更精致的设计
 */
const drawCenter = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) => {
  // 外圈虚线
  ctx.strokeStyle = COLORS.center
  ctx.lineWidth = 1
  ctx.setLineDash([3, 3])
  ctx.beginPath()
  ctx.arc(x, y, size * 1.2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // 十字准星 - 带间隙
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.lineTo(x - size * 0.3, y)
  ctx.moveTo(x + size * 0.3, y)
  ctx.lineTo(x + size, y)
  ctx.moveTo(x, y - size)
  ctx.lineTo(x, y - size * 0.3)
  ctx.moveTo(x, y + size * 0.3)
  ctx.lineTo(x, y + size)
  ctx.stroke()

  // 中心点
  ctx.beginPath()
  ctx.arc(x, y, 3, 0, Math.PI * 2)
  ctx.fillStyle = COLORS.center
  ctx.fill()
}

/**
 * 绘制攻击范围
 */
const drawAttackRange = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  range: number,
  scale: number
) => {
  const radius = range * scale / 1000 // 转换为km然后乘以缩放

  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = COLORS.attackRange
  ctx.fill()
  ctx.strokeStyle = COLORS.attackRangeStroke
  ctx.lineWidth = 1
  ctx.setLineDash([5, 5])
  ctx.stroke()
  ctx.setLineDash([])
}

// ============================================================
//                        主组件
// ============================================================

export default function ScenarioVisualPreview({
  aircrafts,
  battleFieldCenter,
  interactive = false,
  onAircraftMove,
  onAircraftSelect,
  selectedAircraftId,
  size = 'medium',
  showGrid = true,
  showLabels = true,
  showAttackRange = false,
  attackRange = 14000,
  className = '',
}: ScenarioVisualPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  
  const config = SIZE_CONFIG[size]
  
  // 交互状态
  const [scale, setScale] = useState(5) // 每km多少像素
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [draggingAircraft, setDraggingAircraft] = useState<string | null>(null)
  const [isPanning, setIsPanning] = useState(false)

  // 自动计算初始缩放
  useEffect(() => {
    if (aircrafts.length === 0) return

    // 计算飞机的经纬度范围
    const lons = aircrafts.map(a => a.longitude)
    const lats = aircrafts.map(a => a.latitude)
    const lonRange = Math.max(...lons) - Math.min(...lons)
    const latRange = Math.max(...lats) - Math.min(...lats)
    
    // 转换为 km
    const kmLon = lonRange * 111 * Math.cos((battleFieldCenter[1] * Math.PI) / 180)
    const kmLat = latRange * 111
    
    const maxRange = Math.max(kmLon, kmLat, 20) // 最小显示 20km 范围
    
    // 计算合适的缩放比例
    const targetScale = Math.min(config.width, config.height) / (maxRange * 1.5)
    setScale(Math.max(2, Math.min(20, targetScale)))
  }, [aircrafts, battleFieldCenter, config])

  // 绘制函数
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const { width, height } = config

    // 设置高 DPI
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    ctx.scale(dpr, dpr)

    // 渐变背景
    const bgGradient = ctx.createLinearGradient(0, 0, width, height)
    bgGradient.addColorStop(0, COLORS.bgStart)
    bgGradient.addColorStop(1, COLORS.bgEnd)
    ctx.fillStyle = bgGradient
    ctx.fillRect(0, 0, width, height)

    // 绘制网格
    if (showGrid) {
      drawGrid(ctx, width, height, scale, offset)
    }

    // 战场中心
    const center = geoToCanvas(
      battleFieldCenter[0],
      battleFieldCenter[1],
      [battleFieldCenter[0], battleFieldCenter[1]],
      scale,
      width,
      height,
      offset
    )
    drawCenter(ctx, center.x, center.y, 15)

    // 绘制飞机
    aircrafts.forEach(aircraft => {
      const pos = geoToCanvas(
        aircraft.longitude,
        aircraft.latitude,
        [battleFieldCenter[0], battleFieldCenter[1]],
        scale,
        width,
        height,
        offset
      )

      // 攻击范围（仅红方）
      if (showAttackRange && aircraft.coalition === 'Red') {
        drawAttackRange(ctx, pos.x, pos.y, attackRange, scale)
      }

      // 飞机图标
      drawAircraft(
        ctx,
        pos.x,
        pos.y,
        aircraft.heading,
        aircraft.coalition,
        config.aircraftSize,
        aircraft.id === selectedAircraftId
      )

      // 标签 - 带背景的样式
      if (showLabels) {
        const label = aircraft.label || aircraft.id
        ctx.font = `600 ${config.fontSize}px Inter, system-ui, sans-serif`
        const textWidth = ctx.measureText(label).width
        const labelX = pos.x
        const labelY = pos.y + config.aircraftSize + config.fontSize + 4
        
        // 标签背景
        ctx.fillStyle = COLORS.labelBg
        ctx.beginPath()
        ctx.roundRect(labelX - textWidth / 2 - 4, labelY - config.fontSize + 2, textWidth + 8, config.fontSize + 4, 4)
        ctx.fill()
        
        // 标签文字
        ctx.fillStyle = aircraft.coalition === 'Red' ? '#dc2626' : '#2563eb'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText(label, labelX, labelY + 3)
      }
    })

    // 比例尺 - 更精致的设计
    const scaleBarLength = 60
    const scaleKm = scaleBarLength / scale
    const scaleY = height - 15
    const scaleX = 15
    
    // 比例尺背景
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
    ctx.beginPath()
    ctx.roundRect(scaleX - 5, scaleY - 18, scaleBarLength + 50, 25, 6)
    ctx.fill()
    
    // 比例尺线
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(scaleX, scaleY)
    ctx.lineTo(scaleX + scaleBarLength, scaleY)
    // 端点标记
    ctx.moveTo(scaleX, scaleY - 4)
    ctx.lineTo(scaleX, scaleY + 4)
    ctx.moveTo(scaleX + scaleBarLength, scaleY - 4)
    ctx.lineTo(scaleX + scaleBarLength, scaleY + 4)
    ctx.stroke()
    
    // 比例尺文字
    ctx.fillStyle = '#475569'
    ctx.font = '600 10px Inter, system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${scaleKm.toFixed(1)} km`, scaleX + scaleBarLength + 8, scaleY)
  }, [aircrafts, battleFieldCenter, scale, offset, config, showGrid, showLabels, showAttackRange, attackRange, selectedAircraftId])

  // 重绘
  useEffect(() => {
    draw()
  }, [draw])

  // 查找点击的飞机
  const findAircraftAtPosition = useCallback(
    (clientX: number, clientY: number): string | null => {
      const canvas = canvasRef.current
      if (!canvas) return null

      const rect = canvas.getBoundingClientRect()
      const x = clientX - rect.left
      const y = clientY - rect.top

      for (const aircraft of aircrafts) {
        const pos = geoToCanvas(
          aircraft.longitude,
          aircraft.latitude,
          [battleFieldCenter[0], battleFieldCenter[1]],
          scale,
          config.width,
          config.height,
          offset
        )

        const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2)
        if (distance < config.aircraftSize) {
          return aircraft.id
        }
      }

      return null
    },
    [aircrafts, battleFieldCenter, scale, config, offset]
  )

  // 鼠标事件处理
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!interactive) return

      const aircraftId = findAircraftAtPosition(e.clientX, e.clientY)
      
      if (aircraftId) {
        setDraggingAircraft(aircraftId)
        onAircraftSelect?.(aircraftId)
      } else {
        setIsPanning(true)
        onAircraftSelect?.(null)
      }

      setIsDragging(true)
      setDragStart({ x: e.clientX, y: e.clientY })
    },
    [interactive, findAircraftAtPosition, onAircraftSelect]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging || !interactive) return

      const dx = e.clientX - dragStart.x
      const dy = e.clientY - dragStart.y

      if (draggingAircraft && onAircraftMove) {
        const canvas = canvasRef.current
        if (!canvas) return

        const rect = canvas.getBoundingClientRect()
        const x = e.clientX - rect.left
        const y = e.clientY - rect.top

        const geo = canvasToGeo(
          x,
          y,
          [battleFieldCenter[0], battleFieldCenter[1]],
          scale,
          config.width,
          config.height,
          offset
        )

        onAircraftMove(draggingAircraft, geo.lon, geo.lat)
      } else if (isPanning) {
        setOffset(prev => ({
          x: prev.x + dx,
          y: prev.y + dy,
        }))
      }

      setDragStart({ x: e.clientX, y: e.clientY })
    },
    [isDragging, interactive, dragStart, draggingAircraft, isPanning, battleFieldCenter, scale, config, offset, onAircraftMove]
  )

  const handleMouseUp = useCallback(() => {
    setIsDragging(false)
    setDraggingAircraft(null)
    setIsPanning(false)
  }, [])

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!interactive) return
      e.preventDefault()

      const delta = e.deltaY > 0 ? 0.9 : 1.1
      setScale(prev => Math.max(1, Math.min(50, prev * delta)))
    },
    [interactive]
  )

  // 控制按钮
  const handleZoomIn = () => setScale(prev => Math.min(50, prev * 1.2))
  const handleZoomOut = () => setScale(prev => Math.max(1, prev / 1.2))
  const handleReset = () => {
    setScale(5)
    setOffset({ x: 0, y: 0 })
  }

  return (
    <div 
      ref={containerRef}
      className={`relative rounded-2xl overflow-hidden bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200/80 shadow-inner ${className}`}
      style={{ width: config.width, height: config.height }}
    >
      <canvas
        ref={canvasRef}
        className={`${interactive ? 'cursor-crosshair' : ''} ${isPanning ? 'cursor-grabbing' : ''} ${draggingAircraft ? 'cursor-move' : ''}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      />

      {/* 控制按钮 - 更现代的设计 */}
      {interactive && (
        <div className="absolute top-3 right-3 flex flex-col gap-1.5 bg-white/80 backdrop-blur-sm p-1.5 rounded-xl shadow-sm border border-slate-200/80">
          <button
            onClick={handleZoomIn}
            className="p-2 hover:bg-slate-100 rounded-lg transition-all hover:scale-105 active:scale-95"
            title="放大"
          >
            <ZoomIn className="w-4 h-4 text-slate-600" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-2 hover:bg-slate-100 rounded-lg transition-all hover:scale-105 active:scale-95"
            title="缩小"
          >
            <ZoomOut className="w-4 h-4 text-slate-600" />
          </button>
          <div className="w-full h-px bg-slate-200" />
          <button
            onClick={handleReset}
            className="p-2 hover:bg-slate-100 rounded-lg transition-all hover:scale-105 active:scale-95"
            title="重置视图"
          >
            <Crosshair className="w-4 h-4 text-slate-600" />
          </button>
        </div>
      )}

      {/* 图例 - 更精致的设计 */}
      <div className="absolute bottom-3 right-3 flex items-center gap-3 px-3 py-2 bg-white/90 backdrop-blur-sm rounded-xl shadow-sm border border-slate-200/80 text-xs font-medium">
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-red-400 to-red-600 shadow-sm" />
          <span className="text-slate-600">红方</span>
        </div>
        <div className="w-px h-3 bg-slate-200" />
        <div className="flex items-center gap-1.5">
          <div className="w-2.5 h-2.5 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 shadow-sm" />
          <span className="text-slate-600">蓝方</span>
        </div>
      </div>

      {/* 交互提示 */}
      {interactive && (
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-3 py-2 bg-white/90 backdrop-blur-sm rounded-xl shadow-sm border border-slate-200/80 text-xs text-slate-500">
          <Move className="w-3.5 h-3.5" />
          <span>拖拽调整位置</span>
        </div>
      )}

      {/* 空状态 - 更友好的设计 */}
      {aircrafts.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-50/90 to-slate-100/90 backdrop-blur-sm">
          <div className="text-center">
            <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 flex items-center justify-center">
              <Maximize2 className="w-7 h-7 text-slate-400" />
            </div>
            <p className="text-sm font-medium text-slate-500">暂无飞机配置</p>
            <p className="text-xs text-slate-400 mt-1">添加飞机后显示位置预览</p>
          </div>
        </div>
      )}
    </div>
  )
}
