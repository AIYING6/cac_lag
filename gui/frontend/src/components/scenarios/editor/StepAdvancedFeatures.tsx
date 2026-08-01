/**
 * Step 4: 高级功能配置
 * 手风琴分组：感知与探测、协同与编队、奖励与评估、实验性功能
 * + 观察空间扩展 + 动作空间扩展
 */
import { useState } from 'react'
import { Zap, ChevronDown, Eye, Users, Trophy, FlaskConical } from 'lucide-react'
import { useEditor } from './EditorContext'
import { InputField, ToggleCheckbox, DetailPanel } from './SharedWidgets'
import { ADVANCED_FEATURES_DEFAULTS, isRadarGuidedMissileModel } from '@/types/scenarioConfig'

export default function StepAdvancedFeatures() {
  const {
    config, setConfig, needsMissileConfig,
    enableAdvancedFeatures, setEnableAdvancedFeatures,
    aircraftList,
  } = useEditor()

  const [openGroupId, setOpenGroupId] = useState<string | null>('perception')

  const hasRadarGuidedMissiles = aircraftList.some(aircraft => {
    const missileLoadout = Array.isArray(aircraft.missileLoadout) ? aircraft.missileLoadout : []
    if (missileLoadout.some(model => isRadarGuidedMissileModel(model))) {
      return true
    }

    const missileCount = Number(aircraft.missiles ?? 0)
    if (!Number.isFinite(missileCount) || missileCount <= 0) {
      return false
    }

    const missileModel = aircraft.missileType || config.default_missile_model
    return isRadarGuidedMissileModel(missileModel)
  })
  const showRadarDependencyHint = needsMissileConfig && hasRadarGuidedMissiles && !config.enable_sensor_system
  const dependencyHints: string[] = []
  if (config.enable_situation_awareness && !config.enable_sensor_system) {
    dependencyHints.push('已开启态势感知但未开启传感器系统，观测真实性会下降。')
  }
  if (config.use_mission_obs && !config.enable_command_decision) {
    dependencyHints.push('已开启任务观测但未开启编队指挥，任务观测可能为空。')
  }
  if (config.use_formation_rewards && !config.use_formation_obs) {
    dependencyHints.push('已开启编队奖励但未开启编队观测，奖励效果可能受限。')
  }
  if (config.use_formation_rewards && !config.use_comm_obs) {
    dependencyHints.push('已开启编队奖励但未开启通信观测，协同奖励可能受限。')
  }
  if (config.use_path_obs && !config.enable_path_planning) {
    dependencyHints.push('已开启路径观测但未开启路径规划，路径观测可能为空。')
  }

  const ensurePathPlanningDefaults = <T extends typeof config>(next: T): T => {
    if (!next.path_planning_mode) next.path_planning_mode = 'threat_avoidance'
    if (!Number.isFinite(next.path_replan_interval as number)) next.path_replan_interval = 5.0
    if (!Number.isFinite(next.path_grid_resolution as number)) next.path_grid_resolution = 2000
    if (!Number.isFinite(next.path_threat_margin as number)) next.path_threat_margin = 1000
    return next
  }

  type ObsToggleKey =
    | 'use_tactical_obs'
    | 'use_formation_obs'
    | 'use_comm_obs'
    | 'use_situation_obs'
    | 'use_mission_obs'
    | 'use_path_obs'
    | 'use_sensor_obs'
    | 'use_comm_filtered_obs'

  const handleObsToggle = (key: ObsToggleKey, value: boolean) => {
    setConfig(prev => {
      const next = { ...prev, [key]: value } as typeof prev

      if (key === 'use_sensor_obs') {
        next.enable_sensor_system = value
      }

      if (key === 'use_situation_obs' || key === 'use_tactical_obs') {
        const useSituation = key === 'use_situation_obs' ? value : Boolean(next.use_situation_obs)
        const useTactical = key === 'use_tactical_obs' ? value : Boolean(next.use_tactical_obs)
        next.enable_situation_awareness = useSituation || useTactical
      }

      if (key === 'use_path_obs') {
        next.enable_path_planning = value
        if (value) ensurePathPlanningDefaults(next)
      }

      if (key === 'use_mission_obs' && value) {
        next.enable_command_decision = true
        next.enable_comm_system = true
      }

      if (key === 'use_formation_obs' || key === 'use_comm_obs') {
        const useFormation = key === 'use_formation_obs' ? value : Boolean(next.use_formation_obs)
        const useComm = key === 'use_comm_obs' ? value : Boolean(next.use_comm_obs)
        next.enable_command_decision = useFormation || useComm
        next.enable_comm_system = useFormation || useComm || Boolean(next.use_formation_rewards)
        if (!useComm) next.use_comm_filtered_obs = false
      }

      if (key === 'use_comm_filtered_obs' && value) {
        next.use_comm_obs = true
        next.enable_command_decision = true
        next.enable_comm_system = true
      }

      return next
    })
  }

  return (
    <div className="space-y-6">
      {/* ===== 启用开关 ===== */}
      <div className="p-5 bg-gradient-to-r from-purple-500/10 to-violet-500/10 rounded-xl border border-purple-500/30">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-semibold text-purple-400 flex items-center gap-2">
              <Zap className="w-4 h-4" /> 高级功能
            </h4>
            <p className="text-xs text-purple-400/70 mt-1">传感器、态势感知、战术库、编队协同等</p>
          </div>
          <ToggleCheckbox
            checked={enableAdvancedFeatures} color="purple"
            onChange={v => {
              setEnableAdvancedFeatures(v)
              if (v) {
                setConfig(prev => ({ ...prev, ...ADVANCED_FEATURES_DEFAULTS }))
                return
              }
              setConfig(prev => ({
                ...prev,
                formations: undefined,
                enable_sensor_system: false,
                enable_comm_system: false,
                enable_situation_awareness: false,
                enable_command_decision: false,
                enable_mission_guidance: false,
                enable_tactics_module: false,
                enable_path_planning: false,
                enable_coordination: false,
                enable_action_blender: false,
                enable_hierarchy_feedback: false,
                enable_decision_explainer: false,
                enable_adaptive_reward_weights: false,
                use_tactical_reward: false,
                use_formation_rewards: false,
                use_tactical_obs: false,
                use_formation_obs: false,
                use_comm_obs: false,
                use_comm_filtered_obs: false,
                use_situation_obs: false,
                use_mission_obs: false,
                use_path_obs: false,
                use_sensor_obs: false,
              }))
            }}
            label="启用"
          />
        </div>
        {showRadarDependencyHint && (
          <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-sm text-amber-400">
            当前场景已选择雷达制导导弹（ARH/SARH），请开启传感器系统（雷达）以保证导弹可正常搜索与制导。
          </div>
        )}
        {dependencyHints.length > 0 && (
          <div className="mt-3 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-sm text-amber-400 space-y-1">
            {dependencyHints.map((hint, index) => (
              <p key={`${hint}-${index}`}>{hint}</p>
            ))}
          </div>
        )}
      </div>

      {enableAdvancedFeatures && (
        <div className="space-y-3">
          {/* ====== 组1: 感知与探测 ====== */}
          <AccordionGroup id="perception" title="感知与探测" icon={Eye} color="blue"
            openId={openGroupId} setOpenId={setOpenGroupId}
            counts={[config.enable_sensor_system, config.enable_situation_awareness].filter(Boolean).length} total={2}>

            <FeatureRow label="传感器系统" sub="雷达/IRST/RWR/MAWS 探测与融合"
              checked={config.enable_sensor_system || false}
              onChange={v => setConfig(prev => ({ ...prev, enable_sensor_system: v, use_sensor_obs: v }))}>
              <div className="flex gap-4 flex-wrap mb-2">
                <ToggleCheckbox checked={config.use_sensor_obs ?? true} color="blue" small onChange={v => handleObsToggle('use_sensor_obs', v)} label="传感器观测" />
                <ToggleCheckbox checked={config.sensor_fusion_enabled || false} color="blue" small onChange={v => setConfig({ ...config, sensor_fusion_enabled: v })} label="传感器融合" />
                <ToggleCheckbox checked={config.sensor_obs_noise || false} color="blue" small onChange={v => setConfig({ ...config, sensor_obs_noise: v })} label="观测噪声" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <InputField label="雷达探测距离 (m)" value={config.radar_detection_range ?? 80000} color="blue" small onChange={v => setConfig({ ...config, radar_detection_range: parseInt(v) || 80000 })} />
                <InputField label="方位视场角 (°)" value={config.radar_azimuth_fov ?? 120} color="blue" small onChange={v => setConfig({ ...config, radar_azimuth_fov: parseInt(v) || 120 })} />
                <InputField label="俯仰视场角 (°)" value={config.radar_elevation_fov ?? 60} color="blue" small onChange={v => setConfig({ ...config, radar_elevation_fov: parseInt(v) || 60 })} />
              </div>
            </FeatureRow>

            <FeatureRow label="态势感知" sub="威胁评估、意图识别、态势预测、攻击窗口"
              checked={config.enable_situation_awareness || false}
              onChange={v => setConfig(prev => ({ ...prev, enable_situation_awareness: v, use_situation_obs: v, use_tactical_obs: v }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <ToggleCheckbox checked={config.situation_enable_profiling ?? true} color="green" small onChange={v => setConfig({ ...config, situation_enable_profiling: v })} label="目标建模" />
                <ToggleCheckbox checked={config.situation_enable_intent ?? true} color="green" small onChange={v => setConfig({ ...config, situation_enable_intent: v })} label="意图识别" />
                <ToggleCheckbox checked={config.situation_enable_prediction ?? true} color="green" small onChange={v => setConfig({ ...config, situation_enable_prediction: v })} label="态势预测" />
                <ToggleCheckbox checked={config.situation_enable_cooperative ?? true} color="green" small onChange={v => setConfig({ ...config, situation_enable_cooperative: v })} label="协同感知" />
                <ToggleCheckbox checked={config.situation_enable_attack_window ?? true} color="green" small onChange={v => setConfig({ ...config, situation_enable_attack_window: v })} label="攻击窗口" />
                <ToggleCheckbox checked={config.situation_use_ground_truth ?? true} color="green" small onChange={v => setConfig({ ...config, situation_use_ground_truth: v })} label="使用真值" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <InputField label="更新间隔 (秒)" value={config.situation_update_interval || 0.5} step="0.1" color="green" small onChange={v => setConfig({ ...config, situation_update_interval: parseFloat(v) })} />
                <InputField label="最大目标数" value={config.situation_max_targets || 8} color="green" small onChange={v => setConfig({ ...config, situation_max_targets: parseInt(v) })} />
                <InputField label="危急距离 (m)" value={config.threat_critical_distance || 5000} color="green" small onChange={v => setConfig({ ...config, threat_critical_distance: parseFloat(v) })} />
                <InputField label="高威胁距离 (m)" value={config.threat_high_distance || 15000} color="green" small onChange={v => setConfig({ ...config, threat_high_distance: parseFloat(v) })} />
              </div>
              <CollapsibleSection title="威胁评估权重">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
                  <InputField label="距离" value={config.threat_w_distance ?? 0.25} step="0.05" color="green" small onChange={v => setConfig({ ...config, threat_w_distance: parseFloat(v) })} />
                  <InputField label="角度" value={config.threat_w_angle ?? 0.20} step="0.05" color="green" small onChange={v => setConfig({ ...config, threat_w_angle: parseFloat(v) })} />
                  <InputField label="速度" value={config.threat_w_velocity ?? 0.15} step="0.05" color="green" small onChange={v => setConfig({ ...config, threat_w_velocity: parseFloat(v) })} />
                  <InputField label="武器" value={config.threat_w_weapon ?? 0.20} step="0.05" color="green" small onChange={v => setConfig({ ...config, threat_w_weapon: parseFloat(v) })} />
                  <InputField label="态势" value={config.threat_w_situation ?? 0.20} step="0.05" color="green" small onChange={v => setConfig({ ...config, threat_w_situation: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="最大评估距离" value={config.threat_max_distance ?? 50000} color="green" small onChange={v => setConfig({ ...config, threat_max_distance: parseFloat(v) })} />
                  <InputField label="最小目标速度" value={config.threat_min_target_speed ?? 10} color="green" small onChange={v => setConfig({ ...config, threat_min_target_speed: parseFloat(v) })} />
                  <InputField label="最大接近速度" value={config.threat_max_closing_speed ?? 500} color="green" small onChange={v => setConfig({ ...config, threat_max_closing_speed: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <InputField label="交叉火力加成" value={config.crossfire_bonus ?? 0.2} step="0.05" color="green" small onChange={v => setConfig({ ...config, crossfire_bonus: parseFloat(v) })} />
                  <InputField label="包围加成" value={config.encirclement_bonus ?? 0.3} step="0.05" color="green" small onChange={v => setConfig({ ...config, encirclement_bonus: parseFloat(v) })} />
                  <InputField label="太阳优势" value={config.sun_advantage_factor ?? 0.15} step="0.05" color="green" small onChange={v => setConfig({ ...config, sun_advantage_factor: parseFloat(v) })} />
                  <InputField label="云层优势" value={config.cloud_advantage_factor ?? 0.1} step="0.05" color="green" small onChange={v => setConfig({ ...config, cloud_advantage_factor: parseFloat(v) })} />
                  <InputField label="地形优势" value={config.terrain_advantage_factor ?? 0.1} step="0.05" color="green" small onChange={v => setConfig({ ...config, terrain_advantage_factor: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
              <CollapsibleSection title="意图识别 / 态势预测 / 攻击窗口">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
                  <InputField label="更新间隔" value={config.intent_update_interval ?? 0.5} step="0.1" color="green" small onChange={v => setConfig({ ...config, intent_update_interval: parseFloat(v) })} />
                  <InputField label="先验权重" value={config.intent_prior_weight ?? 0.3} step="0.1" color="green" small onChange={v => setConfig({ ...config, intent_prior_weight: parseFloat(v) })} />
                  <InputField label="时间衰减" value={config.intent_temporal_decay ?? 0.95} step="0.01" color="green" small onChange={v => setConfig({ ...config, intent_temporal_decay: parseFloat(v) })} />
                  <InputField label="攻击距离" value={config.intent_attack_distance ?? 30000} color="green" small onChange={v => setConfig({ ...config, intent_attack_distance: parseFloat(v) })} />
                  <InputField label="锁定角度" value={config.intent_lock_angle ?? 30} color="green" small onChange={v => setConfig({ ...config, intent_lock_angle: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-3">
                  <InputField label="似然平滑" value={config.intent_likelihood_smoothing ?? 0.1} step="0.05" color="green" small onChange={v => setConfig({ ...config, intent_likelihood_smoothing: parseFloat(v) })} />
                  <InputField label="预测时域" value={config.intent_prediction_horizon ?? 30} color="green" small onChange={v => setConfig({ ...config, intent_prediction_horizon: parseFloat(v) })} />
                  <InputField label="预测步数" value={config.intent_prediction_steps ?? 6} color="green" small onChange={v => setConfig({ ...config, intent_prediction_steps: parseInt(v) })} />
                  <InputField label="拦截接近速度" value={config.intent_intercept_closing ?? 100} color="green" small onChange={v => setConfig({ ...config, intent_intercept_closing: parseFloat(v) })} />
                  <InputField label="特征窗口 (秒)" value={config.intent_feature_window ?? 10} color="green" small onChange={v => setConfig({ ...config, intent_feature_window: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="窗口阈值" value={config.attack_window_threshold ?? 0.3} step="0.1" color="green" small onChange={v => setConfig({ ...config, attack_window_threshold: parseFloat(v) })} />
                  <InputField label="最优阈值" value={config.attack_optimal_threshold ?? 0.7} step="0.1" color="green" small onChange={v => setConfig({ ...config, attack_optimal_threshold: parseFloat(v) })} />
                  <InputField label="攻击窗口历史" value={config.attack_history_length ?? 50} color="green" small onChange={v => setConfig({ ...config, attack_history_length: parseInt(v) })} />
                  <InputField label="意图历史长度" value={config.intent_history_length ?? 50} color="green" small onChange={v => setConfig({ ...config, intent_history_length: parseInt(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="协同更新" value={config.coop_update_interval ?? 0.5} step="0.1" color="green" small onChange={v => setConfig({ ...config, coop_update_interval: parseFloat(v) })} />
                  <InputField label="航迹超时" value={config.coop_track_timeout ?? 10} color="green" small onChange={v => setConfig({ ...config, coop_track_timeout: parseFloat(v) })} />
                  <InputField label="队友超时" value={config.coop_teammate_timeout ?? 5} color="green" small onChange={v => setConfig({ ...config, coop_teammate_timeout: parseFloat(v) })} />
                  <InputField label="融合窗口 (秒)" value={config.coop_fusion_window ?? 2.0} step="0.5" color="green" small onChange={v => setConfig({ ...config, coop_fusion_window: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
              <CollapsibleSection title="目标画像 / 态势预测深层参数">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="画像更新间隔" value={config.profile_update_interval ?? 0.5} step="0.1" color="green" small onChange={v => setConfig({ ...config, profile_update_interval: parseFloat(v) })} />
                  <InputField label="画像历史长度" value={config.profile_history_length ?? 100} color="green" small onChange={v => setConfig({ ...config, profile_history_length: parseInt(v) })} />
                  <InputField label="行为窗口 (秒)" value={config.profile_behavior_window ?? 10} color="green" small onChange={v => setConfig({ ...config, profile_behavior_window: parseFloat(v) })} />
                  <InputField label="最小航迹质量" value={config.situation_min_track_quality ?? 2} color="green" small onChange={v => setConfig({ ...config, situation_min_track_quality: parseInt(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <InputField label="预测历史长度" value={config.prediction_history_length ?? 50} color="green" small onChange={v => setConfig({ ...config, prediction_history_length: parseInt(v) })} />
                  <InputField label="探测距离 (m)" value={config.prediction_detection_range ?? 80000} color="green" small onChange={v => setConfig({ ...config, prediction_detection_range: parseFloat(v) })} />
                  <InputField label="接近距离 (m)" value={config.prediction_approach_range ?? 50000} color="green" small onChange={v => setConfig({ ...config, prediction_approach_range: parseFloat(v) })} />
                  <InputField label="合并距离 (m)" value={config.prediction_merge_range ?? 20000} color="green" small onChange={v => setConfig({ ...config, prediction_merge_range: parseFloat(v) })} />
                  <InputField label="交战距离 (m)" value={config.prediction_engagement_range ?? 10000} color="green" small onChange={v => setConfig({ ...config, prediction_engagement_range: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
            </FeatureRow>
          </AccordionGroup>

          {/* ====== 组2: 协同与编队 ====== */}
          <AccordionGroup id="coordination" title="协同与编队" icon={Users} color="orange"
            openId={openGroupId} setOpenId={setOpenGroupId}
            counts={[config.enable_command_decision, config.use_mission_obs, config.enable_mission_guidance, config.enable_path_planning, config.enable_tactics_module].filter(Boolean).length} total={5}>

            <FeatureRow label="编队指挥" sub="长机决策、僚机自动执行、威胁告警"
              checked={config.enable_command_decision || false} onChange={v => setConfig(prev => ({ ...prev, enable_command_decision: v, enable_comm_system: v || Boolean(prev.use_formation_rewards), use_formation_obs: v, use_comm_obs: v, ...(!v ? { use_comm_filtered_obs: false } : {}) }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <ToggleCheckbox checked={config.enable_auto_command_execution ?? true} color="orange" small onChange={v => setConfig({ ...config, enable_auto_command_execution: v })} label="自动执行" />
                <ToggleCheckbox checked={config.enable_task_formation_policy ?? true} color="orange" small onChange={v => setConfig({ ...config, enable_task_formation_policy: v })} label="任务编队" />
                <ToggleCheckbox checked={config.command_send_threat_warning ?? true} color="orange" small onChange={v => setConfig({ ...config, command_send_threat_warning: v })} label="威胁告警" />
                <ToggleCheckbox checked={config.command_auto_formation || false} color="orange" small onChange={v => setConfig({ ...config, command_auto_formation: v })} label="自动编队" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <InputField label="决策间隔 (秒)" value={config.command_decision_interval || 1.0} step="0.1" color="orange" small onChange={v => setConfig({ ...config, command_decision_interval: parseFloat(v) })} />
                <InputField label="最小威胁分配" value={config.command_assign_min_threat || 0.3} step="0.1" color="orange" small onChange={v => setConfig({ ...config, command_assign_min_threat: parseFloat(v) })} />
                <InputField label="低燃油阈值" value={config.command_low_fuel_threshold || 0.2} step="0.1" color="orange" small onChange={v => setConfig({ ...config, command_low_fuel_threshold: parseFloat(v) })} />
                <InputField label="低生命阈值" value={config.command_low_health_threshold || 0.3} step="0.1" color="orange" small onChange={v => setConfig({ ...config, command_low_health_threshold: parseFloat(v) })} />
              </div>
            </FeatureRow>

            <FeatureRow label="任务规划" sub="目标分配（贪心/匈牙利/拍卖）、效能评估"
              checked={config.use_mission_obs || false} onChange={v => setConfig(prev => (
                v
                  ? { ...prev, use_mission_obs: true, enable_command_decision: true, enable_comm_system: true }
                  : { ...prev, use_mission_obs: false }
              ))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-cyan-400 mb-1">分配算法</label>
                  <select value={config.task_allocator_method || 'HUNGARIAN'} onChange={e => setConfig({ ...config, task_allocator_method: e.target.value })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value="GREEDY">贪心</option><option value="HUNGARIAN">匈牙利</option><option value="AUCTION">拍卖</option></select>
                </div>
                <InputField label="最大分配数" value={config.task_allocator_max_assignments ?? 4} color="teal" small onChange={v => setConfig({ ...config, task_allocator_max_assignments: parseInt(v) })} />
                <InputField label="最小任务分数" value={config.task_allocator_min_score ?? 0.2} step="0.1" color="teal" small onChange={v => setConfig({ ...config, task_allocator_min_score: parseFloat(v) })} />
                <InputField label="最大并发任务" value={config.max_concurrent_missions ?? 3} color="teal" small onChange={v => setConfig({ ...config, max_concurrent_missions: parseInt(v) })} />
              </div>
              <div className="flex gap-4 flex-wrap">
                <ToggleCheckbox checked={config.use_task_execution_reward || false} color="teal" small onChange={v => setConfig({ ...config, use_task_execution_reward: v })} label="任务执行奖励" />
                <ToggleCheckbox checked={config.enable_effectiveness_eval || false} color="teal" small onChange={v => setConfig({ ...config, enable_effectiveness_eval: v })} label="效能评估" />
              </div>
              <CollapsibleSection title="分配权重与完成判定">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                  <InputField label="距离权重" value={config.task_distance_weight ?? 0.4} step="0.1" color="teal" small onChange={v => setConfig({ ...config, task_distance_weight: parseFloat(v) })} />
                  <InputField label="威胁权重" value={config.task_threat_weight ?? 0.3} step="0.1" color="teal" small onChange={v => setConfig({ ...config, task_threat_weight: parseFloat(v) })} />
                  <InputField label="角度权重" value={config.task_angle_weight ?? 0.2} step="0.1" color="teal" small onChange={v => setConfig({ ...config, task_angle_weight: parseFloat(v) })} />
                  <InputField label="能力权重" value={config.task_capability_weight ?? 0.1} step="0.1" color="teal" small onChange={v => setConfig({ ...config, task_capability_weight: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-2">
                  <InputField label="最大分配距离 (m)" value={config.task_max_distance ?? 50000} color="teal" small onChange={v => setConfig({ ...config, task_max_distance: parseFloat(v) })} />
                  <InputField label="拍卖 epsilon" value={config.auction_epsilon ?? 0.1} step="0.05" color="teal" small onChange={v => setConfig({ ...config, auction_epsilon: parseFloat(v) })} />
                  <InputField label="拍卖最大迭代" value={config.auction_max_iterations ?? 100} color="teal" small onChange={v => setConfig({ ...config, auction_max_iterations: parseInt(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <InputField label="攻击完成距离" value={config.attack_complete_distance ?? 1500} color="teal" small onChange={v => setConfig({ ...config, attack_complete_distance: parseFloat(v) })} />
                  <InputField label="防御安全距离" value={config.defend_safe_distance ?? 15000} color="teal" small onChange={v => setConfig({ ...config, defend_safe_distance: parseFloat(v) })} />
                  <InputField label="护航完成距离" value={config.escort_complete_distance ?? 1200} color="teal" small onChange={v => setConfig({ ...config, escort_complete_distance: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
            </FeatureRow>

            <FeatureRow label="任务引导" sub="航点导航，blend/override 引导模式"
              checked={config.enable_mission_guidance || false} onChange={v => setConfig({ ...config, enable_mission_guidance: v })}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-emerald-400 mb-1">引导模式</label>
                  <select value={config.mission_guidance_mode || 'blend'} onChange={e => setConfig({ ...config, mission_guidance_mode: e.target.value })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value="blend">混合</option><option value="override">覆盖</option></select>
                </div>
                <InputField label="引导权重" value={config.mission_guidance_weight ?? 0.4} step="0.1" color="emerald" small onChange={v => setConfig({ ...config, mission_guidance_weight: parseFloat(v) })} />
                <InputField label="航向增益" value={config.mission_guidance_heading_gain ?? 1.2} step="0.1" color="emerald" small onChange={v => setConfig({ ...config, mission_guidance_heading_gain: parseFloat(v) })} />
                <InputField label="高度增益" value={config.mission_guidance_altitude_gain ?? 0.8} step="0.1" color="emerald" small onChange={v => setConfig({ ...config, mission_guidance_altitude_gain: parseFloat(v) })} />
              </div>
              <ToggleCheckbox checked={config.mission_guidance_unmanned_only || false} color="emerald" small onChange={v => setConfig({ ...config, mission_guidance_unmanned_only: v })} label="仅无人机引导" />
            </FeatureRow>

            <FeatureRow label="路径规划" sub="A* 威胁规避、地形跟随、最优时间/油耗"
              checked={config.enable_path_planning || false} onChange={v => setConfig(prev => {
                const next = { ...prev, enable_path_planning: v, use_path_obs: v }
                if (v) ensurePathPlanningDefaults(next)
                return next
              })}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-cyan-400 mb-1">规划模式</label>
                  <select value={config.path_planning_mode || 'threat_avoidance'} onChange={e => setConfig({ ...config, path_planning_mode: e.target.value as any })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value="direct">直线</option><option value="threat_avoidance">威胁规避</option><option value="terrain_following">地形跟随</option><option value="optimal_time">最短时间</option><option value="optimal_fuel">最省油</option></select>
                </div>
                <InputField label="重规划间隔 (秒)" value={config.path_replan_interval ?? 5.0} step="1" color="cyan" small onChange={v => setConfig({ ...config, path_replan_interval: parseFloat(v) })} />
                <InputField label="网格分辨率 (m)" value={config.path_grid_resolution ?? 2000} color="cyan" small onChange={v => setConfig({ ...config, path_grid_resolution: parseFloat(v) })} />
                <InputField label="威胁裕度 (m)" value={config.path_threat_margin ?? 1000} color="cyan" small onChange={v => setConfig({ ...config, path_threat_margin: parseFloat(v) })} />
              </div>
              <div className="flex gap-4 flex-wrap">
                <ToggleCheckbox checked={config.path_apply_guidance || false} color="cyan" small onChange={v => setConfig({ ...config, path_apply_guidance: v })} label="应用路径引导" />
                <ToggleCheckbox checked={config.use_path_obs || false} color="cyan" small onChange={v => handleObsToggle('use_path_obs', v)} label="路径观测 (+6维)" />
                <ToggleCheckbox checked={config.use_path_action || false} color="cyan" small onChange={v => setConfig({ ...config, use_path_action: v })} label="路径动作" />
              </div>
              <CollapsibleSection title="路径权重与平滑参数">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="距离权重" value={config.path_distance_weight ?? 1.0} step="0.1" color="cyan" small onChange={v => setConfig({ ...config, path_distance_weight: parseFloat(v) })} />
                  <InputField label="威胁权重" value={config.path_threat_weight ?? 5.0} step="0.5" color="cyan" small onChange={v => setConfig({ ...config, path_threat_weight: parseFloat(v) })} />
                  <InputField label="高度权重" value={config.path_altitude_weight ?? 0.5} step="0.1" color="cyan" small onChange={v => setConfig({ ...config, path_altitude_weight: parseFloat(v) })} />
                  <InputField label="航向权重" value={config.path_heading_weight ?? 0.3} step="0.1" color="cyan" small onChange={v => setConfig({ ...config, path_heading_weight: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <InputField label="重规划距离阈值" value={config.path_replan_distance_threshold ?? 5000} color="cyan" small onChange={v => setConfig({ ...config, path_replan_distance_threshold: parseFloat(v) })} />
                  <InputField label="地形跟随高度 (m)" value={config.terrain_following_altitude ?? 500} color="cyan" small onChange={v => setConfig({ ...config, terrain_following_altitude: parseFloat(v) })} />
                  <InputField label="地形最大高度 (m)" value={config.terrain_max_altitude ?? 2000} color="cyan" small onChange={v => setConfig({ ...config, terrain_max_altitude: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
            </FeatureRow>

            <FeatureRow label="战术库" sub="行为树推荐、ELO 排名、战术发现"
              checked={config.enable_tactics_module || false} onChange={v => setConfig({ ...config, enable_tactics_module: v })}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-indigo-400 mb-1">战术模式</label>
                  <select value={config.tactics_mode || 'recommend'} onChange={e => setConfig({ ...config, tactics_mode: e.target.value as any })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value="recommend">推荐</option><option value="fixed">固定</option><option value="phase">阶段</option></select>
                </div>
                <InputField label="推荐数量" value={config.tactics_recommend_top_k || 1} color="indigo" small onChange={v => setConfig({ ...config, tactics_recommend_top_k: parseInt(v) })} />
                <InputField label="更新间隔 (秒)" value={config.tactics_update_interval || 1.0} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, tactics_update_interval: parseFloat(v) })} />
                <InputField label="切换冷却 (秒)" value={config.tactic_switch_cooldown ?? 3.0} step="0.5" color="indigo" small onChange={v => setConfig({ ...config, tactic_switch_cooldown: parseFloat(v) })} />
              </div>
              <div className="flex gap-4 flex-wrap">
                <ToggleCheckbox checked={config.enable_battlefield_assessment ?? true} color="indigo" small onChange={v => setConfig({ ...config, enable_battlefield_assessment: v })} label="战场评估" />
                <ToggleCheckbox checked={config.enable_tactic_discovery ?? true} color="indigo" small onChange={v => setConfig({ ...config, enable_tactic_discovery: v })} label="战术发现" />
                <ToggleCheckbox checked={config.force_switch_on_threat ?? true} color="indigo" small onChange={v => setConfig({ ...config, force_switch_on_threat: v })} label="威胁强制切换" />
                <ToggleCheckbox checked={config.tactics_update_elo || false} color="indigo" small onChange={v => setConfig({ ...config, tactics_update_elo: v })} label="ELO更新" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
                <InputField
                  label="成功阈值"
                  value={config.tactic_success_threshold ?? 0.0}
                  step="0.1"
                  color="indigo"
                  small
                  onChange={v => setConfig({ ...config, tactic_success_threshold: parseFloat(v) || 0.0 })}
                />
                {config.tactics_update_elo && (
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-indigo-400 mb-1">ELO基线战术ID</label>
                    <input
                      type="text"
                      value={config.tactics_elo_baseline ?? ''}
                      onChange={e => setConfig({ ...config, tactics_elo_baseline: e.target.value })}
                      placeholder="留空则自动取当前Top1战术"
                      className="w-full px-2 py-1.5 text-sm border border-slate-600 bg-slate-800 text-slate-200 rounded-lg focus:ring-indigo-500/30 focus:border-indigo-400 transition-all"
                    />
                  </div>
                )}
              </div>
              <CollapsibleSection title="推荐权重 / 评估权重">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                  <InputField label="评估得分" value={config.rec_eval_weight ?? 0.4} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, rec_eval_weight: parseFloat(v) })} />
                  <InputField label="ELO排名" value={config.rec_elo_weight ?? 0.3} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, rec_elo_weight: parseFloat(v) })} />
                  <InputField label="态势匹配" value={config.rec_situation_weight ?? 0.3} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, rec_situation_weight: parseFloat(v) })} />
                  <InputField label="多样性" value={config.rec_diversity ?? 0.1} step="0.05" color="indigo" small onChange={v => setConfig({ ...config, rec_diversity: parseFloat(v) })} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <InputField label="兵力因子" value={config.bf_force_weight ?? 0.3} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, bf_force_weight: parseFloat(v) })} />
                  <InputField label="位置因子" value={config.bf_position_weight ?? 0.3} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, bf_position_weight: parseFloat(v) })} />
                  <InputField label="威胁因子" value={config.bf_threat_weight ?? 0.2} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, bf_threat_weight: parseFloat(v) })} />
                  <InputField label="资源因子" value={config.bf_resource_weight ?? 0.2} step="0.1" color="indigo" small onChange={v => setConfig({ ...config, bf_resource_weight: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
              <CollapsibleSection title="发现参数 / 监控验证">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                  <InputField label="最小模式长度" value={config.discovery_min_pattern_length ?? 3} color="indigo" small onChange={v => setConfig({ ...config, discovery_min_pattern_length: parseInt(v) })} />
                  <InputField label="最小出现次数" value={config.discovery_min_occurrence ?? 3} color="indigo" small onChange={v => setConfig({ ...config, discovery_min_occurrence: parseInt(v) })} />
                  <InputField label="评估最大历史" value={config.eval_max_history ?? 1000} color="indigo" small onChange={v => setConfig({ ...config, eval_max_history: parseInt(v) })} />
                  <InputField label="监控最大记录" value={config.monitor_max_records ?? 10000} color="indigo" small onChange={v => setConfig({ ...config, monitor_max_records: parseInt(v) })} />
                </div>
                <div className="flex gap-4 flex-wrap">
                  <ToggleCheckbox checked={config.eval_enable_prediction ?? true} color="indigo" small onChange={v => setConfig({ ...config, eval_enable_prediction: v })} label="评估预测" />
                  <ToggleCheckbox checked={config.monitor_enabled ?? true} color="indigo" small onChange={v => setConfig({ ...config, monitor_enabled: v })} label="启用监控" />
                  <ToggleCheckbox checked={config.monitor_detailed ?? true} color="indigo" small onChange={v => setConfig({ ...config, monitor_detailed: v })} label="详细监控" />
                  <ToggleCheckbox checked={config.validator_strict_mode || false} color="indigo" small onChange={v => setConfig({ ...config, validator_strict_mode: v })} label="严格验证" />
                </div>
              </CollapsibleSection>
            </FeatureRow>
          </AccordionGroup>

          {/* ====== 组3: 奖励与评估 ====== */}
          <AccordionGroup id="rewards" title="奖励与评估" icon={Trophy} color="pink"
            openId={openGroupId} setOpenId={setOpenGroupId}
            counts={[config.use_formation_rewards, config.use_tactical_reward, config.use_resource_management_reward, config.enable_adaptive_reward_weights, config.use_task_execution_reward].filter(Boolean).length} total={5}>

            <FeatureRow label="编队奖励" sub="编队保持、领导力、协同攻击、通信协作"
              checked={config.use_formation_rewards || false} onChange={v => setConfig(prev => ({ ...prev, use_formation_rewards: v, enable_comm_system: v || Boolean(prev.enable_command_decision) || Boolean(prev.use_comm_obs) || Boolean(prev.use_comm_filtered_obs) }))}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                <InputField label="编队保持" value={config.FormationKeepingReward_scale || 0.1} step="0.1" color="pink" small onChange={v => setConfig({ ...config, FormationKeepingReward_scale: parseFloat(v) })} />
                <InputField label="领导力" value={config.LeadershipReward_scale || 0.15} step="0.1" color="pink" small onChange={v => setConfig({ ...config, LeadershipReward_scale: parseFloat(v) })} />
                <InputField label="协同攻击" value={config.CoordinatedAttackReward_scale || 0.2} step="0.1" color="pink" small onChange={v => setConfig({ ...config, CoordinatedAttackReward_scale: parseFloat(v) })} />
                <InputField label="通信协作" value={config.CommunicationReward_scale || 0.1} step="0.1" color="pink" small onChange={v => setConfig({ ...config, CommunicationReward_scale: parseFloat(v) })} />
              </div>
              <ToggleCheckbox checked={config.use_expendable_reward || false} color="pink" small onChange={v => setConfig({ ...config, use_expendable_reward: v })} label="无人机消耗奖励" />
            </FeatureRow>

            <FeatureRow label="战术奖励" sub="生命值/燃料/武器/导弹告警权重"
              checked={config.use_tactical_reward || false} onChange={v => setConfig({ ...config, use_tactical_reward: v })}>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <InputField label="缩放系数" value={config.TacticalReward_scale ?? 5.0} step="0.5" color="violet" small onChange={v => setConfig({ ...config, TacticalReward_scale: parseFloat(v) })} />
                <InputField label="生命值权重" value={config.tactical_health_weight ?? 0.3} step="0.1" color="violet" small onChange={v => setConfig({ ...config, tactical_health_weight: parseFloat(v) })} />
                <InputField label="燃料权重" value={config.tactical_fuel_weight ?? 0.1} step="0.1" color="violet" small onChange={v => setConfig({ ...config, tactical_fuel_weight: parseFloat(v) })} />
                <InputField label="武器权重" value={config.tactical_weapon_weight ?? 0.2} step="0.1" color="violet" small onChange={v => setConfig({ ...config, tactical_weapon_weight: parseFloat(v) })} />
              </div>
            </FeatureRow>

            <FeatureRow label="资源管理奖励" sub="导弹/干扰弹浪费惩罚"
              checked={config.use_resource_management_reward || false} onChange={v => setConfig({ ...config, use_resource_management_reward: v })}>
              <div className="grid grid-cols-2 gap-3">
                <InputField label="导弹浪费惩罚" value={config.missile_waste_penalty ?? -2.0} step="0.5" color="amber" small onChange={v => setConfig({ ...config, missile_waste_penalty: parseFloat(v) })} />
                <InputField label="干扰弹浪费惩罚" value={config.countermeasure_waste_penalty ?? -0.5} step="0.1" color="amber" small onChange={v => setConfig({ ...config, countermeasure_waste_penalty: parseFloat(v) })} />
              </div>
            </FeatureRow>

            <FeatureRow label="动态奖励权重" sub="态势自适应子奖励权重调整"
              checked={config.enable_adaptive_reward_weights || false} onChange={v => setConfig({ ...config, enable_adaptive_reward_weights: v })}>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <InputField label="调整强度 (0-1)" value={config.adaptive_reward_strength ?? 0.5} step="0.1" color="amber" small onChange={v => setConfig({ ...config, adaptive_reward_strength: parseFloat(v) })} />
                <InputField label="更新间隔 (步)" value={config.adaptive_reward_update_interval ?? 5} color="amber" small onChange={v => setConfig({ ...config, adaptive_reward_update_interval: parseInt(v) })} />
                <p className="text-xs text-amber-400 self-end pb-1">0=纯固定，1=纯动态</p>
              </div>
            </FeatureRow>

            <FeatureRow label="任务执行奖励" sub="攻击/防御/护航进度缩放"
              checked={config.use_task_execution_reward || false} onChange={v => setConfig({ ...config, use_task_execution_reward: v })}>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <InputField label="攻击进度缩放" value={config.attack_progress_scale ?? 0.2} step="0.1" color="teal" small onChange={v => setConfig({ ...config, attack_progress_scale: parseFloat(v) })} />
                <InputField label="防御进度缩放" value={config.defend_progress_scale ?? 0.1} step="0.1" color="teal" small onChange={v => setConfig({ ...config, defend_progress_scale: parseFloat(v) })} />
                <InputField label="护航进度缩放" value={config.escort_progress_scale ?? 0.1} step="0.1" color="teal" small onChange={v => setConfig({ ...config, escort_progress_scale: parseFloat(v) })} />
              </div>
            </FeatureRow>
          </AccordionGroup>

          {/* ====== 组4: 实验性功能 ====== */}
          <AccordionGroup id="experimental" title="实验性功能" icon={FlaskConical} color="gray"
            openId={openGroupId} setOpenId={setOpenGroupId}
            counts={[config.enable_coordination, config.enable_action_blender, config.enable_hierarchy_feedback, config.enable_decision_explainer].filter(Boolean).length} total={4}>

            <FeatureRow label="全局协调" sub="冲突消解、碰撞检测、负载均衡"
              checked={config.enable_coordination || false} onChange={v => setConfig({ ...config, enable_coordination: v })} experimental>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">冲突消解</label>
                  <select value={config.conflict_resolution_strategy ?? 0} onChange={e => setConfig({ ...config, conflict_resolution_strategy: parseInt(e.target.value) })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value={0}>优先级</option><option value={1}>协商</option></select>
                </div>
                <InputField label="碰撞距离 (m)" value={config.collision_distance ?? 500} color="gray" small onChange={v => setConfig({ ...config, collision_distance: parseFloat(v) })} />
                <InputField label="每目标最大飞机" value={config.max_aircraft_per_target ?? 2} color="gray" small onChange={v => setConfig({ ...config, max_aircraft_per_target: parseInt(v) })} />
              </div>
            </FeatureRow>

            <FeatureRow label="动作融合" sub="分层动作 override/blend/hierarchy"
              checked={config.enable_action_blender || false} onChange={v => setConfig({ ...config, enable_action_blender: v })} experimental>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">融合模式</label>
                  <select value={config.action_blend_mode || 'blend'} onChange={e => setConfig({ ...config, action_blend_mode: e.target.value })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value="override">覆盖</option><option value="blend">混合</option><option value="conditional">条件</option><option value="hierarchy">层级</option><option value="smooth">平滑</option></select>
                </div>
                <InputField label="高层权重" value={config.action_high_level_weight ?? 0.7} step="0.1" color="gray" small onChange={v => setConfig({ ...config, action_high_level_weight: parseFloat(v) })} />
                <InputField label="转换持续 (秒)" value={config.action_transition_duration ?? 1.0} step="0.1" color="gray" small onChange={v => setConfig({ ...config, action_transition_duration: parseFloat(v) })} />
              </div>
              <CollapsibleSection title="舵面融合权重">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <InputField label="油门" value={config.blend_weight_throttle ?? 0.5} step="0.1" color="gray" small onChange={v => setConfig({ ...config, blend_weight_throttle: parseFloat(v) })} />
                  <InputField label="副翼" value={config.blend_weight_aileron ?? 0.7} step="0.1" color="gray" small onChange={v => setConfig({ ...config, blend_weight_aileron: parseFloat(v) })} />
                  <InputField label="升降舵" value={config.blend_weight_elevator ?? 0.7} step="0.1" color="gray" small onChange={v => setConfig({ ...config, blend_weight_elevator: parseFloat(v) })} />
                  <InputField label="方向舵" value={config.blend_weight_rudder ?? 0.6} step="0.1" color="gray" small onChange={v => setConfig({ ...config, blend_weight_rudder: parseFloat(v) })} />
                </div>
              </CollapsibleSection>
            </FeatureRow>

            <FeatureRow label="层级反馈" sub="分层奖励缩放、奖励塑形"
              checked={config.enable_hierarchy_feedback || false} onChange={v => setConfig({ ...config, enable_hierarchy_feedback: v })} experimental>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <InputField label="奖励缩放" value={config.hierarchy_reward_scale ?? 1.0} step="0.1" color="gray" small onChange={v => setConfig({ ...config, hierarchy_reward_scale: parseFloat(v) })} />
                <InputField label="反馈最大历史" value={config.feedback_max_history ?? 1000} color="gray" small onChange={v => setConfig({ ...config, feedback_max_history: parseInt(v) })} />
                <div className="flex items-end"><ToggleCheckbox checked={config.enable_reward_shaping ?? true} color="gray" small onChange={v => setConfig({ ...config, enable_reward_shaping: v })} label="奖励塑形" /></div>
              </div>
            </FeatureRow>

            <FeatureRow label="决策解释 + Shapley" sub="特征归因分析、决策可解释性"
              checked={config.enable_decision_explainer || false} onChange={v => setConfig({ ...config, enable_decision_explainer: v })} experimental>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-2">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">解释级别</label>
                  <select value={config.explanation_level ?? 1} onChange={e => setConfig({ ...config, explanation_level: parseInt(e.target.value) })}
                    className="w-full px-2 py-1.5 border border-slate-600 bg-slate-800 text-slate-200 rounded text-sm"><option value={0}>无</option><option value={1}>简要</option><option value={2}>详细</option></select>
                </div>
                <InputField label="解释历史上限" value={config.max_explanation_history ?? 50} color="gray" small onChange={v => setConfig({ ...config, max_explanation_history: parseInt(v) })} />
              </div>
              <ToggleCheckbox checked={config.enable_shapley_analysis || false} color="rose" small onChange={v => setConfig({ ...config, enable_shapley_analysis: v })} label="启用 Shapley 特征归因" />
              {config.enable_shapley_analysis && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-2">
                  <InputField label="MC 采样" value={config.shapley_num_samples ?? 100} color="rose" small onChange={v => setConfig({ ...config, shapley_num_samples: parseInt(v) })} />
                  <InputField label="批大小" value={config.shapley_batch_size ?? 32} color="rose" small onChange={v => setConfig({ ...config, shapley_batch_size: parseInt(v) })} />
                  <InputField label="观测维度" value={config.shapley_obs_dim ?? 21} color="rose" small onChange={v => setConfig({ ...config, shapley_obs_dim: parseInt(v) })} />
                  <InputField label="历史上限" value={config.shapley_max_history ?? 100} color="rose" small onChange={v => setConfig({ ...config, shapley_max_history: parseInt(v) })} />
                  <div className="flex items-end"><ToggleCheckbox checked={config.shapley_use_running_baseline ?? true} color="rose" small onChange={v => setConfig({ ...config, shapley_use_running_baseline: v })} label="运行基线" /></div>
                </div>
              )}
            </FeatureRow>
          </AccordionGroup>

          {/* ====== 始终可见：观察空间 + 动作空间 ====== */}
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-700">
            <DetailPanel title="观察空间扩展" borderColor="gray">
              <div className="grid grid-cols-2 gap-2">
                <ToggleCheckbox checked={config.use_tactical_obs || false} color="gray" small onChange={v => handleObsToggle('use_tactical_obs', v)} label="战术 (+6维)" />
                <ToggleCheckbox checked={config.use_formation_obs || false} color="gray" small onChange={v => handleObsToggle('use_formation_obs', v)} label="编队 (+8维)" />
                <ToggleCheckbox checked={config.use_comm_obs || false} color="gray" small onChange={v => handleObsToggle('use_comm_obs', v)} label="通信 (+6维)" />
                <ToggleCheckbox checked={config.use_situation_obs || false} color="gray" small onChange={v => handleObsToggle('use_situation_obs', v)} label="态势 (+4维)" />
                <ToggleCheckbox checked={config.use_mission_obs || false} color="gray" small onChange={v => handleObsToggle('use_mission_obs', v)} label="任务 (+4维)" />
                <ToggleCheckbox checked={config.use_path_obs || false} color="gray" small onChange={v => handleObsToggle('use_path_obs', v)} label="路径 (+6维)" />
                <ToggleCheckbox checked={config.use_sensor_obs || false} color="gray" small onChange={v => handleObsToggle('use_sensor_obs', v)} label="传感器" />
                <ToggleCheckbox checked={config.use_comm_filtered_obs || false} color="gray" small onChange={v => handleObsToggle('use_comm_filtered_obs', v)} label="通信过滤" />
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                已启用双向联动：下方观测开关会同步上方相关功能。通信过滤不增加新维度，仅对队友观测做链路可用性过滤。
              </p>
            </DetailPanel>
            <DetailPanel title="动作空间扩展" borderColor="orange">
              <div className="space-y-2">
                {needsMissileConfig ? (<>
                  <ToggleCheckbox checked={config.use_countermeasures || false} color="orange" small onChange={v => setConfig({ ...config, use_countermeasures: v })} label="干扰弹 (+1维)" />
                  {config.use_countermeasures && (
                    <div className="grid grid-cols-2 gap-2 pl-1">
                      <InputField label="箔条释放数" value={config.chaff_release_count ?? 2} color="orange" small onChange={v => setConfig({ ...config, chaff_release_count: parseInt(v) })} />
                      <InputField label="热焰弹释放数" value={config.flare_release_count ?? 2} color="orange" small onChange={v => setConfig({ ...config, flare_release_count: parseInt(v) })} />
                    </div>
                  )}
                  <ToggleCheckbox checked={config.use_artillery || false} color="orange" small onChange={v => setConfig({ ...config, use_artillery: v })} label="航炮" />
                  {config.use_artillery && (
                    <div className="pl-1">
                      <InputField label="每步弹药消耗" value={config.cannon_ammo_per_step ?? 10} color="orange" small onChange={v => setConfig({ ...config, cannon_ammo_per_step: parseInt(v) })} />
                    </div>
                  )}
                  <ToggleCheckbox checked={config.use_path_action || false} color="orange" small onChange={v => setConfig({ ...config, use_path_action: v })} label="路径模式选择" />
                </>) : (
                  <p className="text-xs text-slate-500 py-2">当前任务无武器，无额外动作维度</p>
                )}
              </div>
            </DetailPanel>
          </div>
        </div>
      )}
    </div>
  )
}

// ============================================================
//                    手风琴分组组件
// ============================================================

const groupColorMap: Record<string, { bg: string; border: string; headerBg: string; text: string; badge: string }> = {
  blue:   { bg: 'bg-blue-500/10',   border: 'border-blue-500/30',   headerBg: 'hover:bg-blue-500/20',   text: 'text-blue-400',   badge: 'bg-blue-500/20 text-blue-400' },
  orange: { bg: 'bg-orange-500/10', border: 'border-orange-500/30', headerBg: 'hover:bg-orange-500/20', text: 'text-orange-400', badge: 'bg-orange-500/20 text-orange-400' },
  pink:   { bg: 'bg-pink-500/10',   border: 'border-pink-500/30',   headerBg: 'hover:bg-pink-500/20',   text: 'text-pink-400',   badge: 'bg-pink-500/20 text-pink-400' },
  gray:   { bg: 'bg-slate-700/30',   border: 'border-slate-600',   headerBg: 'hover:bg-slate-700/50',   text: 'text-slate-300',   badge: 'bg-slate-600 text-slate-400' },
}

function AccordionGroup({ id, title, icon: Icon, color, counts, total, openId, setOpenId, children }: {
  id: string; title: string; icon: any; color: string
  counts: number; total: number
  openId: string | null; setOpenId: (id: string | null) => void
  children: React.ReactNode
}) {
  const isOpen = openId === id
  const c = groupColorMap[color] || groupColorMap.gray
  return (
    <div className={`rounded-xl border ${c.border} overflow-hidden transition-all duration-200 ${isOpen ? c.bg : 'bg-slate-800/50'}`}>
      <button onClick={() => setOpenId(isOpen ? null : id)}
        className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors ${c.headerBg}`}>
        <Icon className={`w-4 h-4 ${c.text}`} />
        <span className={`text-sm font-semibold ${c.text} flex-1`}>{title}</span>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.badge}`}>{counts}/{total}</span>
        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>
      {isOpen && <div className="px-4 pb-4 space-y-2">{children}</div>}
    </div>
  )
}

function FeatureRow({ label, sub, checked, onChange, children, experimental }: {
  label: string; sub: string; checked: boolean; onChange: (v: boolean) => void
  children?: React.ReactNode; experimental?: boolean
}) {
  return (
    <div className={`rounded-lg border transition-all ${checked ? 'border-slate-600 bg-slate-800/80' : 'border-transparent bg-slate-800/40'}`}>
      <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-slate-700/50 rounded-lg transition-colors">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
          className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-cyan-600 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-300">{label}</span>
            {experimental && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 font-medium">INIT_ONLY</span>}
          </div>
          <p className="text-[10px] text-slate-500 leading-tight">{sub}</p>
        </div>
        {checked && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />}
      </label>
      {checked && children && <div className="px-3 pb-3 pt-1">{children}</div>}
    </div>
  )
}

function CollapsibleSection({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3 border-t border-slate-700 pt-2">
      <button onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 font-medium cursor-pointer mb-2">
        <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        {title}
      </button>
      {open && <div className="pl-1">{children}</div>}
    </div>
  )
}
