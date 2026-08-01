/**
 * 场景配置向导类型定义
 * 基于维度组合的场景配置系统
 * 
 * 涵盖项目中全部YAML配置功能：
 * - 核心场景配置
 * - 飞机高级配置（类型、编队、数据链）
 * - 传感器系统
 * - 态势感知
 * - 编队指挥决策
 * - 战术库
 * - 路径规划
 * - 通信系统
 * - 完整奖励函数
 */

import { generateAircraftId } from '@/types/scenarioConfig'

export { generateAircraftId }

// ============================================================
//                     核心维度类型
// ============================================================

/**
 * 场景类型
 */
export type SceneType = 'single' | '1v1' | 'NvM'

/**
 * 武器类型
 */
export type WeaponType = 'none' | 'armed'

/**
 * 控制结构
 */
export type ControlStructure = 'direct' | 'hierarchical'

/**
 * 对战模式
 */
export type BattleMode = 'selfplay' | 'baseline' | 'shared' | 'none'

/**
 * 基线智能体类型
 */
export type BaselineAgentType = 'pursue' | 'maneuver' | 'dodge' | 'straight'

/**
 * 自对弈算法
 */
export type SelfplayAlgorithm = 'sp' | 'fsp' | 'pfsp'

/**
 * 初始态势
 */
export type InitialPosture = 'opposite' | 'pursue' | 'parallel' | 'random' | 'custom'

// ============================================================
//                    飞机高级配置类型
// ============================================================

/**
 * 飞机类型
 */
export type AircraftType = 
  | 'fixed_wing'        // 固定翼
  | 'rotary_wing'       // 旋翼

/**
 * 编队角色
 */
export type FormationRole = 'leader' | 'wingman' | 'free'

/**
 * 数据链类型
 */
export type DatalinkType = 
  | 'none'      // 无数据链
  | 'basic'     // 基础数据链（100km, 0.5Hz）
  | 'standard'  // 标准数据链（200km, 1Hz, 0.2s延迟）
  | 'advanced'  // 高级数据链（300km, 2Hz, 0.1s延迟）
  | 'tactical'  // 战术数据链Link-16（500km, 5Hz, 0.05s延迟）

/**
 * 战术模式
 */
export type TacticsMode = 'recommend' | 'fixed' | 'phase'

/**
 * 路径规划模式
 */
export type PathPlanningMode = 
  | 'direct' 
  | 'threat_avoidance' 
  | 'terrain_following' 
  | 'optimal_time' 
  | 'optimal_fuel'

// ============================================================
//                     配置接口
// ============================================================

/**
 * 飞机武器配置
 */
export interface AircraftWeaponConfig {
  missile_count: number
  missile_model: string
  gun_enabled: boolean
  gun_rounds: number
  chaff_count: number
  flare_count: number
}

/**
 * 飞机传感器配置
 */
export interface AircraftSensorConfig {
  radar_enabled: boolean
  radar_range: number
  radar_model?: string
  rwr_enabled: boolean
  mws_enabled: boolean
}

/**
 * 单架飞机配置（完整版）
 */
export interface AircraftConfigWizard {
  id: string
  coalition: 'Red' | 'Blue'
  model: string
  
  // 初始状态
  init_state: {
    longitude: number
    latitude: number
    altitude_ft: number
    heading_deg: number
    speed_fps: number
  }
  
  // ===== 高级配置 =====
  // 飞机类型
  aircraft_type?: AircraftType
  
  // 编队配置
  formation_role?: FormationRole
  formation_id?: string
  
  // 通信配置
  datalink_type?: DatalinkType
  
  // 自主等级 (0=遥控, 5=完全自主)
  autonomy_level?: number
  
  // 武器配置（根据 weaponType 自动显示/隐藏）
  weapons?: AircraftWeaponConfig
  
  // 传感器配置
  sensors?: AircraftSensorConfig
}

// ============================================================
//                     传感器系统配置
// ============================================================

/**
 * 传感器系统配置
 */
export interface SensorSystemConfig {
  enable_sensor_system: boolean       // 启用传感器系统
  use_sensor_obs: boolean             // 使用传感器观测
  sensor_fusion_enabled: boolean      // 传感器融合
  
  // 雷达参数
  radar_detection_range: number       // 探测距离 (m)
  radar_azimuth_fov: number           // 方位角视场 (度)
  radar_elevation_fov: number         // 俯仰角视场 (度)
}

// ============================================================
//                     态势感知配置
// ============================================================

/**
 * 态势感知配置
 */
export interface SituationAwarenessConfig {
  enable_situation_awareness: boolean // 启用态势感知
  use_situation_obs: boolean          // 态势观测 (+4维)
}

// ============================================================
//                     编队指挥决策配置
// ============================================================

/**
 * 编队指挥决策配置
 */
export interface CommandDecisionConfig {
  enable_command_decision: boolean        // 编队指挥决策
  enable_auto_command_execution: boolean  // 僚机自动执行任务
  enable_task_formation_policy: boolean   // 任务驱动队形策略
}

// ============================================================
//                     战术库配置
// ============================================================

/**
 * 战术库配置
 */
export interface TacticsModuleConfig {
  enable_tactics_module: boolean          // 启用战术库
  tactics_config: string                  // 战术配置文件
  tactics_mode: TacticsMode               // 战术模式
  tactics_recommend_top_k: number         // 推荐战术数量
  tactics_update_interval: number         // 战术执行间隔（秒）
  tactics_skip_when_assigned: boolean     // 已分配任务时跳过
  enable_battlefield_assessment: boolean  // 战场评估
  enable_tactic_discovery: boolean        // 记录战术成效
  tactic_success_threshold: number        // 战术成功阈值
  tactics_update_elo: boolean             // ELO更新
}

// ============================================================
//                     路径规划配置
// ============================================================

/**
 * 路径规划配置
 */
export interface PathPlanningConfig {
  enable_path_planning: boolean           // 启用路径规划
  path_planning_mode: PathPlanningMode    // 规划模式
  path_apply_guidance: boolean            // 应用路径导航
  path_replan_interval: number            // 重规划间隔（秒）
  path_grid_resolution: number            // 网格分辨率（米）
  path_threat_margin: number              // 威胁规避余量（米）
  path_max_iterations: number             // A*最大迭代次数
  
  // 代价权重
  path_distance_weight: number
  path_threat_weight: number
  path_altitude_weight: number
  path_heading_weight: number
  
  // 观测/动作
  use_path_obs: boolean                   // 路径规划观测 (+6维)
  use_path_action: boolean                // 路径规划动作
}

// ============================================================
//                     通信系统配置
// ============================================================

/**
 * 通信系统配置
 */
export interface CommunicationConfig {
  use_comm_obs: boolean                   // 通信观测 (+6维)
  use_formation_obs: boolean              // 编队观测 (+8维)
  use_tactical_obs: boolean               // 战术观察 (+6维)
}

// ============================================================
//                     任务规划配置
// ============================================================

/**
 * 任务规划配置
 */
export interface MissionPlanningConfig {
  use_mission_obs: boolean                // 任务航点观测 (+4维)
  use_task_execution_reward: boolean      // 任务执行奖励
  enable_effectiveness_eval: boolean      // 作战效能评估
  effectiveness_report_interval: number   // 效能报告间隔
  
  // 任务分配参数
  task_allocator_max_assignments: number
  task_allocator_min_score: number
  task_allocator_allow_shared: boolean
  
  // 任务完成判定
  mission_complete_hold_steps: number
  attack_complete_distance: number
  defend_safe_distance: number
  escort_complete_distance: number
}

/**
 * 仿真参数配置
 */
export interface SimulationConfig {
  sim_freq: number
  agent_interaction_steps: number
  max_steps: number
  battle_field_center: [number, number, number]
}

/**
 * 终止条件配置
 */
export interface TerminationConfig {
  // 始终启用
  timeout: boolean
  low_altitude: boolean
  extreme_state: boolean
  
  // 可选
  overload: boolean
  fuel_exhausted: boolean
  
  // 参数
  altitude_limit: number
  acceleration_limit: number
}

/**
 * 奖励函数配置（完整版）
 */
export interface RewardConfigWizard {
  // ===== 基础奖励 =====
  // 姿态奖励（对抗场景）
  posture_reward: boolean
  posture_scale: number
  posture_potential: boolean
  posture_orientation_version: 'v1' | 'v2'
  posture_range_version: 'v1' | 'v2' | 'v3'
  
  // 高度奖励（始终可用）
  altitude_reward: boolean
  altitude_scale: number
  altitude_safe: number           // 安全高度 (km)
  altitude_danger: number         // 危险高度 (km)
  
  // 导弹姿态奖励（有武器）
  missile_posture_reward: boolean
  missile_posture_scale: number
  missile_posture_hit_range: number  // 命中距离 (m)
  
  // 射击惩罚（有武器）
  shoot_penalty_reward: boolean
  shoot_penalty_scale: number
  
  // 事件驱动奖励（对抗场景）
  event_driven_reward: boolean
  event_driven_scale: number
  event_driven_potential: boolean
  
  // 航向奖励（单机）
  heading_reward: boolean
  heading_scale: number
  
  // 战术奖励
  tactical_reward: boolean
  tactical_scale: number
  
  // ===== 编队奖励组（多机） =====
  use_formation_rewards: boolean      // 启用编队奖励组合
  
  // 编队保持奖励
  formation_keeping_reward: boolean
  formation_keeping_scale: number
  formation_keeping_tolerance: number  // 偏差容忍度 (m)
  
  // 长机指挥奖励
  leadership_reward: boolean
  leadership_scale: number
  
  // 协同攻击奖励
  coordinated_attack_reward: boolean
  coordinated_attack_scale: number
  coordinated_attack_timeout: number   // 协同窗口 (步)
  
  // 通信协作奖励
  communication_reward: boolean
  communication_scale: number
  
  // 数据链依赖奖励
  datalink_dependency_reward: boolean
  datalink_dependency_scale: number
  
  // ===== 其他可选奖励 =====
  // 无人机消耗奖励
  expendable_reward: boolean
  expendable_scale: number
}

/**
 * 自对弈配置
 */
export interface SelfplayConfig {
  algorithm: SelfplayAlgorithm
  init_elo: number
  n_choose_opponents: number
  max_pool_size: number
}

/**
 * 高级功能配置（分组）
 */
export interface AdvancedFeaturesConfig {
  // 传感器系统
  sensor: SensorSystemConfig
  
  // 态势感知
  situationAwareness: SituationAwarenessConfig
  
  // 编队指挥决策
  commandDecision: CommandDecisionConfig
  
  // 战术库
  tactics: TacticsModuleConfig
  
  // 路径规划
  pathPlanning: PathPlanningConfig
  
  // 通信系统
  communication: CommunicationConfig
  
  // 任务规划
  missionPlanning: MissionPlanningConfig
}

/**
 * 完整场景配置
 */
export interface ScenarioWizardConfig {
  // 第一层：核心维度
  sceneType: SceneType
  weaponType: WeaponType
  controlStructure: ControlStructure
  battleMode: BattleMode
  
  // 多机场景参数
  redCount: number
  blueCount: number
  
  // 初始态势
  initialPosture: InitialPosture
  
  // 仿真参数
  simulation: SimulationConfig
  
  // 飞机配置
  aircrafts: AircraftConfigWizard[]
  
  // 终止条件
  terminations: TerminationConfig
  
  // 奖励配置
  rewards: RewardConfigWizard
  
  // ===== 高级功能 =====
  advancedFeatures: AdvancedFeaturesConfig
  
  // 是否启用高级功能（快捷开关）
  enableAdvancedFeatures: boolean
  
  // 对战模式相关
  baselineType?: BaselineAgentType
  selfplayConfig?: SelfplayConfig
  
  // 元信息
  inferredTaskType: string
  warnings: string[]
}

// ============================================================
//                     选项定义
// ============================================================

/**
 * 场景类型选项
 */
export const SCENE_TYPE_OPTIONS: Array<{
  value: SceneType
  label: string
  description: string
  icon: string
}> = [
  { value: 'single', label: '单机控制', description: '单架飞机控制任务，无对抗', icon: '🎯' },
  { value: '1v1', label: '1v1 对抗', description: '一对一空战对抗', icon: '⚔️' },
  { value: 'NvM', label: 'N vs M 多机', description: '多机编队对抗，支持自定义数量', icon: '👥' },
]

/**
 * 武器类型选项
 */
export const WEAPON_TYPE_OPTIONS: Array<{
  value: WeaponType
  label: string
  description: string
  icon: string
}> = [
  { value: 'none', label: '无武器', description: '纯机动对抗，不携带武器', icon: '🛩️' },
  { value: 'armed', label: '有武器', description: '携带全套武器（导弹、机炮、干扰弹）', icon: '🚀' },
]

/**
 * 控制结构选项
 */
export const CONTROL_STRUCTURE_OPTIONS: Array<{
  value: ControlStructure
  label: string
  description: string
  icon: string
}> = [
  { value: 'direct', label: '直接控制', description: '直接控制舵面（副翼/升降/方向/油门）', icon: '🎮' },
  { value: 'hierarchical', label: '分层控制', description: '高层指令（高度/航向/速度），底层自动转换', icon: '📊' },
]

/**
 * 对战模式选项
 */
export const BATTLE_MODE_OPTIONS: Array<{
  value: BattleMode
  label: string
  description: string
  icon: string
  forSingle: boolean
}> = [
  { value: 'selfplay', label: '自对弈', description: '双方使用相同策略网络互相训练', icon: '🔄', forSingle: false },
  { value: 'baseline', label: '对战基线', description: '己方用训练网络，敌方用规则基线', icon: '🤖', forSingle: false },
  { value: 'shared', label: '共享网络', description: '双方共用一个网络（共同学习）', icon: '🔗', forSingle: false },
  { value: 'none', label: '无对战', description: '单机任务，无需对战模式', icon: '➖', forSingle: true },
]

/**
 * 基线智能体选项
 */
export const BASELINE_AGENT_OPTIONS: Array<{
  value: BaselineAgentType
  label: string
  description: string
}> = [
  { value: 'pursue', label: '追踪型', description: '积极追踪目标' },
  { value: 'maneuver', label: '机动型', description: '随机机动规避' },
  { value: 'dodge', label: '规避型', description: '优先规避攻击' },
  { value: 'straight', label: '直飞型', description: '直线飞行，用于测试' },
]

/**
 * 自对弈算法选项
 */
export const SELFPLAY_ALGORITHM_OPTIONS: Array<{
  value: SelfplayAlgorithm
  label: string
  description: string
}> = [
  { value: 'sp', label: 'SP', description: '标准自对弈 - 对抗最新策略' },
  { value: 'fsp', label: 'FSP', description: '虚拟自对弈 - 对抗历史策略' },
  { value: 'pfsp', label: 'PFSP', description: '优先虚拟自对弈 - 优先对抗强者' },
]

/**
 * 初始态势选项
 */
export const INITIAL_POSTURE_OPTIONS: Array<{
  value: InitialPosture
  label: string
  description: string
}> = [
  { value: 'opposite', label: '相对迎头', description: '双方面对面，距离 20km' },
  { value: 'pursue', label: '追尾态势', description: '一方在另一方后方' },
  { value: 'parallel', label: '平行编队', description: '双方平行飞行' },
  { value: 'random', label: '随机位置', description: '随机初始化位置和航向' },
  { value: 'custom', label: '自定义', description: '手动配置每架飞机位置' },
]

/**
 * 导弹型号选项
 */
export const MISSILE_MODEL_OPTIONS: Array<{
  value: string
  label: string
  description: string
}> = [
  { value: 'AIM-9L', label: 'AIM-9L', description: '红外制导近距格斗导弹' },
  { value: 'AIM-9M', label: 'AIM-9M', description: '改进型红外，抗干扰增强' },
  { value: 'AIM-9X', label: 'AIM-9X', description: '先进红外，离轴90°发射' },
  { value: 'AIM-120A', label: 'AIM-120A', description: '中距主动雷达，75km射程' },
  { value: 'AIM-120C', label: 'AIM-120C', description: '改进型AMRAAM，105km射程' },
  { value: 'AIM-120D', label: 'AIM-120D', description: '最新型AMRAAM，160km射程' },
  { value: 'PL-5E', label: 'PL-5E', description: '近距红外制导，16km射程' },
  { value: 'PL-8', label: 'PL-8', description: '中距红外制导，20km射程' },
  { value: 'PL-12', label: 'PL-12', description: '中距主动雷达，100km射程' },
  { value: 'PL-15', label: 'PL-15', description: '远距主动雷达，200km射程' },
]

const RADAR_GUIDED_MISSILE_MODELS = new Set([
  'AIM-7M',
  'AIM-7F',
  'PL-11',
  'AIM-120A',
  'AIM-120C',
  'AIM-120D',
  'PL-12',
  'PL-15',
])

/**
 * 飞机类型选项
 */
export const AIRCRAFT_TYPE_OPTIONS: Array<{
  value: AircraftType
  label: string
  description: string
  icon: string
}> = [
  { value: 'fixed_wing', label: '固定翼', description: '固定翼作战平台', icon: '✈️' },
  { value: 'rotary_wing', label: '旋翼', description: '旋翼作战平台', icon: '🚁' },
]

/**
 * 编队角色选项
 */
export const FORMATION_ROLE_OPTIONS: Array<{
  value: FormationRole
  label: string
  description: string
  icon: string
}> = [
  { value: 'leader', label: '长机', description: '指挥编队、分配任务', icon: '👑' },
  { value: 'wingman', label: '僚机', description: '跟随长机、执行命令', icon: '🛡️' },
  { value: 'free', label: '自由', description: '无编队约束', icon: '🆓' },
]

/**
 * 数据链类型选项
 */
export const DATALINK_TYPE_OPTIONS: Array<{
  value: DatalinkType
  label: string
  description: string
  specs: string
}> = [
  { value: 'none', label: '无数据链', description: '不具备数据链通信', specs: '无' },
  { value: 'basic', label: '基础数据链', description: '仅状态共享', specs: '100km, 0.5Hz, 0.5s延迟' },
  { value: 'standard', label: '标准数据链', description: '状态+航迹共享', specs: '200km, 1Hz, 0.2s延迟' },
  { value: 'advanced', label: '高级数据链', description: '低延迟高带宽', specs: '300km, 2Hz, 0.1s延迟' },
  { value: 'tactical', label: 'Link-16战术数据链', description: '军事级战术数据链', specs: '500km, 5Hz, 0.05s延迟' },
]

/**
 * 战术模式选项
 */
export const TACTICS_MODE_OPTIONS: Array<{
  value: TacticsMode
  label: string
  description: string
}> = [
  { value: 'recommend', label: '推荐模式', description: '战术库根据态势推荐战术' },
  { value: 'fixed', label: '固定模式', description: '使用固定预设战术' },
  { value: 'phase', label: '阶段模式', description: '根据战斗阶段切换战术' },
]

/**
 * 路径规划模式选项
 */
export const PATH_PLANNING_MODE_OPTIONS: Array<{
  value: PathPlanningMode
  label: string
  description: string
}> = [
  { value: 'direct', label: '直达模式', description: '最短路径直达目标' },
  { value: 'threat_avoidance', label: '威胁规避', description: '绕开威胁区域' },
  { value: 'terrain_following', label: '地形跟随', description: '贴地飞行隐蔽' },
  { value: 'optimal_time', label: '最优时间', description: '最短时间到达' },
  { value: 'optimal_fuel', label: '最优燃油', description: '最省燃油路径' },
]

/**
 * 飞机型号选项
 */
export const AIRCRAFT_MODEL_OPTIONS: Array<{
  value: string
  label: string
  country: string
  generation: string
}> = [
  { value: 'fixed_wing', label: '固定翼', country: 'Generic', generation: '标准' },
  { value: 'rotary_wing', label: '旋翼', country: 'Generic', generation: '标准' },
]

// ============================================================
//                     默认配置
// ============================================================

/**
 * 默认武器配置
 */
export const DEFAULT_WEAPON_CONFIG: AircraftWeaponConfig = {
  missile_count: 2,
  missile_model: 'AIM-9L',
  gun_enabled: true,
  gun_rounds: 500,
  chaff_count: 30,
  flare_count: 30,
}

/**
 * 默认传感器配置
 */
export const DEFAULT_SENSOR_CONFIG: AircraftSensorConfig = {
  radar_enabled: true,
  radar_range: 80000,
  rwr_enabled: true,
  mws_enabled: true,
}

/**
 * 默认仿真配置
 */
export const DEFAULT_SIMULATION_CONFIG: SimulationConfig = {
  sim_freq: 60,
  agent_interaction_steps: 12,
  max_steps: 1000,
  battle_field_center: [120.0, 60.0, 0.0],
}

/**
 * 默认终止条件配置
 */
export const DEFAULT_TERMINATION_CONFIG: TerminationConfig = {
  timeout: true,
  low_altitude: true,
  extreme_state: true,
  overload: false,
  fuel_exhausted: false,
  altitude_limit: 2500,
  acceleration_limit: 10.0,
}

/**
 * 默认奖励配置（完整版）
 */
export const DEFAULT_REWARD_CONFIG: RewardConfigWizard = {
  // 基础奖励
  posture_reward: true,
  posture_scale: 15.0,
  posture_potential: true,
  posture_orientation_version: 'v2',
  posture_range_version: 'v3',
  
  altitude_reward: true,
  altitude_scale: 1.0,
  altitude_safe: 4.0,
  altitude_danger: 3.5,
  
  missile_posture_reward: false,
  missile_posture_scale: 30.0,
  missile_posture_hit_range: 3000,
  
  shoot_penalty_reward: false,
  shoot_penalty_scale: 1.0,
  
  event_driven_reward: true,
  event_driven_scale: 1.0,
  event_driven_potential: true,
  
  heading_reward: false,
  heading_scale: 1.0,
  
  tactical_reward: false,
  tactical_scale: 5.0,
  
  // 编队奖励组
  use_formation_rewards: false,
  
  formation_keeping_reward: false,
  formation_keeping_scale: 0.1,
  formation_keeping_tolerance: 500,
  
  leadership_reward: false,
  leadership_scale: 0.15,
  
  coordinated_attack_reward: false,
  coordinated_attack_scale: 0.2,
  coordinated_attack_timeout: 100,
  
  communication_reward: false,
  communication_scale: 0.1,
  
  datalink_dependency_reward: false,
  datalink_dependency_scale: 0.15,
  
  expendable_reward: false,
  expendable_scale: 1.0,
}

/**
 * 默认传感器系统配置
 */
export const DEFAULT_SENSOR_SYSTEM_CONFIG: SensorSystemConfig = {
  enable_sensor_system: false,
  use_sensor_obs: false,
  sensor_fusion_enabled: false,
  radar_detection_range: 80000,
  radar_azimuth_fov: 120,
  radar_elevation_fov: 60,
}

/**
 * 默认态势感知配置
 */
export const DEFAULT_SITUATION_AWARENESS_CONFIG: SituationAwarenessConfig = {
  enable_situation_awareness: false,
  use_situation_obs: false,
}

/**
 * 默认编队指挥决策配置
 */
export const DEFAULT_COMMAND_DECISION_CONFIG: CommandDecisionConfig = {
  enable_command_decision: false,
  enable_auto_command_execution: false,
  enable_task_formation_policy: false,
}

/**
 * 默认战术库配置
 */
export const DEFAULT_TACTICS_MODULE_CONFIG: TacticsModuleConfig = {
  enable_tactics_module: false,
  tactics_config: 'default_tactics',
  tactics_mode: 'recommend',
  tactics_recommend_top_k: 1,
  tactics_update_interval: 1.0,
  tactics_skip_when_assigned: true,
  enable_battlefield_assessment: false,
  enable_tactic_discovery: false,
  tactic_success_threshold: 0.0,
  tactics_update_elo: false,
}

/**
 * 默认路径规划配置
 */
export const DEFAULT_PATH_PLANNING_CONFIG: PathPlanningConfig = {
  enable_path_planning: false,
  path_planning_mode: 'threat_avoidance',
  path_apply_guidance: true,
  path_replan_interval: 5.0,
  path_grid_resolution: 2000.0,
  path_threat_margin: 1000.0,
  path_max_iterations: 5000,
  path_distance_weight: 1.0,
  path_threat_weight: 5.0,
  path_altitude_weight: 0.5,
  path_heading_weight: 0.3,
  use_path_obs: false,
  use_path_action: false,
}

/**
 * 默认通信系统配置
 */
export const DEFAULT_COMMUNICATION_CONFIG: CommunicationConfig = {
  use_comm_obs: false,
  use_formation_obs: false,
  use_tactical_obs: false,
}

/**
 * 默认任务规划配置
 */
export const DEFAULT_MISSION_PLANNING_CONFIG: MissionPlanningConfig = {
  use_mission_obs: false,
  use_task_execution_reward: false,
  enable_effectiveness_eval: false,
  effectiveness_report_interval: 50,
  task_allocator_max_assignments: 4,
  task_allocator_min_score: 0.2,
  task_allocator_allow_shared: false,
  mission_complete_hold_steps: 20,
  attack_complete_distance: 1500.0,
  defend_safe_distance: 15000.0,
  escort_complete_distance: 1200.0,
}

/**
 * 默认高级功能配置
 */
export const DEFAULT_ADVANCED_FEATURES_CONFIG: AdvancedFeaturesConfig = {
  sensor: { ...DEFAULT_SENSOR_SYSTEM_CONFIG },
  situationAwareness: { ...DEFAULT_SITUATION_AWARENESS_CONFIG },
  commandDecision: { ...DEFAULT_COMMAND_DECISION_CONFIG },
  tactics: { ...DEFAULT_TACTICS_MODULE_CONFIG },
  pathPlanning: { ...DEFAULT_PATH_PLANNING_CONFIG },
  communication: { ...DEFAULT_COMMUNICATION_CONFIG },
  missionPlanning: { ...DEFAULT_MISSION_PLANNING_CONFIG },
}

/**
 * 默认自对弈配置
 */
export const DEFAULT_SELFPLAY_CONFIG: SelfplayConfig = {
  algorithm: 'pfsp',
  init_elo: 1000,
  n_choose_opponents: 1,
  max_pool_size: 0,
}

/**
 * 默认场景配置
 */
export const DEFAULT_SCENARIO_CONFIG: ScenarioWizardConfig = {
  sceneType: '1v1',
  weaponType: 'armed',
  controlStructure: 'hierarchical',
  battleMode: 'selfplay',
  redCount: 1,
  blueCount: 1,
  initialPosture: 'opposite',
  simulation: { ...DEFAULT_SIMULATION_CONFIG },
  aircrafts: [],
  terminations: { ...DEFAULT_TERMINATION_CONFIG },
  rewards: { ...DEFAULT_REWARD_CONFIG },
  advancedFeatures: { ...DEFAULT_ADVANCED_FEATURES_CONFIG },
  enableAdvancedFeatures: false,
  selfplayConfig: { ...DEFAULT_SELFPLAY_CONFIG },
  inferredTaskType: '',
  warnings: [],
}

/**
 * 全功能预设配置（用于多机协同场景）
 */
export const FULL_FEATURE_PRESET: Partial<ScenarioWizardConfig> = {
  enableAdvancedFeatures: true,
  advancedFeatures: {
    sensor: {
      enable_sensor_system: true,
      use_sensor_obs: true,
      sensor_fusion_enabled: true,
      radar_detection_range: 80000,
      radar_azimuth_fov: 120,
      radar_elevation_fov: 60,
    },
    situationAwareness: {
      enable_situation_awareness: true,
      use_situation_obs: true,
    },
    commandDecision: {
      enable_command_decision: true,
      enable_auto_command_execution: true,
      enable_task_formation_policy: true,
    },
    tactics: {
      enable_tactics_module: true,
      tactics_config: 'default_tactics',
      tactics_mode: 'recommend',
      tactics_recommend_top_k: 1,
      tactics_update_interval: 1.0,
      tactics_skip_when_assigned: true,
      enable_battlefield_assessment: true,
      enable_tactic_discovery: true,
      tactic_success_threshold: 0.0,
      tactics_update_elo: false,
    },
    pathPlanning: {
      enable_path_planning: false,
      path_planning_mode: 'threat_avoidance',
      path_apply_guidance: true,
      path_replan_interval: 5.0,
      path_grid_resolution: 2000.0,
      path_threat_margin: 1000.0,
      path_max_iterations: 5000,
      path_distance_weight: 1.0,
      path_threat_weight: 5.0,
      path_altitude_weight: 0.5,
      path_heading_weight: 0.3,
      use_path_obs: false,
      use_path_action: false,
    },
    communication: {
      use_comm_obs: true,
      use_formation_obs: true,
      use_tactical_obs: true,
    },
    missionPlanning: {
      use_mission_obs: true,
      use_task_execution_reward: true,
      enable_effectiveness_eval: true,
      effectiveness_report_interval: 50,
      task_allocator_max_assignments: 4,
      task_allocator_min_score: 0.2,
      task_allocator_allow_shared: false,
      mission_complete_hold_steps: 20,
      attack_complete_distance: 1500.0,
      defend_safe_distance: 15000.0,
      escort_complete_distance: 1200.0,
    },
  },
  rewards: {
    ...DEFAULT_REWARD_CONFIG,
    use_formation_rewards: true,
    formation_keeping_reward: true,
    leadership_reward: true,
    coordinated_attack_reward: true,
    communication_reward: true,
    datalink_dependency_reward: true,
    tactical_reward: true,
  },
}

// ============================================================
//                     工具函数
// ============================================================

/**
 * 推断任务类型
 */
export function inferTaskType(config: ScenarioWizardConfig): string {
  const parts: string[] = []
  
  // 单机任务
  if (config.sceneType === 'single') {
    return 'heading'
  }
  
  // 分层前缀
  if (config.controlStructure === 'hierarchical') {
    parts.push('hierarchical')
  }
  
  // 场景规模
  if (config.sceneType === '1v1') {
    parts.push('singlecombat')
  } else {
    parts.push('multiplecombat')
  }
  
  // 武器后缀
  if (config.weaponType === 'armed') {
    parts.push('shoot')
  }
  
  return parts.join('_')
}

/**
 * 生成任务类型标签
 */
export function generateTaskLabel(config: ScenarioWizardConfig): string {
  const parts: string[] = []
  
  // 场景规模
  if (config.sceneType === 'single') {
    parts.push('单机')
  } else if (config.sceneType === '1v1') {
    parts.push('1v1')
  } else {
    parts.push(`${config.redCount}v${config.blueCount}`)
  }
  
  // 控制结构
  if (config.controlStructure === 'hierarchical') {
    parts.push('分层')
  }
  
  // 对战模式
  if (config.battleMode === 'selfplay') {
    parts.push('自对弈')
  } else if (config.battleMode === 'baseline') {
    parts.push('对战基线')
  } else if (config.battleMode === 'shared') {
    parts.push('共享策略')
  }
  
  // 武器
  if (config.weaponType === 'armed') {
    parts.push('射击')
  } else {
    parts.push('机动')
  }
  
  parts.push('任务')
  
  return parts.join('')
}

/**
 * 应用约束规则
 */
export function applyConstraints(config: ScenarioWizardConfig): ScenarioWizardConfig {
  const result = { ...config, warnings: [] as string[] }
  
  // 规则1: 单机场景禁用对战模式
  if (result.sceneType === 'single') {
    result.controlStructure = 'direct'
    result.weaponType = 'none'
    result.battleMode = 'none'
    result.redCount = 1
    result.blueCount = 0
    result.rewards.posture_reward = false
    result.rewards.heading_reward = true
    result.rewards.event_driven_reward = false
    result.rewards.use_formation_rewards = false
    result.enableAdvancedFeatures = false
  }
  
  // 规则2: 无武器禁用相关配置
  if (result.weaponType === 'none') {
    result.rewards.missile_posture_reward = false
    result.rewards.shoot_penalty_reward = false
    // 清空武器配置
    result.aircrafts = result.aircrafts.map(a => ({
      ...a,
      weapons: undefined,
    }))
  } else {
    // 有武器启用相关奖励
    result.rewards.missile_posture_reward = true
    result.rewards.shoot_penalty_reward = true
  }
  
  // 规则3: 多机场景可启用编队奖励
  if (result.sceneType === 'NvM' && (result.redCount > 1 || result.blueCount > 1)) {
    // 编队奖励可选，不强制启用
    // 但如果启用了编队奖励组，自动启用各子项
    if (result.rewards.use_formation_rewards) {
      result.rewards.formation_keeping_reward = true
      result.rewards.leadership_reward = true
      result.rewards.coordinated_attack_reward = true
      result.rewards.communication_reward = true
      result.rewards.datalink_dependency_reward = true
    }
  } else {
    result.rewards.use_formation_rewards = false
    result.rewards.formation_keeping_reward = false
    result.rewards.leadership_reward = false
    result.rewards.coordinated_attack_reward = false
    result.rewards.communication_reward = false
    result.rewards.datalink_dependency_reward = false
  }
  
  // 规则4: 1v1 场景数量固定
  if (result.sceneType === '1v1') {
    result.redCount = 1
    result.blueCount = 1
  }
  
  // 规则4.1: 1v1 不支持共享网络
  if (result.sceneType === '1v1' && result.battleMode === 'shared') {
    result.battleMode = 'selfplay'
  }
  
  // 规则5: 对战基线需要选择基线类型
  if (result.battleMode === 'baseline' && !result.baselineType) {
    result.baselineType = 'pursue'
  }
  
  // 规则6: 自对弈需要配置
  if (result.battleMode === 'selfplay' && !result.selfplayConfig) {
    result.selfplayConfig = { ...DEFAULT_SELFPLAY_CONFIG }
  }
  
  // 规则7: 高级功能联动
  if (result.enableAdvancedFeatures) {
    // 传感器系统联动
    if (result.advancedFeatures.sensor.enable_sensor_system) {
      result.advancedFeatures.sensor.use_sensor_obs = true
    }
    
    // 态势感知联动
    if (result.advancedFeatures.situationAwareness.enable_situation_awareness) {
      result.advancedFeatures.situationAwareness.use_situation_obs = true
    }
    
    // 编队指挥联动
    if (result.advancedFeatures.commandDecision.enable_command_decision) {
      result.advancedFeatures.commandDecision.enable_auto_command_execution = true
    }
    
    // 通信观测联动
    if (result.sceneType === 'NvM') {
      result.advancedFeatures.communication.use_formation_obs = true
      result.advancedFeatures.communication.use_comm_obs = true
    }
  }
  
  // 更新推断的任务类型
  result.inferredTaskType = inferTaskType(result)
  
  return result
}

/**
 * 根据初始态势生成飞机位置（支持高级配置）
 */
export function generateAircraftPositions(
  config: ScenarioWizardConfig
): AircraftConfigWizard[] {
  const aircrafts: AircraftConfigWizard[] = []
  const center = config.simulation.battle_field_center
  
  // 根据态势计算位置
  const generatePositions = (
    coalition: 'Red' | 'Blue',
    count: number,
    baseOffset: number,
    headingBase: number
  ) => {
    // 生成编队ID
    const formationId = coalition === 'Red' ? 'red_alpha' : 'blue_alpha'
    
    for (let i = 0; i < count; i++) {
      const id = generateAircraftId(coalition, i)
      
      // 计算位置偏移
      let lat = center[1]
      let lon = center[0]
      let heading = headingBase
      
      switch (config.initialPosture) {
        case 'opposite':
          // 相对迎头
          lat = center[1] + baseOffset * 0.1 // ~10km
          heading = headingBase
          // 多机时横向展开
          if (count > 1) {
            lon = center[0] + (i - (count - 1) / 2) * 0.02
          }
          break
        case 'pursue':
          // 追尾态势
          lat = center[1] + baseOffset * 0.15
          heading = coalition === 'Red' ? 0 : 0 // 都朝北
          break
        case 'parallel':
          // 平行编队
          lat = center[1]
          lon = center[0] + baseOffset * 0.05
          heading = 90 // 朝东
          if (count > 1) {
            lat = center[1] + (i - (count - 1) / 2) * 0.02
          }
          break
        default:
          // 随机/自定义
          lat = center[1] + baseOffset * 0.1
          lon = center[0] + (Math.random() - 0.5) * 0.1
          heading = Math.random() * 360
      }
      
      // 确定飞机类型和编队角色
      const isLeader = i === 0
      const aircraftType: AircraftType = 'fixed_wing'
      const formationRole: FormationRole = count === 1 ? 'free' : (isLeader ? 'leader' : 'wingman')
      const autonomyLevel = isLeader ? 2 : 4  // 长机低自主，僚机高自主
      
      // 确定数据链类型
      let datalinkType: DatalinkType = 'standard'
      if (config.enableAdvancedFeatures) {
        datalinkType = 'advanced'
      }
      
      const aircraft: AircraftConfigWizard = {
        id,
        coalition,
        model: 'f16',
        init_state: {
          longitude: lon,
          latitude: lat,
          altitude_ft: 20000,
          heading_deg: heading,
          speed_fps: 800,
        },
        // 高级配置
        aircraft_type: aircraftType,
        formation_role: formationRole,
        formation_id: count > 1 ? formationId : undefined,
        datalink_type: datalinkType,
        autonomy_level: autonomyLevel,
      }
      
      // 添加武器配置
      if (config.weaponType === 'armed') {
        // 长机导弹多，僚机导弹少
        aircraft.weapons = { 
          ...DEFAULT_WEAPON_CONFIG,
          missile_count: isLeader ? 4 : 2,
        }
      }
      
      // 添加传感器配置
      aircraft.sensors = { ...DEFAULT_SENSOR_CONFIG }
      
      aircrafts.push(aircraft)
    }
  }
  
  // 生成红方
  generatePositions('Red', config.redCount, 1, 0)
  
  // 生成蓝方
  if (config.blueCount > 0) {
    generatePositions('Blue', config.blueCount, -1, 180)
  }
  
  return aircrafts
}

export function isRadarGuidedMissileModel(model?: string | null): boolean {
  if (!model) return false
  return RADAR_GUIDED_MISSILE_MODELS.has(model.trim().toUpperCase())
}

export function hasRadarGuidedMissiles(config: ScenarioWizardConfig): boolean {
  if (config.weaponType !== 'armed') return false

  return config.aircrafts.some(aircraft => {
    const weapon = aircraft.weapons
    if (!weapon || weapon.missile_count <= 0) return false
    return isRadarGuidedMissileModel(weapon.missile_model)
  })
}

export function getTotalMissileCount(config: ScenarioWizardConfig): number {
  if (config.weaponType !== 'armed') return 0

  return config.aircrafts.reduce((sum, aircraft) => {
    const weapon = aircraft.weapons
    if (!weapon) return sum
    return sum + Math.max(0, weapon.missile_count || 0)
  }, 0)
}

/**
 * 验证配置有效性
 */
export function validateConfig(config: ScenarioWizardConfig): string[] {
  const errors: string[] = []
  
  if (config.sceneType === 'single') {
    if (config.redCount !== 1 || config.blueCount !== 0) {
      errors.push('单机场景必须为红方1架、蓝方0架')
    }
    if (config.weaponType !== 'none') {
      errors.push('单机场景不支持武器配置')
    }
    if (config.controlStructure !== 'direct') {
      errors.push('单机场景仅支持直接控制')
    }
    if (config.battleMode !== 'none') {
      errors.push('单机场景不支持对战模式')
    }
  }

  if (config.sceneType === '1v1') {
    if (config.redCount !== 1 || config.blueCount !== 1) {
      errors.push('1v1 场景必须为红蓝双方各1架')
    }
    if (config.battleMode === 'shared') {
      errors.push('1v1 场景不支持共享网络')
    }
  }

  if (config.sceneType !== 'single' && config.redCount < 1) {
    errors.push('红方飞机数量至少为1')
  }
  
  if (config.sceneType !== 'single' && config.blueCount < 1) {
    errors.push('蓝方飞机数量至少为1')
  }
  
  if (config.sceneType === 'NvM' && config.redCount + config.blueCount > 10) {
    errors.push('飞机总数不能超过10架')
  }
  
  if (config.simulation.max_steps < 100) {
    errors.push('最大步数不能少于100')
  }

  if (config.weaponType === 'armed' && getTotalMissileCount(config) <= 0) {
    errors.push('当前为有武器场景，但导弹总数为 0，请至少为一架飞机配置导弹')
  }

  const sensorEnabled = config.advancedFeatures.sensor.enable_sensor_system
  if (hasRadarGuidedMissiles(config) && !sensorEnabled) {
    errors.push('当前场景包含雷达制导导弹（ARH/SARH），请在高级功能中开启传感器系统（雷达）')
  }
  
  return errors
}
