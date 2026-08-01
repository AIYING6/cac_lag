/**
 * 3D 场景预设演示组件
 * 展示飞机编队、雷达、轨迹、导弹等 3D 效果
 * 支持多种预设场景 + 相机视角切换
 */

import { useState, useMemo, useRef, Suspense } from 'react';
import { useFrame } from '@react-three/fiber';
import ThreeScene from '../scene/ThreeScene';
import Aircraft3D from '../entities/Aircraft3D';
import Missile3D from '../entities/Missile3D';
import Trail3D from '../effects/Trail3D';
import Radar3D from '../effects/Radar3D';
import type { CameraPreset } from '@/types/battlefield';

/* ==================== 类型定义 ==================== */
type DemoPreset = 'patrol' | 'intercept' | 'dogfight' | 'strike';

/** 飞机模型缩放由 Aircraft3D 内部处理（OBJ 模型加载），此处不再需要额外缩放 */

interface DemoAircraft {
  id: string;
  coalition: 'red' | 'blue';
  type?: string;
  name: string;
  basePosition: [number, number, number];
  heading: number;
  speed: number;
  motion: 'straight' | 'circle' | 'weave' | 'orbit';
  motionRadius?: number;
  motionSpeed?: number;
}

interface DemoMissile {
  id: string;
  coalition: 'red' | 'blue';
  basePosition: [number, number, number];
  heading: number;
  speed: number;
  target_id?: string;
}

/* ==================== 预设场景配置 ==================== */
const DEMO_PRESETS: Record<DemoPreset, {
  label: string;
  description: string;
  icon: string;
  aircrafts: DemoAircraft[];
  missiles: DemoMissile[];
  cameraPosition: [number, number, number];
  showRadar: boolean;
}> = {
  patrol: {
    label: '巡逻编队',
    description: '4架蓝方战机以楔形编队巡逻',
    icon: '🛩️',
    cameraPosition: [800, 2500, 4500],
    showRadar: true,
    aircrafts: [
      { id: 'b1', coalition: 'blue', type: 'F-16', name: '长机', basePosition: [0, 2000, 0], heading: 0, speed: 250, motion: 'straight', motionSpeed: 0.08 },
      { id: 'b2', coalition: 'blue', type: 'F-16', name: '僚机-1', basePosition: [-800, 1900, 600], heading: 0, speed: 250, motion: 'straight', motionSpeed: 0.08 },
      { id: 'b3', coalition: 'blue', type: 'F-16', name: '僚机-2', basePosition: [800, 1900, 600], heading: 0, speed: 250, motion: 'straight', motionSpeed: 0.08 },
      { id: 'b4', coalition: 'blue', type: 'F-16', name: '僚机-3', basePosition: [0, 2100, 1200], heading: 0, speed: 250, motion: 'straight', motionSpeed: 0.08 },
    ],
    missiles: [],
  },
  intercept: {
    label: '截击作战',
    description: '蓝方编队拦截红方入侵机群',
    icon: '⚔️',
    cameraPosition: [2000, 3500, 8000],
    showRadar: true,
    aircrafts: [
      { id: 'b1', coalition: 'blue', type: 'F-16', name: '蓝-长机', basePosition: [-1200, 2500, 2000], heading: 350, speed: 300, motion: 'straight', motionSpeed: 0.1 },
      { id: 'b2', coalition: 'blue', type: 'F-16', name: '蓝-僚机', basePosition: [-400, 2400, 2500], heading: 350, speed: 300, motion: 'straight', motionSpeed: 0.1 },
      { id: 'b3', coalition: 'blue', type: 'UAV', name: '蓝-无人机', basePosition: [800, 2300, 2200], heading: 345, speed: 280, motion: 'straight', motionSpeed: 0.09 },
      { id: 'r1', coalition: 'red', type: 'Su-30', name: '红-长机', basePosition: [0, 3000, -8000], heading: 175, speed: 320, motion: 'straight', motionSpeed: 0.12 },
      { id: 'r2', coalition: 'red', type: 'Su-30', name: '红-僚机', basePosition: [1200, 2900, -8500], heading: 175, speed: 320, motion: 'straight', motionSpeed: 0.12 },
      { id: 'r3', coalition: 'red', type: 'Su-30', name: '红-3号', basePosition: [-1200, 3100, -9000], heading: 170, speed: 310, motion: 'straight', motionSpeed: 0.11 },
    ],
    missiles: [
      { id: 'm1', coalition: 'blue', basePosition: [-1000, 2500, 800], heading: 350, speed: 900, target_id: 'r1' },
    ],
  },
  dogfight: {
    label: '近距格斗',
    description: '双方战机在近距离缠斗',
    icon: '🔥',
    cameraPosition: [1500, 2000, 4000],
    showRadar: false,
    aircrafts: [
      { id: 'b1', coalition: 'blue', type: 'F-16', name: '蓝-1', basePosition: [0, 2000, 0], heading: 30, speed: 280, motion: 'circle', motionRadius: 2000, motionSpeed: 0.4 },
      { id: 'b2', coalition: 'blue', type: 'F-16', name: '蓝-2', basePosition: [800, 1900, -400], heading: 45, speed: 290, motion: 'circle', motionRadius: 2500, motionSpeed: 0.35 },
      { id: 'r1', coalition: 'red', type: 'Su-30', name: '红-1', basePosition: [-400, 2200, 400], heading: 210, speed: 300, motion: 'circle', motionRadius: 2200, motionSpeed: -0.38 },
      { id: 'r2', coalition: 'red', type: 'Su-30', name: '红-2', basePosition: [400, 2100, 800], heading: 200, speed: 310, motion: 'circle', motionRadius: 1800, motionSpeed: -0.42 },
    ],
    missiles: [],
  },
  strike: {
    label: '协同打击',
    description: '有人/无人机协同执行打击任务',
    icon: '🎯',
    cameraPosition: [0, 4000, 8000],
    showRadar: true,
    aircrafts: [
      { id: 'b1', coalition: 'blue', type: 'F-16', name: '指挥机', basePosition: [0, 3500, 3000], heading: 0, speed: 260, motion: 'orbit', motionRadius: 3000, motionSpeed: 0.12 },
      { id: 'b2', coalition: 'blue', type: 'UAV', name: '无人机-A', basePosition: [-1200, 1500, -800], heading: 350, speed: 200, motion: 'straight', motionSpeed: 0.12 },
      { id: 'b3', coalition: 'blue', type: 'UAV', name: '无人机-B', basePosition: [0, 1400, -1200], heading: 355, speed: 200, motion: 'straight', motionSpeed: 0.12 },
      { id: 'b4', coalition: 'blue', type: 'UAV', name: '无人机-C', basePosition: [1200, 1600, -1000], heading: 5, speed: 200, motion: 'straight', motionSpeed: 0.12 },
      { id: 'r1', coalition: 'red', type: 'Su-30', name: '红-防空', basePosition: [0, 2800, -7000], heading: 180, speed: 100, motion: 'orbit', motionRadius: 2500, motionSpeed: 0.15 },
      { id: 'r2', coalition: 'red', type: 'Su-30', name: '红-巡逻', basePosition: [3000, 2500, -6000], heading: 200, speed: 220, motion: 'circle', motionRadius: 2800, motionSpeed: 0.12 },
    ],
    missiles: [
      { id: 'm1', coalition: 'blue', basePosition: [0, 1400, -2000], heading: 355, speed: 800 },
      { id: 'm2', coalition: 'blue', basePosition: [1200, 1600, -1800], heading: 5, speed: 800 },
    ],
  },
};

/* ==================== 动态飞机实体（带动画） ==================== */
function AnimatedAircraft({
  config,
  time,
  showRadar,
  showTrail,
}: {
  config: DemoAircraft;
  time: number;
  showRadar: boolean;
  showTrail: boolean;
}) {
  const trailRef = useRef<[number, number, number][]>([]);
  const lastTrailTime = useRef(0);

  const { position, heading } = useMemo(() => {
    const [bx, by, bz] = config.basePosition;
    const t = time * (config.motionSpeed || 0.1);
    let x = bx, y = by, z = bz, h = config.heading;

    switch (config.motion) {
      case 'straight': {
        const hRad = (h * Math.PI) / 180;
        x = bx + Math.sin(hRad) * t * 5000;
        z = bz - Math.cos(hRad) * t * 5000;
        y = by + Math.sin(t * 2) * 60;
        break;
      }
      case 'circle': {
        const r = config.motionRadius || 2000;
        const ms = config.motionSpeed || 0.3;
        x = bx + Math.cos(t * ms * 3) * r;
        z = bz + Math.sin(t * ms * 3) * r;
        y = by + Math.sin(t * 1.5) * 150;
        h = ((-Math.atan2(-Math.sin(t * ms * 3), Math.cos(t * ms * 3)) * 180) / Math.PI + 360) % 360;
        if (ms < 0) h = (h + 180) % 360;
        break;
      }
      case 'orbit': {
        const r = config.motionRadius || 3000;
        const ms = config.motionSpeed || 0.1;
        x = bx + Math.cos(t * ms * 2) * r;
        z = bz + Math.sin(t * ms * 2) * r;
        y = by + Math.sin(t * 0.8) * 100;
        h = ((-Math.atan2(-Math.sin(t * ms * 2), Math.cos(t * ms * 2)) * 180) / Math.PI + 90 + 360) % 360;
        break;
      }
      case 'weave':
        x = bx + Math.sin(t * 1.5) * 1500;
        z = bz - t * 4000;
        y = by + Math.sin(t * 2.5) * 200;
        h = config.heading + Math.sin(t * 1.5) * 20;
        break;
    }
    return { position: [x, y, z] as [number, number, number], heading: h };
  }, [config, time]);

  // 更新轨迹
  useMemo(() => {
    if (time - lastTrailTime.current > 0.1) {
      trailRef.current.push([...position]);
      if (trailRef.current.length > 120) trailRef.current.shift();
      lastTrailTime.current = time;
    }
  }, [time, position]);

  const trail = trailRef.current;

  return (
    <>
      {/* 飞机模型 — 缩放由 Aircraft3D 内部 OBJ 模型处理 */}
      <Aircraft3D
        runtime={{
          id: config.id,
          motion: {
            position,
            attitude: {
              heading,
              pitch: 0,
              roll: config.motion === 'circle' ? Math.sin(time * 0.5) * 15 : 0,
            },
            velocity: {
              speed: config.speed,
              vx: 0,
              vy: 0,
              vz: 0,
            },
          },
          coalition: config.coalition,
          type: config.type || 'Aircraft',
          name: config.name,
          status: 'active',
          visualVersion: 0,
        }}
        visualVersion={0}
        showLabels={false}
        showVelocity={false}
      />

      {/* 标签单独渲染（不受缩放影响） */}
      <group position={[position[0], position[1] + 350, position[2]]}>
        <sprite scale={[1200, 300, 1]}>
          <spriteMaterial transparent opacity={0} />
        </sprite>
      </group>

      {/* 雷达 — 缩小范围 */}
      {showRadar && config.coalition === 'blue' && (
        <Radar3D
          position={position}
          heading={heading}
          range={4000}
          azimuthFov={120}
          elevationFov={55}
          coalition={config.coalition}
        />
      )}

      {/* 轨迹 */}
      {showTrail && trail.length >= 2 && (
        <Trail3D
          points={[...trail]}
          color={config.coalition === 'blue' ? '#4a90e2' : '#e24a4a'}
          opacity={0.6}
          dashed={config.coalition === 'blue'}
        />
      )}
    </>
  );
}

/* ==================== 动态导弹 ==================== */
function AnimatedMissile({
  config,
  time,
}: {
  config: DemoMissile;
  time: number;
}) {
  const position = useMemo<[number, number, number]>(() => {
    const [bx, by, bz] = config.basePosition;
    const t = time * 0.2;
    const hRad = (config.heading * Math.PI) / 180;
    return [
      bx + Math.sin(hRad) * t * 8000,
      by + Math.sin(t * 3) * 30,
      bz - Math.cos(hRad) * t * 8000,
    ];
  }, [config, time]);

  return (
    <Missile3D
      runtime={{
        id: config.id,
        motion: {
          position,
          attitude: { heading: config.heading, pitch: -2 },
          velocity: { speed: config.speed },
        },
        coalition: config.coalition,
        target_id: config.target_id,
        visualVersion: 0,
      }}
      visualVersion={0}
    />
  );
}

/* ==================== 场景内容渲染 ==================== */
function DemoSceneContent({
  preset,
  showRadar,
  showTrails,
}: {
  preset: DemoPreset;
  showRadar: boolean;
  showTrails: boolean;
}) {
  const timeRef = useRef(0);
  const [time, setTime] = useState(0);

  useFrame((_, delta) => {
    timeRef.current += delta;
    setTime(timeRef.current);
  });

  const config = DEMO_PRESETS[preset];

  return (
    <>
      {config.aircrafts.map(ac => (
        <AnimatedAircraft
          key={ac.id}
          config={ac}
          time={time}
          showRadar={showRadar && config.showRadar}
          showTrail={showTrails}
        />
      ))}
      {config.missiles.map(ms => (
        <AnimatedMissile key={ms.id} config={ms} time={time} />
      ))}
    </>
  );
}

/* ==================== 主组件 ==================== */
export default function Scene3DDemo() {
  const [activePreset, setActivePreset] = useState<DemoPreset>('patrol');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [showRadar, setShowRadar] = useState(true);
  const [showTrails, setShowTrails] = useState(true);

  const config = DEMO_PRESETS[activePreset];

  return (
    <div className="space-y-4">
      {/* 预设场景选择 */}
      <div className="flex flex-wrap gap-2">
        {(Object.entries(DEMO_PRESETS) as [DemoPreset, typeof DEMO_PRESETS[DemoPreset]][]).map(([key, preset]) => (
          <button
            key={key}
            onClick={() => setActivePreset(key)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all border ${
              activePreset === key
                ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white border-blue-500 shadow-lg shadow-blue-500/20 scale-105'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
            }`}
          >
            <span className="text-base">{preset.icon}</span>
            <span>{preset.label}</span>
          </button>
        ))}
      </div>

      {/* 场景描述 + 控制 */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-gray-500">{config.description}</p>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showRadar}
              onChange={e => setShowRadar(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            雷达
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTrails}
              onChange={e => setShowTrails(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            轨迹
          </label>
          <div className="h-4 w-px bg-gray-300" />
          {(['overview', 'free'] as CameraPreset[]).map(cp => (
            <button
              key={cp}
              onClick={() => setCameraPreset(cp)}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-all ${
                cameraPreset === cp
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {({ overview: '总览', free: '自由' } as Record<string, string>)[cp]}
            </button>
          ))}
        </div>
      </div>

      {/* 3D 场景 */}
      <div className="relative rounded-xl overflow-hidden border-2 border-gray-200 shadow-lg bg-black" style={{ height: '520px' }}>
        <ThreeScene
          cameraPosition={config.cameraPosition}
          cameraPreset={cameraPreset}
          enableCameraControls={true}
          showGroundGrid={true}
          showSky={true}
        >
          <Suspense fallback={null}>
            <DemoSceneContent
              preset={activePreset}
              showRadar={showRadar}
              showTrails={showTrails}
            />
          </Suspense>
        </ThreeScene>

        {/* 图例 */}
        <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-md text-white px-3 py-2 rounded-lg border border-white/10 text-[10px] space-y-1 select-none">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-blue-400" />
            <span>蓝方 × {config.aircrafts.filter(a => a.coalition === 'blue').length}</span>
          </div>
          {config.aircrafts.filter(a => a.coalition === 'red').length > 0 && (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-400" />
              <span>红方 × {config.aircrafts.filter(a => a.coalition === 'red').length}</span>
            </div>
          )}
          {config.missiles.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-orange-400" />
              <span>导弹 × {config.missiles.length}</span>
            </div>
          )}
        </div>

        {/* 操作提示 */}
        <div className="absolute bottom-3 right-3 text-[10px] text-white/40 select-none pointer-events-none">
          左键旋转 · 右键平移 · 滚轮缩放
        </div>
      </div>
    </div>
  );
}
