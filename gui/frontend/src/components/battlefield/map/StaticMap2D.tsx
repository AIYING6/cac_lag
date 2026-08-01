import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { isValidOperationalBbox, isBboxInsideLatLonBounds, operationalBboxCenter, clampLatLonToBbox, DEFAULT_OFFLINE_MAP_BBOX, type OperationalBbox } from '@/utils/operationalBboxUtils';

export type AMapBaseLayer = 'vector' | 'arcgis' | 'offline';

interface StaticMap2DProps {
  center?: [number, number];
  zoom?: number;
  resizeTrigger?: number;
  baseLayer?: AMapBaseLayer;
  children?: ReactNode;
  bboxPickingEnabled?: boolean;
  onBboxSelect?: (bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number }) => void;
  bbox?: { minLat: number; minLon: number; maxLat: number; maxLon: number } | null;
  /** 递增时强制将地图聚焦到作战范围 */
  bboxFocusKey?: number;
  /** 是否限制地图拖拽在作战范围内 */
  restrictPanToBbox?: boolean;
  /** 是否在地图上绘制作战范围外框 */
  showBboxBorder?: boolean;
  /** 搜索任务：覆盖格未就绪时用半透明填充标示搜索区域 */
  bboxSearchAreaHighlight?: boolean;
}

const DEFAULT_CENTER: [number, number] = [35.0, 118.0];
const OFFLINE_CENTER: [number, number] = [23.9, 121.5]; // 台湾花莲 寿丰乡志学
const OFFLINE_LOCKED_ZOOM = 15;
const ONLINE_MIN_ZOOM = 3;
const ONLINE_MAX_ZOOM = 18;
// server.arcgisonline.com 在国内网络下更稳定；services 子域经常超时
const ARCGIS_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

function isMapReady(map: L.Map): boolean {
  try {
    return Boolean(map.getContainer()?.isConnected && map.getPane('mapPane'));
  } catch {
    return false;
  }
}

function MapResizeHandler({ resizeTrigger }: { resizeTrigger?: number }) {
  const map = useMap();

  useEffect(() => {
    if (!isMapReady(map)) return;
    try {
      map.invalidateSize({ animate: false });
    } catch {
      // map destroyed
    }
  }, [map, resizeTrigger]);

  useEffect(() => {
    const container = map.getContainer();
    if (!container || typeof ResizeObserver === 'undefined') return;

    let frame: number | null = null;
    const invalidate = () => {
      if (!isMapReady(map)) return;
      try {
        map.invalidateSize({ animate: false });
      } catch {
        // map destroyed
      }
    };
    const scheduleInvalidate = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(invalidate);
    };

    const observer = new ResizeObserver(scheduleInvalidate);
    observer.observe(container);
    const parent = container.parentElement;
    if (parent) observer.observe(parent);

    map.whenReady(() => {
      scheduleInvalidate();
      // Flex / motion layout may settle after first paint
      window.setTimeout(scheduleInvalidate, 100);
      window.setTimeout(scheduleInvalidate, 400);
    });

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [map]);
  return null;
}

function MapCenterHandler({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  const lastViewRef = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const userInteractedRef = useRef(false);

  useEffect(() => {
    const handleUserInteract = () => {
      userInteractedRef.current = true;
    };
    map.on('dragstart', handleUserInteract);
    map.on('zoomstart', handleUserInteract);
    return () => {
      map.off('dragstart', handleUserInteract);
      map.off('zoomstart', handleUserInteract);
    };
  }, [map]);

  useEffect(() => {
    const lastView = lastViewRef.current;
    const centerChanged =
      !lastView ||
      Math.abs(lastView.center[0] - center[0]) > 1e-6 ||
      Math.abs(lastView.center[1] - center[1]) > 1e-6;
    const zoomChanged = !lastView || lastView.zoom !== zoom;
    if (!centerChanged && !zoomChanged) return;
    if (userInteractedRef.current && lastView) return;
    if (!isMapReady(map)) return;

    try {
      map.setView(center, zoom, { animate: false });
      lastViewRef.current = { center: [center[0], center[1]], zoom };
    } catch {
      // map panes not ready
    }
  }, [map, center, zoom]);

  return null;
}

function MapBaseLayerSync({
  baseLayer,
  center,
  zoom,
}: {
  baseLayer: AMapBaseLayer;
  center: [number, number];
  zoom: number;
}) {
  const map = useMap();
  const prevLayerRef = useRef<AMapBaseLayer>(baseLayer);

  useEffect(() => {
    if (!isMapReady(map)) return;
    const prev = prevLayerRef.current;
    if (prev === baseLayer) return;
    prevLayerRef.current = baseLayer;

    if (baseLayer === 'offline') return;

    try {
      map.setMaxBounds(null as any);
      map.setMinZoom(ONLINE_MIN_ZOOM);
      map.setMaxZoom(ONLINE_MAX_ZOOM);
      map.setView(center, zoom, { animate: false });
      map.invalidateSize({ animate: false });
    } catch {
      // map destroyed
    }
  }, [map, baseLayer, center, zoom]);

  return null;
}

type OfflineMeta = {
  bounds: [[number, number], [number, number]] | null;
  maxZoom: number | null;
  minZoom: number | null;
};

function MapOfflineHandler({
  meta,
  isActive,
  operationalBbox,
}: {
  meta: OfflineMeta;
  isActive: boolean;
  operationalBbox?: OperationalBbox | null;
}) {
  const map = useMap();

  useEffect(() => {
    let cancelled = false;
    let resizeTimer: number | null = null;
    const lastSizeRef = { width: 0, height: 0 };

    const resetBounds = () => {
      if (!isMapReady(map)) return;
      try {
        map.setMaxBounds(null as any);
        map.setMaxZoom(ONLINE_MAX_ZOOM);
        map.setMinZoom(ONLINE_MIN_ZOOM);
      } catch {
        // map destroyed
      }
    };

    if (!isActive) {
      resetBounds();
      return resetBounds;
    }

    const applyOfflineView = (fromResize = false) => {
      if (cancelled || !isMapReady(map)) return;
      try {
        map.invalidateSize({ animate: false });
        const size = map.getSize();
        if (fromResize) {
          if (size.x === lastSizeRef.width && size.y === lastSizeRef.height) return;
        }
        lastSizeRef.width = size.x;
        lastSizeRef.height = size.y;

        map.setMinZoom(OFFLINE_LOCKED_ZOOM);
        map.setMaxZoom(OFFLINE_LOCKED_ZOOM);

        if (meta.bounds) {
          const tileBounds = meta.bounds as [[number, number], [number, number]];
          if (isValidOperationalBbox(operationalBbox)) {
            const opBbox = operationalBbox;
            const boundsExpr: L.LatLngBoundsExpression = [
              [opBbox.minLat, opBbox.minLon],
              [opBbox.maxLat, opBbox.maxLon],
            ];
            if (isBboxInsideLatLonBounds(opBbox, tileBounds)) {
              const [centerLat, centerLon] = operationalBboxCenter(opBbox);
              map.setMaxBounds(meta.bounds);
              map.setView([centerLat, centerLon], OFFLINE_LOCKED_ZOOM, { animate: false });
            } else {
              map.setMaxBounds(null as any);
              map.setMinZoom(ONLINE_MIN_ZOOM);
              map.setMaxZoom(ONLINE_MAX_ZOOM);
              map.fitBounds(boundsExpr, { padding: [48, 48], maxZoom: 14, animate: false });
            }
          } else {
            map.setMaxBounds(meta.bounds);
            map.setView(L.latLngBounds(meta.bounds).getCenter(), OFFLINE_LOCKED_ZOOM, { animate: false });
          }
        } else if (isValidOperationalBbox(operationalBbox)) {
          const [centerLat, centerLon] = operationalBboxCenter(operationalBbox);
          map.setView([centerLat, centerLon], OFFLINE_LOCKED_ZOOM, { animate: false });
        } else {
          map.setView(OFFLINE_CENTER, OFFLINE_LOCKED_ZOOM, { animate: false });
        }
      } catch {
        // map panes not ready yet
      }
    };

    const scheduleOfflineView = (fromResize = false) => {
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => applyOfflineView(fromResize), fromResize ? 50 : 0);
    };

    map.whenReady(() => {
      if (cancelled) return;
      requestAnimationFrame(() => scheduleOfflineView(false));
    });

    const handleResize = () => scheduleOfflineView(true);
    map.on('resize', handleResize);

    return () => {
      cancelled = true;
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      map.off('resize', handleResize);
      resetBounds();
    };
  }, [map, isActive, meta.bounds, meta.maxZoom, meta.minZoom, operationalBbox]);

  return null;
}

function MapBboxDrawer({
  enabled,
  onBboxSelect,
  clampBounds = null,
}: {
  enabled: boolean;
  onBboxSelect?: (bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number }) => void;
  clampBounds?: OperationalBbox | null;
}) {
  const map = useMap();
  const drawingRef = useRef<L.Rectangle | null>(null);
  const startPointRef = useRef<L.LatLng | null>(null);

  const clampLatLng = (latlng: L.LatLng): L.LatLng => {
    if (!clampBounds) return latlng;
    const clamped = clampLatLonToBbox(latlng.lat, latlng.lng, clampBounds);
    return L.latLng(clamped.lat, clamped.lon);
  };

  useEffect(() => {
    if (!enabled) {
      // 清除绘制状态
      if (drawingRef.current) {
        map.removeLayer(drawingRef.current);
        drawingRef.current = null;
      }
      startPointRef.current = null;
      map.getContainer().style.cursor = '';
      // 重新启用地图拖拽
      map.dragging.enable();
      return;
    }

    // 启用绘制模式
    map.getContainer().style.cursor = 'crosshair';
    // 禁用地图拖拽，防止绘制时地图移动
    map.dragging.disable();

    const handleMouseDown = (e: L.LeafletMouseEvent) => {
      if (!enabled) return;
      startPointRef.current = clampLatLng(e.latlng);
    };

    const handleMouseMove = (e: L.LeafletMouseEvent) => {
      if (!enabled || !startPointRef.current) return;

      const bounds = L.latLngBounds(startPointRef.current, clampLatLng(e.latlng));

      if (drawingRef.current) {
        drawingRef.current.setBounds(bounds);
      } else {
        drawingRef.current = L.rectangle(bounds, {
          color: '#8b5cf6',
          weight: 2,
          fillColor: '#8b5cf6',
          fillOpacity: 0.2,
          dashArray: '5, 5',
        }).addTo(map);
      }
    };

    const handleMouseUp = (e: L.LeafletMouseEvent) => {
      if (!enabled || !startPointRef.current) return;

      const bounds = L.latLngBounds(startPointRef.current, clampLatLng(e.latlng));
      const northEast = bounds.getNorthEast();
      const southWest = bounds.getSouthWest();

      // 确保min/max正确
      const bbox = {
        minLat: Math.min(southWest.lat, northEast.lat),
        maxLat: Math.max(southWest.lat, northEast.lat),
        minLon: Math.min(southWest.lng, northEast.lng),
        maxLon: Math.max(southWest.lng, northEast.lng),
      };

      // 清除绘制
      if (drawingRef.current) {
        map.removeLayer(drawingRef.current);
        drawingRef.current = null;
      }
      startPointRef.current = null;

      // 触发回调
      if (onBboxSelect) {
        onBboxSelect(bbox);
      }
    };

    map.on('mousedown', handleMouseDown);
    map.on('mousemove', handleMouseMove);
    map.on('mouseup', handleMouseUp);

    return () => {
      map.off('mousedown', handleMouseDown);
      map.off('mousemove', handleMouseMove);
      map.off('mouseup', handleMouseUp);
      if (drawingRef.current) {
        map.removeLayer(drawingRef.current);
        drawingRef.current = null;
      }
      startPointRef.current = null;
      map.getContainer().style.cursor = '';
      // 重新启用地图拖拽
      map.dragging.enable();
    };
  }, [map, enabled, onBboxSelect, clampBounds]);

  return null;
}

function MapBboxDisplay({
  bbox,
  highlightSearchArea = false,
}: {
  bbox: { minLat: number; minLon: number; maxLat: number; maxLon: number } | null | undefined;
  highlightSearchArea?: boolean;
}) {
  const map = useMap();
  const rectangleRef = useRef<L.Rectangle | null>(null);

  useEffect(() => {
    if (!bbox) {
      if (rectangleRef.current) {
        map.removeLayer(rectangleRef.current);
        rectangleRef.current = null;
      }
      return;
    }

    const bounds: L.LatLngBoundsExpression = [
      [bbox.minLat, bbox.minLon],
      [bbox.maxLat, bbox.maxLon],
    ];

    if (rectangleRef.current) {
      rectangleRef.current.setBounds(bounds);
      rectangleRef.current.setStyle({
        color: highlightSearchArea ? '#f59e0b' : '#8b5cf6',
        weight: highlightSearchArea ? 2.2 : 2,
        fillColor: highlightSearchArea ? '#f59e0b' : '#8b5cf6',
        fillOpacity: highlightSearchArea ? 0.14 : 0,
        dashArray: highlightSearchArea ? '8 6' : undefined,
      });
    } else {
      rectangleRef.current = L.rectangle(bounds, {
        color: highlightSearchArea ? '#f59e0b' : '#8b5cf6',
        weight: highlightSearchArea ? 2.2 : 2,
        fillColor: highlightSearchArea ? '#f59e0b' : '#8b5cf6',
        fillOpacity: highlightSearchArea ? 0.14 : 0,
        dashArray: highlightSearchArea ? '8 6' : undefined,
      }).addTo(map);
    }

    return () => {
      if (rectangleRef.current) {
        map.removeLayer(rectangleRef.current);
        rectangleRef.current = null;
      }
    };
  }, [map, bbox, highlightSearchArea]);

  return null;
}

function MapOperationalAreaFocus({
  bbox,
  focusKey = 0,
  restrictPan = false,
  isOfflineLayer = false,
  offlineTileBounds = null,
}: {
  bbox: OperationalBbox | null | undefined;
  focusKey?: number;
  restrictPan?: boolean;
  isOfflineLayer?: boolean;
  offlineTileBounds?: [[number, number], [number, number]] | null;
}) {
  const map = useMap();
  const lastFocusKeyRef = useRef(-1);

  useEffect(() => {
    if (!isMapReady(map)) return;

    const resetBounds = () => {
      try {
        map.setMaxBounds(null as any);
      } catch {
        // map destroyed
      }
    };

    if (!isValidOperationalBbox(bbox)) {
      resetBounds();
      return resetBounds;
    }

    const bounds: L.LatLngBoundsExpression = [
      [bbox.minLat, bbox.minLon],
      [bbox.maxLat, bbox.maxLon],
    ];
    const shouldFocus = focusKey !== lastFocusKeyRef.current;
    if (shouldFocus) {
      lastFocusKeyRef.current = focusKey;
      try {
        const insideOfflineTiles = isOfflineLayer
          && offlineTileBounds
          && isBboxInsideLatLonBounds(bbox, offlineTileBounds);
        if (insideOfflineTiles) {
          const [centerLat, centerLon] = operationalBboxCenter(bbox);
          map.setView([centerLat, centerLon], OFFLINE_LOCKED_ZOOM, { animate: true, duration: 0.45 });
        } else {
          map.fitBounds(bounds, {
            padding: [48, 48],
            maxZoom: 16,
            animate: true,
            duration: 0.45,
          });
        }
      } catch {
        // ignore invalid bounds
      }
    }

    if (restrictPan) {
      try {
        map.setMaxBounds(L.latLngBounds(bounds).pad(0.02));
      } catch {
        // ignore invalid bounds
      }
    } else {
      resetBounds();
    }

    return resetBounds;
  }, [map, bbox, focusKey, restrictPan, isOfflineLayer, offlineTileBounds]);

  return null;
}

export default function StaticMap2D({
  center,
  zoom = 8,
  resizeTrigger,
  baseLayer = 'offline',
  children,
  bboxPickingEnabled = false,
  onBboxSelect,
  bbox,
  bboxFocusKey = 0,
  restrictPanToBbox = false,
  showBboxBorder = true,
  bboxSearchAreaHighlight = false,
}: StaticMap2DProps) {
  const [offlineMeta, setOfflineMeta] = useState<OfflineMeta>({
    bounds: null,
    maxZoom: null,
    minZoom: null,
  });
  const [offlineAvailable, setOfflineAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    if (baseLayer !== 'offline') {
      setOfflineMeta({ bounds: null, maxZoom: null, minZoom: null });
      setOfflineAvailable(null);
      return;
    }

    let cancelled = false;
    fetch('/api/v1/tiles/status')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setOfflineAvailable(Boolean(data.available));
        if (!data.available) return;
        const meta = data.metadata || {};
        const newMeta: OfflineMeta = { bounds: null, maxZoom: null, minZoom: null };

        if (meta.bounds) {
          const parts = meta.bounds.split(',').map(Number);
          if (parts.length === 4 && parts.every((n: number) => Number.isFinite(n))) {
            const [minLon, minLat, maxLon, maxLat] = parts;
            newMeta.bounds = [[minLat, minLon], [maxLat, maxLon]];
          }
        }
        if (meta.maxzoom) {
          const z = Number(meta.maxzoom);
          if (Number.isFinite(z)) newMeta.maxZoom = z;
        }
        if (meta.minzoom) {
          const z = Number(meta.minzoom);
          if (Number.isFinite(z)) newMeta.minZoom = z;
        }
        setOfflineMeta(newMeta);
      })
      .catch(() => {
        if (!cancelled) {
          setOfflineAvailable(false);
          setOfflineMeta({ bounds: null, maxZoom: null, minZoom: null });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [baseLayer]);

  const mapCenter = useMemo<[number, number]>(() => {
    if (center) return center;
    if (isValidOperationalBbox(bbox)) {
      return operationalBboxCenter(bbox);
    }
    if (baseLayer === 'offline') return OFFLINE_CENTER;
    return DEFAULT_CENTER;
  }, [center, baseLayer, bbox]);

  const isOfflineLayer = baseLayer === 'offline';
  const bboxClampBounds = useMemo<OperationalBbox | null>(() => {
    if (!isOfflineLayer) return null;
    if (offlineMeta.bounds) {
      const [[minLat, minLon], [maxLat, maxLon]] = offlineMeta.bounds;
      return { minLat, minLon, maxLat, maxLon };
    }
    return DEFAULT_OFFLINE_MAP_BBOX;
  }, [isOfflineLayer, offlineMeta.bounds]);
  const mapZoom = isOfflineLayer ? OFFLINE_LOCKED_ZOOM : zoom;
  const mapMinZoom = isOfflineLayer ? OFFLINE_LOCKED_ZOOM : ONLINE_MIN_ZOOM;
  const mapMaxZoom = isOfflineLayer ? OFFLINE_LOCKED_ZOOM : ONLINE_MAX_ZOOM;

  return (
    <div className="w-full h-full relative">
      <MapContainer
        key={isOfflineLayer ? 'offline-map' : `online-map-${baseLayer}`}
        center={mapCenter}
        zoom={mapZoom}
        minZoom={mapMinZoom}
        maxZoom={mapMaxZoom}
        zoomControl={false}
        className="w-full !h-full"
        zoomAnimation={false}
        fadeAnimation={false}
        markerZoomAnimation={false}
      >
        {baseLayer === 'vector' && (
          <TileLayer
            key="amap-vector"
            attribution="&copy; 高德地图"
            url="https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}"
            subdomains={['1', '2', '3', '4']}
            maxZoom={ONLINE_MAX_ZOOM}
          />
        )}
        {baseLayer === 'arcgis' && (
          <TileLayer
            key="arcgis-imagery"
            attribution="Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community"
            url={ARCGIS_TILE_URL}
            maxNativeZoom={19}
            maxZoom={ONLINE_MAX_ZOOM}
            tileSize={256}
          />
        )}
        {baseLayer === 'offline' && (
          <TileLayer
            key="offline-tiles"
            attribution="离线地图"
            url="/api/v1/tiles/{z}/{x}/{y}.png"
            bounds={offlineMeta.bounds || undefined}
            minZoom={OFFLINE_LOCKED_ZOOM}
            maxZoom={OFFLINE_LOCKED_ZOOM}
            tileSize={256}
            errorTileUrl="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
          />
        )}
        <MapResizeHandler resizeTrigger={resizeTrigger} />
        <MapBaseLayerSync baseLayer={baseLayer} center={mapCenter} zoom={zoom} />
        {!isOfflineLayer && (
          <MapCenterHandler center={mapCenter} zoom={zoom} />
        )}
        <MapOfflineHandler meta={offlineMeta} isActive={isOfflineLayer} operationalBbox={bbox} />
        <MapBboxDrawer enabled={bboxPickingEnabled} onBboxSelect={onBboxSelect} clampBounds={bboxClampBounds} />
        {showBboxBorder && <MapBboxDisplay bbox={bbox} highlightSearchArea={bboxSearchAreaHighlight} />}
        <MapOperationalAreaFocus
          bbox={bbox}
          focusKey={bboxFocusKey}
          restrictPan={restrictPanToBbox}
          isOfflineLayer={isOfflineLayer}
          offlineTileBounds={offlineMeta.bounds}
        />
        {children}
      </MapContainer>

      {isOfflineLayer && offlineAvailable === false && (
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[500] flex justify-center px-4">
          <div className="rounded-lg border border-amber-500/40 bg-black/70 px-4 py-2 text-sm text-amber-100 shadow-lg">
            离线地图未就绪：请确认后端已启动且存在 map_tiles.mbtiles，或切换为「标准 / ArcGIS」图层
          </div>
        </div>
      )}

      <div
        className="pointer-events-none absolute inset-0"
        style={{ filter: 'saturate(1.1) contrast(1.05) brightness(1.08)' }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-white/8 via-transparent to-white/6" />
        <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 60px rgba(0,0,0,0.06)' }} />
      </div>
    </div>
  );
}
