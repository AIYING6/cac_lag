/**
 * 训练任务配置类型定义。
 */

// ============================================================
// 基础类型
export type AlgorithmType = 'ppo' | 'mappo' | 'sac' | 'td3' | 'masac' | 'matd3'
export type SelfplayAlgorithm = 'sp' | 'fsp' | 'pfsp'
export type LRScheduleType = 'none' | 'linear' | 'cosine' | 'step' | 'exponential'
export type DecaySchedule = 'linear' | 'cosine' | 'constant'
export type ActivationId = 0 | 1 | 2 | 3   // 0=Tanh 1=ReLU 2=LeakyReLU 3=ELU
export type AttentionOutputMode = 'cls' | 'mean' | 'concat' | 'attn_pool'
export type CriticOutputMode = 'flatten' | 'mean' | 'attn_pool' | 'first'

// ============================================================
// 训练参数分组
// ============================================================

/** 基础训练参数。*/
export interface BaseTrainingConfig {
  scenario_name: string
  algorithm_name: AlgorithmType
  experiment_name: string
  seed?: number
  num_env_steps: number
  cuda?: boolean
  n_training_threads?: number
  n_rollout_threads?: number
}

/** 回放缓冲区参数。*/
export interface ReplayBufferConfig {
  gamma?: number
  buffer_size?: number
  use_proper_time_limits?: boolean
  use_gae?: boolean
  gae_lambda?: number
}

/** 优化器与学习率策略参数。*/
export interface OptimizerConfig {
  lr?: number
  critic_lr?: number | null
  lr_schedule?: LRScheduleType
  final_lr?: number
  warmup_steps?: number
  lr_step_size?: number
  lr_gamma?: number
}

/** 网络结构与注意力参数。*/
export interface NetworkConfig {
  hidden_size?: string
  act_hidden_size?: string
  activation_id?: ActivationId
  use_feature_normalization?: boolean
  use_attention?: boolean
  gain?: number
  use_prior?: boolean
  prior_ego_dim?: number
  prior_other_dim?: number

  attention_d_model?: number
  attention_heads?: number
  attention_layers?: number
  attention_ffn_dim?: number
  attention_dropout?: number
  attention_ego_dim?: number
  attention_other_dim?: number
  attention_n_types?: number
  attention_pad_sentinel?: number
  attention_has_missile?: 'auto' | 'true' | 'false'
  attention_use_pos_encoding?: boolean
  attention_pos_encoding_type?: 'learnable' | 'sinusoidal'
  attention_use_relative_pos?: boolean
  attention_output_mode?: AttentionOutputMode
  attention_use_side_aware?: boolean
  attention_side_flag_index?: number
  attention_ally_flag_value?: number
  attention_enemy_flag_value?: number
  attention_critic_output_mode?: CriticOutputMode
}

/** RNN 序列建模参数。*/
export interface RecurrentConfig {
  use_recurrent_policy?: boolean
  recurrent_hidden_size?: number
  recurrent_hidden_layers?: number
  data_chunk_length?: number
  burn_in_length?: number
}

/** PPO 特有参数。*/
export interface PPOConfig {
  ppo_epoch?: number
  clip_param?: number
  use_clipped_value_loss?: boolean
  num_mini_batch?: number
  value_loss_coef?: number
  entropy_coef?: number
  use_max_grad_norm?: boolean
  max_grad_norm?: number
  use_value_normalization?: boolean
  entropy_coef_decay?: boolean
  final_entropy_coef?: number
  entropy_decay_schedule?: DecaySchedule
  clip_decay?: boolean
  final_clip_param?: number
  clip_decay_schedule?: DecaySchedule
}

/** SAC 特有参数。*/
export interface SACConfig {
  auto_entropy_tuning?: boolean
  alpha_lr?: number
  init_alpha?: number
}

/** TD3 特有参数。*/
export interface TD3Config {
  policy_delay?: number
  target_noise?: number
  noise_clip?: number
  exploration_noise?: number
}

/** 离策略训练增强参数（PER/N-step/RNN）。*/
export interface OffPolicyConfig {
  offpolicy_buffer_size?: number
  batch_size?: number
  gradient_steps?: number
  tau?: number
  learning_starts?: number
  train_freq?: number
  target_update_interval?: number
  // PER
  use_per?: boolean
  per_alpha?: number
  per_beta?: number
  per_beta_increment?: number
  // N-step
  use_n_step?: boolean
  n_steps?: number
}

/** 自对弈配置。*/
export interface SelfplayConfig {
  use_selfplay?: boolean
  selfplay_algorithm?: SelfplayAlgorithm
  n_choose_opponents?: number
  init_elo?: number
  init_elo_ego?: number | null
  init_elo_enm?: number | null
  max_pool_size?: number
  opponent_diversity?: number
  elo_k_factor?: number
  dynamic_k_factor?: boolean
  k_factor_decay?: number
  win_threshold?: number
  pfsp_lam?: number
  pfsp_s?: number
  selfplay_dual_policy?: boolean
  selfplay_train_side?: 'ego' | 'enm'
  alternate_training?: boolean
  alternate_interval?: number
  use_diverse_pruning?: boolean
  prune_diversity_ratio?: number
}

/** 战术模块与切换策略配置。*/
export interface TacticsConfig {
  enable_tactics_module?: boolean
  tactics_config?: string | null
  tactics_mode?: 'recommend' | 'fixed' | 'phase'
  tactics_fixed?: string | null
  tactics_recommend_top_k?: number
  tactic_switch_cooldown?: number
  force_switch_on_threat?: boolean
  enable_battlefield_assessment?: boolean
  enable_tactic_discovery?: boolean
  tactics_update_interval?: number
  use_custom_tactics?: boolean
  custom_tactics_db?: string | null
}

/** 可解释性分析配置。*/
export interface ExplainabilityConfig {
  enable_shapley_analysis?: boolean
  shapley_num_samples?: number
  shapley_obs_dim?: number
  shapley_batch_size?: number
  shapley_use_running_baseline?: boolean
  shapley_max_history?: number
  shapley_value_source?: 'critic' | 'actor'
}

/** 评估与保存日志配置。*/
export interface EvalSaveConfig {
  use_eval?: boolean
  n_eval_rollout_threads?: number
  eval_interval?: number
  eval_episodes?: number
  save_interval?: number
  log_interval?: number
  web_callback_interval?: number
  use_swanlab?: boolean
  swanlab_mode?: 'cloud' | 'local' | 'disabled'
}

/** 高级环境功能覆盖配置。*/
export interface AdvancedFeaturesConfig {
  // 运行时覆盖控制
  enable_advanced_features_override?: boolean
  env_config_overrides?: Record<string, any>
  enable_sensor_system?: boolean
  use_sensor_obs?: boolean
  sensor_fusion_enabled?: boolean
  radar_detection_range?: number

  enable_situation_awareness?: boolean
  use_situation_obs?: boolean

  enable_command_decision?: boolean
  enable_auto_command_execution?: boolean
  enable_task_formation_policy?: boolean

  use_tactical_obs?: boolean
  use_formation_obs?: boolean
  use_comm_obs?: boolean

  use_formation_rewards?: boolean
  FormationKeepingReward_scale?: number
  LeadershipReward_scale?: number
  CoordinatedAttackReward_scale?: number
  CommunicationReward_scale?: number
}

/** 完整训练配置（聚合所有参数分组）。*/


export interface TrainingConfig extends
  BaseTrainingConfig,
  ReplayBufferConfig,
  OptimizerConfig,
  NetworkConfig,
  RecurrentConfig,
  PPOConfig,
  SACConfig,
  TD3Config,
  OffPolicyConfig,
  SelfplayConfig,
  TacticsConfig,
  ExplainabilityConfig,
  EvalSaveConfig,
  AdvancedFeaturesConfig {}

// ============================================================
// 创建任务请求
// ============================================================

/** 创建训练任务请求体。*/
export interface CreateTaskRequest {
  name: string
  description?: string
  algorithm: AlgorithmType
  scenario_id?: number
  total_episodes?: number
  config?: TrainingConfig
}

// ============================================================
// 预设选项
// ============================================================

export const ALGORITHM_OPTIONS: Array<{
  value: AlgorithmType
  label: string
  description: string
  forMultiAgent: boolean
}> = [
  { value: 'ppo', label: 'PPO', description: 'Single-agent / independent multi-agent on-policy', forMultiAgent: false },
  { value: 'sac', label: 'SAC', description: 'Actor-critic off-policy', forMultiAgent: false },
  { value: 'td3', label: 'TD3', description: 'Twin delayed deterministic policy gradient', forMultiAgent: false },
  { value: 'mappo', label: 'MAPPO', description: 'Multi-agent cooperative on-policy (CTDE)', forMultiAgent: true },
  { value: 'masac', label: 'MASAC', description: 'Multi-agent SAC off-policy (CTDE)', forMultiAgent: true },
  { value: 'matd3', label: 'MATD3', description: 'Multi-agent TD3 off-policy (CTDE)', forMultiAgent: true },
]

export const BATTLE_MODE_OPTIONS: Array<{
  value: 'selfplay' | 'baseline' | 'shared'
  label: string
  description: string
  requiresBaseline: boolean
}> = [
  { value: 'selfplay', label: 'Selfplay', description: 'Both sides train against each other', requiresBaseline: false },
  { value: 'baseline', label: 'Vs Baseline', description: 'Ego uses trainable policy, enemy uses rule baseline', requiresBaseline: true },
  { value: 'shared', label: 'Shared Policy', description: 'All agents share one policy network', requiresBaseline: false },
]

export const SELFPLAY_ALGORITHM_OPTIONS: Array<{
  value: SelfplayAlgorithm
  label: string
  description: string
}> = [
  { value: 'sp', label: 'SP', description: 'Standard selfplay against latest policy' },
  { value: 'fsp', label: 'FSP', description: 'Fictitious selfplay against historical pool' },
  { value: 'pfsp', label: 'PFSP', description: 'Prioritized fictitious selfplay' },
]

export const ACTIVATION_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Tanh' },
  { value: 1, label: 'ReLU' },
  { value: 2, label: 'LeakyReLU' },
  { value: 3, label: 'ELU' },
]

export const LR_SCHEDULE_OPTIONS: Array<{ value: LRScheduleType; label: string }> = [
  { value: 'none', label: 'Constant LR' },
  { value: 'linear', label: 'Linear Decay' },
  { value: 'cosine', label: 'Cosine Decay' },
  { value: 'step', label: 'Step Decay' },
  { value: 'exponential', label: 'Exponential Decay' },
]

export const DEFAULT_TRAINING_CONFIG: TrainingConfig = {
  scenario_name: '',
  algorithm_name: 'mappo',
  experiment_name: 'experiment',
  seed: 1,
  num_env_steps: 10_000_000,
  cuda: true,
  n_training_threads: 1,
  n_rollout_threads: 4,

  gamma: 0.99,
  buffer_size: 200,
  use_proper_time_limits: false,
  use_gae: true,
  gae_lambda: 0.95,

  lr: 5e-4,
  lr_schedule: 'none',
  final_lr: 1e-6,

  hidden_size: '128 128',
  act_hidden_size: '128 128',
  activation_id: 1,
  use_feature_normalization: false,
  use_attention: false,
  gain: 0.01,
  use_prior: false,
  prior_ego_dim: 9,
  prior_other_dim: 6,
  attention_d_model: 128,
  attention_heads: 4,
  attention_layers: 2,
  attention_ffn_dim: 256,
  attention_dropout: 0.1,
  attention_ego_dim: 9,
  attention_other_dim: 6,
  attention_n_types: 5,
  attention_pad_sentinel: 0.0,
  attention_has_missile: 'auto',
  attention_use_pos_encoding: true,
  attention_pos_encoding_type: 'learnable',
  attention_output_mode: 'cls',
  attention_use_side_aware: true,
  attention_side_flag_index: -1,
  attention_ally_flag_value: 1.0,
  attention_enemy_flag_value: -1.0,
  attention_critic_output_mode: 'mean',

  use_recurrent_policy: true,
  recurrent_hidden_size: 128,
  recurrent_hidden_layers: 1,
  data_chunk_length: 10,
  burn_in_length: 0,

  // PPO (_get_ppo_config)
  ppo_epoch: 10,
  clip_param: 0.2,
  use_clipped_value_loss: false,
  num_mini_batch: 1,
  value_loss_coef: 1,
  entropy_coef: 0.01,
  use_max_grad_norm: true,
  max_grad_norm: 2,
  use_value_normalization: true,
  entropy_coef_decay: false,
  clip_decay: false,

  use_selfplay: true,
  selfplay_algorithm: 'pfsp',
  n_choose_opponents: 1,
  init_elo: 1000,
  max_pool_size: 0,
  elo_k_factor: 32,
  dynamic_k_factor: false,
  win_threshold: 100,
  selfplay_dual_policy: false,


  enable_tactics_module: false,
  tactics_mode: 'recommend',
  tactics_recommend_top_k: 1,
  tactic_switch_cooldown: 3.0,
  force_switch_on_threat: true,
  enable_battlefield_assessment: true,
  enable_tactic_discovery: false,
  tactics_update_interval: 1.0,
  use_custom_tactics: false,
  custom_tactics_db: null,

  enable_shapley_analysis: false,
  shapley_num_samples: 100,
  shapley_obs_dim: 21,
  shapley_batch_size: 32,
  shapley_use_running_baseline: true,
  shapley_max_history: 100,
  shapley_value_source: 'critic',

  // 评估与保存日志设置
  use_eval: false,
  n_eval_rollout_threads: 1,
  eval_interval: 25,
  eval_episodes: 32,
  save_interval: 1,
  log_interval: 1,
  web_callback_interval: 10,
  use_swanlab: false,
  swanlab_mode: 'cloud',

  enable_advanced_features_override: false,
  enable_sensor_system: false,
  use_sensor_obs: true,
  sensor_fusion_enabled: false,
  radar_detection_range: 80000,
  enable_situation_awareness: false,
  use_situation_obs: true,
  enable_command_decision: false,
  enable_auto_command_execution: true,
  enable_task_formation_policy: true,
  use_tactical_obs: false,
  use_formation_obs: false,
  use_comm_obs: false,
  use_formation_rewards: false,
  FormationKeepingReward_scale: 0.1,
  LeadershipReward_scale: 0.15,
  CoordinatedAttackReward_scale: 0.2,
  CommunicationReward_scale: 0.1,
}

// ============================================================
// 工具函数
// ============================================================

export const inferTaskTypeFromScenario = (scenarioPath: string): string => {
  const parts = scenarioPath.split('/')
  if (parts[0] === '1') return 'heading'
  const scenarioType = parts[0]
  const weaponType = parts[1]
  const trainingMode = parts[2]
  const isMulti = scenarioType !== '1v1'
  const isHierarchical = trainingMode?.includes('Hierarchy')
  let taskType = isMulti ? 'multiplecombat' : 'singlecombat'
  if (isHierarchical) taskType = 'hierarchical_' + taskType
  if (weaponType === 'ShootMissile') taskType += '_shoot'
  else if (weaponType === 'DodgeMissile') taskType += '_dodge_missile'
  return taskType
}

export const scenarioNeedsMultiAgent = (scenarioPath: string): boolean => {
  const normalized = (scenarioPath || '').replace(/\\/g, '/')
  const topDir = normalized.split('/')[0].toLowerCase()
  return topDir !== '1' && topDir !== '1v1'
}

export const inferEnvNameFromScenarioPath = (
  scenarioPath: string
): 'SingleControl' | 'SingleCombat' | 'MultipleCombat' | null => {
  const normalized = (scenarioPath || '').replace(/\\/g, '/').replace(/\.yaml$/i, '')
  if (!normalized) return null
  const topDir = normalized.split('/')[0].toLowerCase()
  if (topDir === '1') return 'SingleControl'
  if (topDir === '1v1') return 'SingleCombat'
  return 'MultipleCombat'
}

export const isOffPolicyAlgorithm = (algo: AlgorithmType): boolean => {
  return ['sac', 'td3', 'masac', 'matd3'].includes(algo)
}

export const isOnPolicyAlgorithm = (algo: AlgorithmType): boolean => {
  return ['ppo', 'mappo'].includes(algo)
}

export const isMultiAgentAlgorithm = (algo: AlgorithmType): boolean => {
  return ['mappo', 'masac', 'matd3'].includes(algo)
}

export const recommendAlgorithm = (scenarioPath: string): AlgorithmType => {
  return scenarioNeedsMultiAgent(scenarioPath) ? 'mappo' : 'ppo'
}

export const scenarioHasWeapon = (scenarioPath: string): boolean => {
  const lower = scenarioPath.toLowerCase()
  return lower.includes('shoot') || lower.includes('missile')
}

// 场景侧高级功能（由场景 YAML 控制）
export const SCENARIO_ADVANCED_OWNER_KEYS = [
  'enable_sensor_system',
  'enable_situation_awareness',
  'enable_command_decision',
  'enable_tactics_module',
  'use_formation_rewards',
  'enable_shapley_analysis',
] as const

// 任务级高级配置（由创建任务负责）
export const TASK_ADVANCED_OVERRIDE_KEYS = [
  'use_sensor_obs',
  'sensor_fusion_enabled',
  'radar_detection_range',
  'use_situation_obs',
  'enable_auto_command_execution',
  'enable_task_formation_policy',
  'tactics_mode',
  'tactics_update_interval',
  'tactics_recommend_top_k',
  'tactics_fixed',
  'tactics_config',
  'tactic_switch_cooldown',
  'enable_tactic_discovery',
  'use_custom_tactics',
  'force_switch_on_threat',
  'enable_battlefield_assessment',
  'custom_tactics_db',
  'use_tactical_obs',
  'use_formation_obs',
  'use_comm_obs',
  'FormationKeepingReward_scale',
  'LeadershipReward_scale',
  'CoordinatedAttackReward_scale',
  'CommunicationReward_scale',
  'shapley_num_samples',
  'shapley_obs_dim',
  'shapley_batch_size',
  'shapley_use_running_baseline',
  'shapley_max_history',
  'shapley_value_source',
  'enable_mission_guidance',
  'use_mission_obs',
  'enable_path_planning',
  'use_path_obs',
] as const

// 保持旧命名兼容：高级覆盖键现在只包含任务级键
export const ADVANCED_OVERRIDE_KEYS = TASK_ADVANCED_OVERRIDE_KEYS

export const normalizeAdvancedFeatureConfig = (config: TrainingConfig): TrainingConfig => {
  return { ...config }
}

export interface TaskAdvancedSectionVisibility {
  sensor: boolean
  situation: boolean
  command: boolean
  tactics: boolean
  observation: boolean
  formationReward: boolean
  shapley: boolean
}

type TaskAdvancedSection = keyof TaskAdvancedSectionVisibility

const TASK_ADVANCED_SECTION_KEYS: Record<TaskAdvancedSection, readonly string[]> = {
  sensor: ['use_sensor_obs', 'sensor_fusion_enabled', 'radar_detection_range'],
  situation: ['use_situation_obs'],
  command: ['enable_auto_command_execution', 'enable_task_formation_policy'],
  tactics: [
    'tactics_mode',
    'tactics_update_interval',
    'tactics_recommend_top_k',
    'tactics_fixed',
    'tactics_config',
    'tactic_switch_cooldown',
    'enable_tactic_discovery',
    'use_custom_tactics',
    'force_switch_on_threat',
    'enable_battlefield_assessment',
  ],
  observation: ['use_tactical_obs', 'use_formation_obs', 'use_comm_obs'],
  formationReward: [
    'FormationKeepingReward_scale',
    'LeadershipReward_scale',
    'CoordinatedAttackReward_scale',
    'CommunicationReward_scale',
  ],
  shapley: [
    'shapley_num_samples',
    'shapley_obs_dim',
    'shapley_batch_size',
    'shapley_use_running_baseline',
    'shapley_max_history',
    'shapley_value_source',
  ],
}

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

const toPositiveInt = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0
}

const hasRadarGuidedMissiles = (scenarioConfig: Record<string, any> | null): boolean => {
  if (!scenarioConfig || typeof scenarioConfig !== 'object') return false

  const aircraftConfigs = scenarioConfig.aircraft_configs
  if (!aircraftConfigs || typeof aircraftConfigs !== 'object') return false

  const defaultModel = String(scenarioConfig.default_missile_model || '').trim().toUpperCase()

  return Object.values(aircraftConfigs).some((cfg: any) => {
    if (!cfg || typeof cfg !== 'object') return false

    const loadout = Array.isArray(cfg.missile_loadout) ? cfg.missile_loadout : []
    const hasGuidedInLoadout = loadout.some((model: unknown) =>
      RADAR_GUIDED_MISSILE_MODELS.has(String(model || '').trim().toUpperCase()),
    )
    if (hasGuidedInLoadout) return true

    const missileCount = toPositiveInt(cfg.missile)
    if (missileCount <= 0) return false

    const model = String(cfg.missile_type || defaultModel || '').trim().toUpperCase()
    return RADAR_GUIDED_MISSILE_MODELS.has(model)
  })
}

export const getTaskAdvancedSectionVisibility = (
  scenarioConfig: Record<string, any> | null,
  scenarioPath: string,
): TaskAdvancedSectionVisibility => {
  const normalizedPath = (scenarioPath || '').replace(/\\/g, '/').toLowerCase()
  const isMultiAgent = !normalizedPath.startsWith('1/') && !normalizedPath.startsWith('1v1/')

  const sensor = Boolean(scenarioConfig?.enable_sensor_system) || hasRadarGuidedMissiles(scenarioConfig)
  const situation = Boolean(scenarioConfig?.enable_situation_awareness)
  const command = isMultiAgent && Boolean(scenarioConfig?.enable_command_decision)
  const tactics = Boolean(scenarioConfig?.enable_tactics_module)
  const observation = Boolean(
    scenarioConfig?.use_tactical_obs ||
    scenarioConfig?.use_formation_obs ||
    scenarioConfig?.use_comm_obs ||
    situation ||
    command,
  )
  const formationReward = isMultiAgent && Boolean(scenarioConfig?.use_formation_rewards)
  const shapley = Boolean(scenarioConfig?.enable_shapley_analysis || scenarioConfig?.enable_decision_explainer)

  return { sensor, situation, command, tactics, observation, formationReward, shapley }
}

export const getTaskAdvancedOverrideKeysForVisibility = (
  visibility: TaskAdvancedSectionVisibility,
): string[] => {
  const keys = new Set<string>()
  ;(Object.keys(visibility) as TaskAdvancedSection[]).forEach(section => {
    if (!visibility[section]) return
    TASK_ADVANCED_SECTION_KEYS[section].forEach(key => keys.add(key))
  })
  return Array.from(keys)
}

export const isScenarioConfiguredAdvancedKey = (
  scenarioConfig: Record<string, any> | null,
  key: string,
): boolean => {
  if (!scenarioConfig || typeof scenarioConfig !== 'object') return false
  if (!(key in scenarioConfig)) return false
  const value = (scenarioConfig as Record<string, any>)[key]
  return value !== undefined && value !== null
}

export const filterTaskAdvancedOverrideKeysByScenario = (
  keys: readonly string[],
  scenarioConfig: Record<string, any> | null,
): string[] => {
  return keys.filter((key) => !isScenarioConfiguredAdvancedKey(scenarioConfig, key))
}

export const pickTaskAdvancedValuesFromScenario = (
  scenarioConfig: Record<string, any> | null,
): Partial<TrainingConfig> => {
  if (!scenarioConfig || typeof scenarioConfig !== 'object') return {}

  const picked: Partial<TrainingConfig> = {}
  const pickupKeys = [...SCENARIO_ADVANCED_OWNER_KEYS, ...TASK_ADVANCED_OVERRIDE_KEYS]
  pickupKeys.forEach((key) => {
    if (!(key in scenarioConfig)) return
    const value = (scenarioConfig as Record<string, any>)[key]
    if (value === undefined || value === null) return
    ;(picked as Record<string, any>)[key] = value
  })
  return picked
}

export const buildAdvancedFeatureOverrides = (
  config: TrainingConfig,
  allowedKeys?: readonly string[],
): Record<string, any> => {
  const sourceKeys = allowedKeys && allowedKeys.length > 0 ? allowedKeys : ADVANCED_OVERRIDE_KEYS
  const overrides: Record<string, any> = {}
  for (const key of sourceKeys) {
    const value = (config as Record<string, any>)[key]
    if (value !== undefined && value !== null) {
      overrides[key] = value
    }
  }
  return overrides
}

/** 配置校验结果：返回 `{ errors: string[]; warnings: string[] }`。 */
export const validateTrainingConfig = (config: TrainingConfig): { errors: string[]; warnings: string[] } => {
  const errors: string[] = []
  const warnings: string[] = []

  const algo = config.algorithm_name
  const recurrentEnabled = config.use_recurrent_policy !== false
  const isOffPolicy = isOffPolicyAlgorithm(algo)
  const isSingleAgentOffPolicy = algo === 'sac' || algo === 'td3'
  const isMultiAgentOffPolicy = algo === 'masac' || algo === 'matd3'

  if (!config.scenario_name) errors.push('请先选择训练场景')
  if (!config.experiment_name?.trim()) errors.push('experiment_name 不能为空')
  if ((config.num_env_steps ?? 0) <= 0) errors.push('num_env_steps 必须 > 0')
  if ((config.n_rollout_threads ?? 0) <= 0) errors.push('n_rollout_threads 必须 > 0')
  if ((config.web_callback_interval ?? 0) <= 0) errors.push('web_callback_interval 必须 > 0')

  if (config.scenario_name && algo) {
    const envName = inferEnvNameFromScenarioPath(config.scenario_name)
    if (envName === 'MultipleCombat' && ['ppo', 'sac', 'td3'].includes(algo)) {
      errors.push('MultipleCombat 仅支持 mappo/masac/matd3')
    }
    if ((envName === 'SingleControl' || envName === 'SingleCombat') && ['mappo', 'masac', 'matd3'].includes(algo)) {
      errors.push('SingleControl/SingleCombat 仅支持 ppo/sac/td3')
    }
  }

  if (scenarioHasWeapon(config.scenario_name) && !config.use_prior && isOnPolicyAlgorithm(algo)) {
    warnings.push('导弹对抗场景建议启用 use_prior')
  }

  if (config.enable_advanced_features_override) {
    if (config.use_sensor_obs && !config.enable_sensor_system) {
      warnings.push('use_sensor_obs=true 但 enable_sensor_system=false')
    }
    if ((config.use_tactical_obs || config.use_situation_obs) && !config.enable_situation_awareness) {
      warnings.push('战术/态势观察启用时建议同时启用 enable_situation_awareness')
    }
    if (config.use_formation_rewards && (!config.use_formation_obs || !config.use_comm_obs)) {
      warnings.push('use_formation_rewards=true 时建议启用 formation/comm observation')
    }
    if (config.enable_tactics_module && !config.enable_situation_awareness) {
      warnings.push('enable_tactics_module=true 时建议启用 enable_situation_awareness')
    }
  } else {
    const hasTaskAdvancedSwitch = Boolean(
      config.enable_sensor_system ||
      config.enable_situation_awareness ||
      config.enable_command_decision ||
      config.enable_tactics_module ||
      config.use_tactical_obs ||
      config.use_formation_obs ||
      config.use_comm_obs ||
      config.use_formation_rewards ||
      config.enable_shapley_analysis,
    )
    if (hasTaskAdvancedSwitch) {
      warnings.push('enable_advanced_features_override=false 时，高级功能开关不会覆盖场景 YAML')
    }
  }

  if (isOffPolicy && config.use_proper_time_limits) {
    warnings.push('Off-policy 算法不会使用 use_proper_time_limits')
  }
  if (!recurrentEnabled && (config.burn_in_length ?? 0) > 0) {
    warnings.push('use_recurrent_policy=false 时，burn_in_length 不生效')
  }
  if (isOffPolicy && recurrentEnabled) {
    const burnIn = config.burn_in_length ?? 0
    warnings.push(
      burnIn > 0
        ? `Off-policy RNN: 使用 BPTT + burn-in (burn_in_length=${burnIn})`
        : 'Off-policy RNN: 当前 burn_in_length=0',
    )
  }

  if (config.use_selfplay) {
    if ((config.n_choose_opponents ?? 0) < 1) errors.push('n_choose_opponents 必须 >= 1')
    if ((config.n_choose_opponents ?? 1) > (config.n_rollout_threads ?? 1)) {
      errors.push('n_choose_opponents 不能大于 n_rollout_threads')
    }
  }

  if ((config.init_elo ?? 0) <= 0) errors.push('init_elo 必须 > 0')
  if ((config.elo_k_factor ?? 0) <= 0) errors.push('elo_k_factor 必须 > 0')
  if ((config.win_threshold ?? 0) < 0) errors.push('win_threshold 必须 >= 0')
  if ((config.opponent_diversity ?? 0) < 0) errors.push('opponent_diversity 必须 >= 0')
  if ((config.pfsp_lam ?? 0) < 0 || (config.pfsp_s ?? 1) <= 0) {
    errors.push('PFSP 参数非法：pfsp_lam >= 0 且 pfsp_s > 0')
  }
  if (config.dynamic_k_factor && !((config.k_factor_decay ?? 0) > 0 && (config.k_factor_decay ?? 0) <= 1)) {
    errors.push('dynamic_k_factor=true 时，k_factor_decay 必须在 (0, 1] 内')
  }
  if (config.selfplay_dual_policy) {
    if (config.init_elo_ego != null && config.init_elo_ego <= 0) errors.push('init_elo_ego 必须 > 0')
    if (config.init_elo_enm != null && config.init_elo_enm <= 0) errors.push('init_elo_enm 必须 > 0')
  }
  if (config.alternate_training) {
    if (!config.use_selfplay) warnings.push('alternate_training=true 但 use_selfplay=false')
    if (!config.selfplay_dual_policy) warnings.push('alternate_training 建议配合 selfplay_dual_policy')
    if ((config.alternate_interval ?? 50) <= 0) errors.push('alternate_interval 必须 > 0')
  }

  if (config.use_attention) {
    if ((config.attention_n_types ?? 0) < 3) errors.push('attention_n_types 至少为 3')
    if ((config.attention_ego_dim ?? 0) <= 0) errors.push('attention_ego_dim 必须 > 0')
    if ((config.attention_other_dim ?? 0) <= 0) errors.push('attention_other_dim 必须 > 0')
    if (config.attention_use_side_aware !== false) {
      const otherDim = config.attention_other_dim ?? 0
      const flagIndex = config.attention_side_flag_index ?? -1
      if (otherDim > 0 && (flagIndex < -otherDim || flagIndex >= otherDim)) {
        errors.push(`attention_side_flag_index 超出范围，应在 [-${otherDim}, ${otherDim - 1}] 内`)
      }
    }
  }

  if (config.use_prior) {
    if ((config.prior_ego_dim ?? 0) <= 0) errors.push('prior_ego_dim 必须 > 0')
    if ((config.prior_other_dim ?? 0) <= 0) errors.push('prior_other_dim 必须 > 0')
  }

  if (config.use_per) {
    if (config.per_alpha != null && (config.per_alpha < 0 || config.per_alpha > 1)) errors.push('per_alpha 必须在 [0,1] 内')
    if (config.per_beta != null && (config.per_beta < 0 || config.per_beta > 1)) errors.push('per_beta 必须在 [0,1] 内')
    if (config.per_beta_increment != null && (config.per_beta_increment < 0 || config.per_beta_increment > 1)) {
      errors.push('per_beta_increment 必须在 [0,1] 内')
    }
  }
  if (config.use_n_step && (config.n_steps ?? 0) < 2) errors.push('n_steps 必须 >= 2')

  if (isSingleAgentOffPolicy && recurrentEnabled && (config.use_per || config.use_n_step)) {
    errors.push('SAC/TD3 + RNN 模式下不支持 PER/N-step')
  }
  if (isMultiAgentOffPolicy && (config.use_per || config.use_n_step)) {
    errors.push('MASAC/MATD3 当前不支持 PER/N-step')
  }
  if (!isOffPolicy && (config.use_per || config.use_n_step)) {
    warnings.push('当前算法为 on-policy，PER/N-step 设置会被忽略')
  }

  if (
    config.lr_schedule &&
    config.lr_schedule !== 'none' &&
    config.final_lr != null &&
    config.lr != null &&
    config.final_lr >= config.lr
  ) {
    warnings.push('使用学习率衰减时，建议 final_lr < lr')
  }

  return { errors, warnings }
}
