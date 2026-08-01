/**
 * 战场态势模块导出
 */

// UI 组件
export { default as Battlefield2DView } from './ui/Battlefield2DView';
export { default as Battlefield3DView } from './ui/Battlefield3DView';
export { default as BattlefieldSidePanel } from './ui/BattlefieldSidePanel';
export { default as BattlefieldInfoPanel } from './ui/BattlefieldInfoPanel';
export { default as BattlefieldStatusBar } from './ui/BattlefieldStatusBar';
export { default as BattlefieldEventTimeline } from './ui/BattlefieldEventTimeline';
export { default as BattlefieldTaskSelector } from './ui/BattlefieldTaskSelector';
export { default as BattlefieldSimControls } from './ui/BattlefieldSimControls';
export { default as BattlefieldQuickStats } from './ui/BattlefieldQuickStats';
export { default as BattlefieldSituationPanel } from './ui/BattlefieldSituationPanel';
export { default as BattlefieldMinimap } from './ui/BattlefieldMinimap';

// 3D 场景组件
export { default as ThreeScene } from './scene/ThreeScene';
export { default as SkySphere } from './scene/SkySphere';
export { default as GroundGrid } from './scene/GroundGrid';

// 3D 实体组件
export { default as Aircraft3D } from './entities/Aircraft3D';
export { default as Missile3D } from './entities/Missile3D';

// 3D 效果组件
export { default as Radar3D } from './effects/Radar3D';
export { default as ThreatZone3D } from './effects/ThreatZone3D';
export { default as Trail3D } from './effects/Trail3D';
export { default as Explosion3D, ExplosionManager3D } from './effects/Explosion3D';
export { default as ExplosionLayer2D, eventsToMapExplosions } from './map/ExplosionLayer2D';
export { default as CommunicationLinks3D } from './effects/CommunicationLinks3D';

// 控制组件
export { default as CameraControls } from './controls/CameraControls';

// 地图组件
export { EntityMarkersLayer, TrailLayer } from './map';
