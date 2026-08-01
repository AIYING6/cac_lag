/**
 * 2D战场态势视图 - 高仿真战术地图
 * 真实地形渲染 · 坐标网格 · 精致战术标注 · 专业HUD风格
 */

import { useRef, useMemo, useCallback, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrthographicCamera, MapControls, Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Aircraft, Missile, ThreatZone } from '@/types/battlefield';

// ==================== 配色方案 ====================
const COLORS = {
  blue: {
    primary: '#4a9eff',
    light: '#7bb8ff',
    glow: 'rgba(74, 158, 255, 0.55)',
    fill: 'rgba(74, 158, 255, 0.14)',
    text: '#c4deff',
    stroke: '#1a5cb0',
  },
  red: {
    primary: '#ff5252',
    light: '#ff8a80',
    glow: 'rgba(255, 82, 82, 0.55)',
    fill: 'rgba(255, 82, 82, 0.14)',
    text: '#ffcdd2',
    stroke: '#b71c1c',
  },
};

// ==================== 比例尺计算 ====================
function getScaleInfo(zoom: number): { widthPx: number; label: string } {
  const niceSizes = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000];
  const maxBarPx = 150;
  let bestSize = niceSizes[0];
  for (const size of niceSizes) {
    if (size * zoom <= maxBarPx) bestSize = size;
  }
  return {
    widthPx: Math.max(bestSize * zoom, 24),
    label: bestSize >= 1000 ? `${bestSize / 1000} km` : `${bestSize} m`,
  };
}

// ==================== 地形渲染（增强版） ====================
function TerrainLayer({ size }: { size: number }) {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSize: { value: size },
      },
      vertexShader: /* glsl */ `
        varying vec2 vWorldXZ;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldXZ = wp.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform float uTime;
        uniform float uSize;
        varying vec2 vWorldXZ;

        // ── 噪声工具 ──
        float hash(vec2 p) {
          p = fract(p * vec2(234.34, 435.345));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          vec2 shift = vec2(100.0);
          mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
          for (int i = 0; i < 6; i++) {
            v += a * noise(p);
            p = rot * p * 2.0 + shift;
            a *= 0.5;
          }
          return v;
        }

        // ── 抗锯齿网格线 ──
        float gridLine(vec2 coord, float spacing, float width) {
          vec2 d = abs(mod(coord + spacing * 0.5, spacing) - spacing * 0.5);
          vec2 fw = fwidth(coord) * width;
          vec2 g = smoothstep(fw, vec2(0.0), d);
          return max(g.x, g.y);
        }

        void main() {
          vec2 uv = vWorldXZ / uSize;
          float dist = length(uv);
          float sc = 6.2;

          // ── 地形高度（更平滑低频） ──
          float h = 0.0;
          h += fbm(uv * sc * 0.45) * 0.58;
          h += fbm(uv * sc * 1.10 + 4.0) * 0.26;
          h += fbm(uv * sc * 2.40 + 12.0) * 0.12;
          h += fbm(uv * sc * 5.20 + 21.0) * 0.04;

          float sea = 0.39;
          float coast = smoothstep(sea - 0.022, sea + 0.020, h);

          // ── 海洋 ──
          vec3 oDeep = vec3(0.03, 0.09, 0.20);
          vec3 oMid  = vec3(0.06, 0.16, 0.30);
          vec3 oNear = vec3(0.12, 0.26, 0.40);

          float depth = smoothstep(0.0, sea, h);
          vec3 ocean = mix(oDeep, oMid, smoothstep(0.0, 0.5, depth));
          ocean = mix(ocean, oNear, smoothstep(0.6, 1.0, depth));

          // 波浪（更柔和）
          float w1 = sin(uv.x * sc * 9.0 + uTime * 0.12) * sin(uv.y * sc * 11.0 - uTime * 0.10);
          float w2 = sin(uv.x * sc * 6.0 - uTime * 0.08 + 2.1) * sin(uv.y * sc * 5.0 + uTime * 0.09);
          float waves = w1 * 0.6 + w2 * 0.4;
          ocean += vec3(0.008, 0.012, 0.020) * (waves * 0.5 + 0.5);

          // 水面高光
          float spec = pow(max(w1 * 0.5 + 0.5, 0.0), 12.0);
          ocean += vec3(0.02, 0.03, 0.05) * spec;

          // 海岸泡沫（更细腻）
          float cDist = abs(h - sea);
          float foam = smoothstep(0.020, 0.0, cDist);
          foam *= (0.25 + 0.75 * (sin(uv.x * sc * 20.0 + uTime * 0.4) * 0.5 + 0.5));
          foam *= noise(uv * sc * 15.0 + uTime * 0.05);
          ocean = mix(ocean, vec3(0.82, 0.88, 0.93), foam * 0.45);

          // ── 陆地 ──
          vec3 beach    = vec3(0.78, 0.72, 0.58);
          vec3 meadow   = vec3(0.43, 0.58, 0.32);
          vec3 grass    = vec3(0.34, 0.50, 0.27);
          vec3 forest   = vec3(0.18, 0.32, 0.20);
          vec3 dForest  = vec3(0.12, 0.25, 0.16);
          vec3 soil     = vec3(0.60, 0.52, 0.40);
          vec3 rock     = vec3(0.50, 0.48, 0.45);
          vec3 rockD    = vec3(0.42, 0.40, 0.38);
          vec3 snow     = vec3(0.93, 0.94, 0.96);

          float tn = fbm(uv * sc * 2.4 + 6.0);
          float dn = noise(uv * sc * 8.0 + 3.0);
          float farm = smoothstep(0.35, 0.65, fbm(uv * sc * 1.8 + 11.0));

          vec3 land = beach;
          land = mix(land, meadow, smoothstep(sea, sea + 0.06, h));
          land = mix(land, grass, smoothstep(sea + 0.04, sea + 0.16, h) * (0.55 + 0.45 * tn));
          land = mix(land, forest, smoothstep(sea + 0.10, sea + 0.26, h) * tn);
          land = mix(land, dForest, smoothstep(sea + 0.18, sea + 0.32, h) * tn * 0.7);
          land = mix(land, soil, smoothstep(sea + 0.06, sea + 0.22, h) * farm * 0.35);
          land = mix(land, rock, smoothstep(0.58, 0.70, h));
          land = mix(land, rockD, smoothstep(0.66, 0.80, h) * (1.0 - dn * 0.3));
          land = mix(land, snow, smoothstep(0.80, 0.90, h));

          // 亚像素细节变化（更柔和）
          land += (dn - 0.5) * 0.02;

          // 晕渲光照（更真实）
          float eps = 0.001;
          float hx = fbm((uv + vec2(eps, 0.0)) * sc * 0.45) * 0.58
                   + fbm((uv + vec2(eps, 0.0)) * sc * 1.10 + 4.0) * 0.26
                   + fbm((uv + vec2(eps, 0.0)) * sc * 2.40 + 12.0) * 0.12;
          float hy = fbm((uv + vec2(0.0, eps)) * sc * 0.45) * 0.58
                   + fbm((uv + vec2(0.0, eps)) * sc * 1.10 + 4.0) * 0.26
                   + fbm((uv + vec2(0.0, eps)) * sc * 2.40 + 12.0) * 0.12;
          vec3 n = normalize(vec3(h - hx, 0.10, h - hy));
          float diffuse = dot(n, normalize(vec3(-0.35, 0.85, 0.35))) * 0.5 + 0.5;
          land *= 0.68 + 0.32 * diffuse;

          // 环境光遮蔽
          float ao = smoothstep(sea + 0.02, sea + 0.12, h);
          land *= 0.92 + 0.08 * ao;

          // 河流
          float river = fbm(uv * sc * 1.8 + 5.0);
          river = smoothstep(0.48, 0.52, river)
                * smoothstep(sea + 0.05, sea + 0.18, h)
                * (1.0 - smoothstep(0.62, 0.72, h));
          land = mix(land, vec3(0.12, 0.25, 0.42), river * 0.45);

          // 海岸线高亮（更克制）
          float cGlow = smoothstep(sea - 0.006, sea, h)
                      * (1.0 - smoothstep(sea, sea + 0.006, h));
          land = mix(land, vec3(0.86, 0.84, 0.76), cGlow * 0.32);

          // 混合海陆
          vec3 col = mix(ocean, land, coast);

          // ── 云影 ──
          float cs = fbm(uv * 1.6 + vec2(uTime * 0.002, uTime * 0.0015));
          col *= 0.94 + 0.06 * smoothstep(0.30, 0.70, cs);

          // ── 坐标网格（更淡） ──
          float mgrid = gridLine(vWorldXZ, 100000.0, 1.1);
          float sgrid = gridLine(vWorldXZ, 25000.0, 0.6);
          float gridFade = 1.0 - smoothstep(0.25, 1.1, dist);
          vec3 gc = vec3(0.70, 0.80, 0.90);
          col = mix(col, gc, sgrid * 0.02 * gridFade);
          col = mix(col, gc, mgrid * 0.06 * gridFade);

          // ── 大气效果 ──
          float ef = smoothstep(0.6, 1.0, dist);
          col = mix(col, vec3(0.55, 0.68, 0.82), ef * 0.6);
          col *= 1.0 - smoothstep(0.55, 1.2, dist) * 0.12;

          // 轻微色彩校正
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(
            col * vec3(0.99, 1.00, 1.01),
            col * vec3(1.02, 1.01, 0.99),
            smoothstep(0.30, 0.70, lum)
          );
          col = clamp((col - 0.5) * 1.02 + 0.5, 0.0, 1.0);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });
  }, [size]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[size * 3, size * 3, 1, 1]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

// ==================== 威胁区域 ====================
function ThreatZones({ zones }: { zones: ThreatZone[] }) {
  return (
    <group position={[0, 15, 0]}>
      {zones.map(z => {
        const isBlue = z.coalition === 'blue';
        const color = isBlue ? COLORS.blue.primary : COLORS.red.primary;
        return (
          <group key={z.id} position={[z.center.lon, 0, z.center.lat]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh>
              <circleGeometry args={[z.radius, 64]} />
              <meshBasicMaterial color={color} transparent opacity={0.035} depthWrite={false} />
            </mesh>
            <mesh>
              <ringGeometry args={[z.radius * 0.97, z.radius, 64]} />
              <meshBasicMaterial color={color} transparent opacity={0.20} side={THREE.DoubleSide} />
            </mesh>
            <mesh>
              <ringGeometry args={[z.radius * 0.60, z.radius * 0.61, 64]} />
              <meshBasicMaterial color={color} transparent opacity={0.05} side={THREE.DoubleSide} />
            </mesh>
            <PulseRing radius={z.radius} color={color} />
          </group>
        );
      })}
    </group>
  );
}

function PulseRing({ radius, color }: { radius: number; color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ref.current) {
      const t = state.clock.elapsedTime;
      const s = 1 + Math.sin(t * 1.2) * 0.018;
      ref.current.scale.set(s, s, 1);
      (ref.current.material as THREE.MeshBasicMaterial).opacity =
        0.08 + Math.sin(t * 1.2) * 0.04;
    }
  });
  return (
    <mesh ref={ref}>
      <ringGeometry args={[radius * 0.93, radius * 0.95, 64]} />
      <meshBasicMaterial color={color} transparent opacity={0.08} side={THREE.DoubleSide} />
    </mesh>
  );
}

// ==================== 航向指示线（渐隐虚线） ====================
function HeadingLine({
  x, z, heading, color, length = 12000,
}: {
  x: number; z: number; heading: number; color: string; length?: number;
}) {
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float fade = 1.0 - vUv.y;
        float dash = step(0.55, fract(vUv.y * 10.0));
        float edge = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float alpha = fade * dash * 0.14 * smoothstep(0.0, 0.3, edge);
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  }), [color]);

  return (
    <group position={[x, 48, z]} rotation={[0, -heading * Math.PI / 180, 0]}>
      <mesh position={[0, 0, -length / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[250, length]} />
        <primitive object={mat} attach="material" />
      </mesh>
    </group>
  );
}

// ==================== 飞机标记 ====================
function AircraftMarker({
  aircraft,
  position,
  isSelected,
  showLabel,
  onSelect,
}: {
  aircraft: Aircraft;
  position: [number, number];
  isSelected: boolean;
  showLabel: boolean;
  onSelect: () => void;
}) {
  const isBlue = aircraft.coalition === 'blue';
  const c = isBlue ? COLORS.blue : COLORS.red;
  const [x, z] = position;
  const labelVisible = showLabel || isSelected;

  const pulseRef = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (pulseRef.current && isSelected) {
      const s = 1 + Math.sin(state.clock.elapsedTime * 2.5) * 0.12;
      pulseRef.current.scale.set(s, s, 1);
    }
  });

  // 高度投影阴影
  const altFactor = Math.min(aircraft.position.alt / 12000, 1);
  const shadowRadius = 1800 + altFactor * 1800;
  const shadowOpacity = isSelected ? 0.25 : 0.12;

  return (
    <group position={[x, 50, z]}>
      {/* 选中脉冲光环 */}
      {isSelected && (
        <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, -45, 0]}>
          <ringGeometry args={[3200, 3600, 48]} />
          <meshBasicMaterial
            color={c.primary} transparent opacity={0.22}
            side={THREE.DoubleSide} depthWrite={false}
          />
        </mesh>
      )}

      {/* 高度投影圈 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -45, 0]}>
        <ringGeometry args={[shadowRadius * 0.85, shadowRadius, 32]} />
        <meshBasicMaterial
          color={c.primary} transparent opacity={shadowOpacity}
          side={THREE.DoubleSide} depthWrite={false}
        />
      </mesh>

      <Html center zIndexRange={[100, 0]} style={{ pointerEvents: 'none' }}>
        <div
          className={`flex flex-col items-center cursor-pointer transition-transform duration-150 ${
            isSelected ? 'scale-110' : 'hover:scale-105'
          }`}
          style={{ pointerEvents: 'auto' }}
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
        >
          {/* 飞机图标 */}
          <div style={{ transform: `rotate(${aircraft.attitude.heading}deg)` }}>
            <svg
              viewBox="0 0 40 40"
              className="w-10 h-10"
              style={{ filter: `drop-shadow(0 2px 8px ${c.glow})` }}
            >
              <defs>
                <linearGradient id={`ag-${aircraft.id}`} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor={isSelected ? '#ffffff' : c.light} />
                  <stop offset="100%" stopColor={isSelected ? '#dcdcdc' : c.primary} />
                </linearGradient>
              </defs>
              <path
                d="M20 3 L24 12 L34 14.5 L34 17 L24 16 L24 31 L29 36 L29 38 L20 34 L11 38 L11 36 L16 31 L16 16 L6 17 L6 14.5 L16 12 Z"
                fill={`url(#ag-${aircraft.id})`}
                stroke={c.stroke}
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* 信息标签 */}
          {labelVisible && (
            <div
              className={`mt-1.5 backdrop-blur-md rounded-lg overflow-hidden shadow-lg transition-opacity duration-150 ${
                isSelected ? 'opacity-100' : 'opacity-80 hover:opacity-100'
              }`}
              style={{
                backgroundColor: 'rgba(8, 16, 30, 0.92)',
                border: `1px solid ${isSelected ? c.primary : 'rgba(148,180,210,0.15)'}`,
                minWidth: '115px',
                boxShadow: isSelected ? `0 0 12px ${c.glow}` : 'none',
              }}
            >
              <div
                className="px-2 py-1 border-b flex justify-between items-center"
                style={{
                  background: `linear-gradient(135deg, ${c.fill}, transparent)`,
                  borderColor: 'rgba(148,180,210,0.08)',
                }}
              >
                <span className="text-[10px] font-semibold tracking-wide" style={{ color: c.text }}>
                  {aircraft.name || aircraft.type}
                </span>
                <span className="text-[8px] font-mono opacity-40" style={{ color: c.text }}>
                  {aircraft.id.slice(-4).toUpperCase()}
                </span>
              </div>
              <div className="px-2 py-1 space-y-px text-[9px] font-mono">
                <Row label="ALT" value={`${aircraft.position.alt.toFixed(0)}m`} color={c.text} />
                <Row label="SPD" value={`${aircraft.velocity.speed.toFixed(0)}m/s`} color={c.text} />
                <Row label="HDG" value={`${aircraft.attitude.heading.toFixed(0)}°`} color={c.text} />
              </div>
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

function Row({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500 text-[8px]">{label}</span>
      <span style={{ color }}>{value}</span>
    </div>
  );
}

// ==================== 导弹标记（性能优化） ====================
function MissileMarker({ missile, position }: { missile: Missile; position: [number, number] }) {
  const isBlue = missile.coalition === 'blue';
  const color = isBlue ? COLORS.blue.primary : COLORS.red.primary;
  const [x, z] = position;
  const divRef = useRef<HTMLDivElement>(null);

  // 直接操作DOM避免React状态更新开销
  useFrame((state) => {
    if (divRef.current) {
      divRef.current.style.opacity = String(
        0.7 + Math.sin(state.clock.elapsedTime * 8) * 0.3,
      );
    }
  });

  return (
    <group position={[x, 60, z]}>
      <Html center style={{ pointerEvents: 'none' }}>
        <div ref={divRef} style={{ transform: `rotate(${missile.attitude?.heading ?? 0}deg)` }}>
          <svg
            viewBox="0 0 20 20"
            className="w-4 h-4"
            style={{ filter: `drop-shadow(0 0 5px ${color})` }}
          >
            <path
              d="M10 2 L13 8 L12 8 L12 16 L14 18 L6 18 L8 16 L8 8 L7 8 Z"
              fill={color}
              stroke="#fff"
              strokeWidth="0.5"
            />
          </svg>
        </div>
      </Html>
    </group>
  );
}

// ==================== 实体层 ====================
function EntityLayer({
  aircrafts,
  missiles,
  projectGeo,
  selectedId,
  onSelect,
  showTrails,
  showLabels,
  showFriendly,
  showEnemy,
}: {
  aircrafts: Aircraft[];
  missiles: Missile[];
  projectGeo: (lon: number, lat: number) => [number, number];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showTrails: boolean;
  showLabels: boolean;
  showFriendly: boolean;
  showEnemy: boolean;
}) {
  const visibleAircrafts = aircrafts.filter((a) => (a.coalition === 'blue' ? showFriendly : showEnemy));
  const visibleMissiles = missiles.filter((m) => (m.coalition === 'blue' ? showFriendly : showEnemy));
  return (
    <>
      {visibleAircrafts.map((a) => {
        const [px, pz] = projectGeo(a.position.lon, a.position.lat);
        const isBlue = a.coalition === 'blue';
        return (
          <group key={a.id}>
            {showTrails && (
              <HeadingLine
                x={px}
                z={pz}
                heading={a.attitude.heading}
                color={isBlue ? COLORS.blue.primary : COLORS.red.primary}
              />
            )}
            <AircraftMarker
              aircraft={a}
              position={[px, pz]}
              isSelected={selectedId === a.id}
              showLabel={showLabels}
              onSelect={() => onSelect(a.id)}
            />
          </group>
        );
      })}
      {visibleMissiles.map((m) => (
        <MissileMarker
          key={m.id}
          missile={m}
          position={projectGeo(m.position.lon, m.position.lat)}
        />
      ))}
    </>
  );
}

// ==================== 缩放追踪 ====================
function ZoomTracker({ zoomRef }: { zoomRef: React.MutableRefObject<number> }) {
  const { camera } = useThree();
  useFrame(() => {
    zoomRef.current = (camera as THREE.OrthographicCamera).zoom;
  });
  return null;
}

// ==================== 地图逻辑 ====================
function MapContent({
  centerLat,
  centerLon,
  aircrafts,
  missiles,
  threatZones,
  selectedEntity,
  onEntitySelect,
  showThreatZones,
  showTrails,
  showLabels,
  showFriendly,
  showEnemy,
  zoomRef,
}: TacticalMap2DProps & {
  centerLat: number;
  centerLon: number;
  zoomRef: React.MutableRefObject<number>;
}) {
  const projectGeo = useCallback(
    (lon: number, lat: number): [number, number] => {
      const x = (lon - centerLon) * 111000 * Math.cos((centerLat * Math.PI) / 180);
      const z = -(lat - centerLat) * 111000;
      return [x, z];
    },
    [centerLat, centerLon],
  );

  const projectedZones = useMemo(
    () =>
      threatZones.map((z) => {
        const [x, zPos] = projectGeo(z.center.lon, z.center.lat);
        return { ...z, center: { ...z.center, lon: x, lat: zPos } };
      }),
    [threatZones, projectGeo],
  );

  return (
    <>
      <ZoomTracker zoomRef={zoomRef} />
      {showThreatZones && <ThreatZones zones={projectedZones} />}
      <EntityLayer
        aircrafts={aircrafts}
        missiles={missiles}
        projectGeo={projectGeo}
        selectedId={selectedEntity}
        onSelect={onEntitySelect}
        showTrails={showTrails ?? true}
        showLabels={showLabels ?? true}
        showFriendly={showFriendly ?? true}
        showEnemy={showEnemy ?? true}
      />
    </>
  );
}

// ==================== 指南针玫瑰 ====================
function CompassRose() {
  return (
    <div className="absolute bottom-5 left-5 z-10 pointer-events-none select-none">
      <div className="bg-black/35 backdrop-blur-md rounded-full p-1.5 border border-white/[0.06] shadow-lg">
        <svg width="52" height="52" viewBox="0 0 52 52">
          <circle cx="26" cy="26" r="24" fill="none" stroke="rgba(148,180,210,0.15)" strokeWidth="0.8" />
          <circle cx="26" cy="26" r="16" fill="none" stroke="rgba(148,180,210,0.08)" strokeWidth="0.5" />
          {/* 主刻度 */}
          <line x1="26" y1="4" x2="26" y2="10" stroke="rgba(239,68,68,0.7)" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="26" y1="42" x2="26" y2="48" stroke="rgba(148,180,210,0.25)" strokeWidth="0.8" strokeLinecap="round" />
          <line x1="42" y1="26" x2="48" y2="26" stroke="rgba(148,180,210,0.25)" strokeWidth="0.8" strokeLinecap="round" />
          <line x1="4" y1="26" x2="10" y2="26" stroke="rgba(148,180,210,0.25)" strokeWidth="0.8" strokeLinecap="round" />
          {/* 对角刻度 */}
          <line x1="40" y1="12" x2="43" y2="9" stroke="rgba(148,180,210,0.12)" strokeWidth="0.5" strokeLinecap="round" />
          <line x1="12" y1="40" x2="9" y2="43" stroke="rgba(148,180,210,0.12)" strokeWidth="0.5" strokeLinecap="round" />
          <line x1="40" y1="40" x2="43" y2="43" stroke="rgba(148,180,210,0.12)" strokeWidth="0.5" strokeLinecap="round" />
          <line x1="12" y1="12" x2="9" y2="9" stroke="rgba(148,180,210,0.12)" strokeWidth="0.5" strokeLinecap="round" />
          {/* 指北箭头 */}
          <polygon points="26,5 29,15 23,15" fill="rgba(239,68,68,0.7)" />
          <polygon points="26,47 29,37 23,37" fill="rgba(148,180,210,0.18)" />
          {/* 方位标签 */}
          <text x="26" y="21" textAnchor="middle" fill="#ef4444" fontSize="8" fontWeight="bold" fontFamily="'JetBrains Mono',monospace" opacity="0.85">N</text>
          <text x="26" y="38" textAnchor="middle" fill="rgba(148,180,210,0.4)" fontSize="6" fontFamily="'JetBrains Mono',monospace">S</text>
          <text x="39" y="29" textAnchor="middle" fill="rgba(148,180,210,0.4)" fontSize="6" fontFamily="'JetBrains Mono',monospace">E</text>
          <text x="13" y="29" textAnchor="middle" fill="rgba(148,180,210,0.4)" fontSize="6" fontFamily="'JetBrains Mono',monospace">W</text>
          {/* 中心点 */}
          <circle cx="26" cy="26" r="1.5" fill="rgba(148,180,210,0.3)" />
        </svg>
      </div>
    </div>
  );
}

// ==================== 比例尺 ====================
function ScaleBar({ zoom }: { zoom: number }) {
  const { widthPx, label } = useMemo(() => getScaleInfo(zoom), [zoom]);
  return (
    <div className="absolute bottom-5 right-5 z-10 pointer-events-none select-none">
      <div className="flex flex-col items-center gap-1 bg-black/30 backdrop-blur-sm rounded px-3 py-1.5 border border-white/[0.06]">
        <span className="text-[9px] font-mono text-slate-300/60 tracking-widest">{label}</span>
        <div className="relative flex items-center" style={{ width: `${Math.max(widthPx, 30)}px` }}>
          <div className="absolute left-0 w-px h-2.5 bg-white/35" />
          <div className="w-full h-[1.5px] bg-white/25 rounded-full" />
          <div className="absolute right-0 w-px h-2.5 bg-white/35" />
        </div>
      </div>
    </div>
  );
}

// ==================== 主组件 ====================
interface TacticalMap2DProps {
  aircrafts: Aircraft[];
  missiles: Missile[];
  threatZones: ThreatZone[];
  center?: [number, number];
  zoom?: number;
  selectedEntity: string | null;
  onEntitySelect: (id: string | null) => void;
  showRadar?: boolean;
  showThreatZones?: boolean;
  showTrails?: boolean;
  showLabels?: boolean;
  showFriendly?: boolean;
  showEnemy?: boolean;
}

export default function TacticalMap2D(props: TacticalMap2DProps) {
  const {
    showThreatZones = true,
    showTrails = true,
    showLabels = true,
    showFriendly = true,
    showEnemy = true,
  } = props;
  const centerLat = props.center?.[0] ?? 35.0;
  const centerLon = props.center?.[1] ?? 118.0;
  const mapSize = 500000;
  const zoomRef = useRef(0.015);
  const [displayZoom, setDisplayZoom] = useState(0.015);

  // 节流更新比例尺（避免每帧重渲染）
  useEffect(() => {
    const id = setInterval(() => setDisplayZoom(zoomRef.current), 250);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="w-full h-full relative overflow-hidden">
      <Canvas
        frameloop="always"
        shadows={false}
        dpr={[1, 2]}
        gl={{ alpha: false, antialias: true, toneMapping: THREE.NoToneMapping }}
      >
        <color attach="background" args={['#0d1f3d']} />
        <ambientLight intensity={1.0} />

        <TerrainLayer size={mapSize} />

        <MapContent
          {...props}
          showThreatZones={showThreatZones}
          showTrails={showTrails}
          showLabels={showLabels}
          showFriendly={showFriendly}
          showEnemy={showEnemy}
          centerLat={centerLat}
          centerLon={centerLon}
          zoomRef={zoomRef}
        />

        <MapControls
          enableRotate={false}
          zoomSpeed={0.8}
          panSpeed={0.8}
          screenSpacePanning={true}
          minZoom={0.002}
          maxZoom={0.15}
          dampingFactor={0.1}
        />

        <OrthographicCamera
          makeDefault
          position={[0, 10000, 0]}
          zoom={0.015}
          near={1}
          far={200000}
        />
      </Canvas>

      {/* HUD 叠加层 */}
      <CompassRose />
      <ScaleBar zoom={displayZoom} />

      {/* 军事风格角标 */}
      <div className="absolute inset-0 pointer-events-none z-10">
        <svg className="absolute top-2 left-2 w-5 h-5 text-slate-400/15">
          <path d="M0 5 L0 0 L5 0" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <svg className="absolute top-2 right-2 w-5 h-5 text-slate-400/15">
          <path d="M15 0 L20 0 L20 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <svg className="absolute bottom-2 left-2 w-5 h-5 text-slate-400/15">
          <path d="M0 15 L0 20 L5 20" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <svg className="absolute bottom-2 right-2 w-5 h-5 text-slate-400/15">
          <path d="M15 20 L20 20 L20 15" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}
