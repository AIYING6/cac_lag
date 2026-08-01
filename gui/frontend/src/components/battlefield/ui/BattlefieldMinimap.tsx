/**
 * 迷你地图组件 - 3D 视图下的 2D 俯视参考图
 * 显示在主视图左下角，提供空间定位参考
 * 可拖拽缩放、高亮选中实体
 */

import { useMemo } from 'react';
import { Plane } from 'lucide-react';
import type { Aircraft, Missile } from '@/types/battlefield';
import { getAircraftDisplayName } from '../utils/entityDisplay';

interface BattlefieldMinimapProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  selectedEntity: string | null;
  onEntitySelect: (id: string | null) => void;
}

// 将经纬度映射到迷你地图坐标
function geoToMinimap(
  lon: number, lat: number,
  bounds: { minLon: number; maxLon: number; minLat: number; maxLat: number },
  size: number,
  padding: number,
): { x: number; y: number } {
  const innerSize = size - padding * 2;
  const lonRange = bounds.maxLon - bounds.minLon || 1;
  const latRange = bounds.maxLat - bounds.minLat || 1;
  return {
    x: padding + ((lon - bounds.minLon) / lonRange) * innerSize,
    y: padding + ((bounds.maxLat - lat) / latRange) * innerSize, // Y 轴翻转
  };
}

const MAP_SIZE = 160;
const PADDING = 16;

export default function BattlefieldMinimap({
  aircrafts,
  missiles,
  selectedEntity,
  onEntitySelect,
}: BattlefieldMinimapProps) {
  // 计算所有实体的边界
  const bounds = useMemo(() => {
    const allPositions = [
      ...aircrafts.map(a => ({ lon: a.position.lon, lat: a.position.lat })),
      ...missiles.map(m => ({ lon: m.position.lon, lat: m.position.lat })),
    ];
    if (allPositions.length === 0) {
      return { minLon: 119, maxLon: 121, minLat: 38, maxLat: 40 };
    }
    const lons = allPositions.map(p => p.lon);
    const lats = allPositions.map(p => p.lat);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    // 添加边距
    const lonPad = Math.max((maxLon - minLon) * 0.15, 0.02);
    const latPad = Math.max((maxLat - minLat) * 0.15, 0.02);
    return {
      minLon: minLon - lonPad,
      maxLon: maxLon + lonPad,
      minLat: minLat - latPad,
      maxLat: maxLat + latPad,
    };
  }, [aircrafts, missiles]);

  if (aircrafts.length === 0) return null;

  return (
    <div className="absolute bottom-14 left-4 z-30">
      <div className="bg-white/95 backdrop-blur-md rounded-xl border border-gray-200 shadow-xl overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 border-b border-gray-100 bg-gray-50/80">
          <Plane className="w-3 h-3 text-blue-500" />
          <span className="text-[10px] font-bold text-gray-600">迷你地图</span>
          <span className="text-[9px] text-gray-400 ml-auto">{aircrafts.length} 架</span>
        </div>

        {/* 地图画布 */}
        <div className="relative" style={{ width: MAP_SIZE, height: MAP_SIZE }}>
          {/* 背景 */}
          <svg width={MAP_SIZE} height={MAP_SIZE} className="absolute inset-0">
            {/* 网格 */}
            {Array.from({ length: 5 }, (_, i) => {
              const pos = PADDING + (i * (MAP_SIZE - 2 * PADDING)) / 4;
              return (
                <g key={i}>
                  <line x1={pos} y1={PADDING} x2={pos} y2={MAP_SIZE - PADDING} stroke="#E5E7EB" strokeWidth={0.5} />
                  <line x1={PADDING} y1={pos} x2={MAP_SIZE - PADDING} y2={pos} stroke="#E5E7EB" strokeWidth={0.5} />
                </g>
              );
            })}
            {/* 边框 */}
            <rect
              x={PADDING} y={PADDING}
              width={MAP_SIZE - 2 * PADDING} height={MAP_SIZE - 2 * PADDING}
              fill="none" stroke="#D1D5DB" strokeWidth={1} rx={4}
            />
          </svg>

          {/* 导弹轨迹点 */}
          {missiles.map(m => {
            if (m.status !== 'active' && m.status) return null;
            const pos = geoToMinimap(m.position.lon, m.position.lat, bounds, MAP_SIZE, PADDING);
            const isBlueMissile = m.coalition === 'blue';
            return (
              <div
                key={m.id}
                className="absolute"
                style={{
                  left: pos.x - 2,
                  top: pos.y - 2,
                  width: 4,
                  height: 4,
                }}
              >
                <div className={`w-full h-full rounded-full ${
                  isBlueMissile ? 'bg-blue-400' : 'bg-red-400'
                } opacity-70`} />
              </div>
            );
          })}

          {/* 飞机标记 */}
          {aircrafts.map(a => {
            const pos = geoToMinimap(a.position.lon, a.position.lat, bounds, MAP_SIZE, PADDING);
            const isBlue = a.coalition === 'blue';
            const isSelected = selectedEntity === a.id;
            const isActive = a.status === 'active';

            return (
              <button
                key={a.id}
                onClick={(e) => { e.stopPropagation(); onEntitySelect(isSelected ? null : a.id); }}
                className="absolute group"
                style={{
                  left: pos.x - 6,
                  top: pos.y - 6,
                  width: 12,
                  height: 12,
                }}
                title={getAircraftDisplayName(a)}
              >
                {/* 选中光环 */}
                {isSelected && (
                  <div className="absolute -inset-1.5 rounded-full border-2 border-yellow-400 animate-pulse" />
                )}
                {/* 飞机航向指示线 */}
                <svg
                  className="absolute"
                  style={{
                    left: 6,
                    top: 6,
                    width: 20,
                    height: 20,
                    transform: `translate(-10px, -10px) rotate(${a.attitude.heading}deg)`,
                    transformOrigin: '10px 10px',
                    pointerEvents: 'none',
                  }}
                >
                  {isActive && (
                    <line
                      x1={10} y1={10} x2={10} y2={0}
                      stroke={isBlue ? '#3B82F6' : '#EF4444'}
                      strokeWidth={1}
                      opacity={0.5}
                    />
                  )}
                </svg>
                {/* 飞机点 */}
                <div className={`w-full h-full rounded-full border-2 transition-all ${
                  !isActive
                    ? 'bg-gray-300 border-gray-400 opacity-40'
                    : isBlue
                      ? 'bg-blue-500 border-blue-600 group-hover:scale-150'
                      : 'bg-red-500 border-red-600 group-hover:scale-150'
                }`} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
