/**
 * 行为树可视化编辑器
 * 支持从零构建自定义行为树，覆盖全部 58 种节点类型
 */
import { useState, useCallback, useMemo } from 'react'
import {
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Copy,
  Info,
  Search,
} from 'lucide-react'
import { type BehaviorTreeNode } from '@/services/tacticsService'

// ============================================================
//                    节点参数定义类型
// ============================================================

interface ParamDef {
  key: string
  label: string
  type: 'number' | 'string' | 'boolean' | 'select'
  default: any
  options?: { value: string; label: string }[]
  min?: number
  max?: number
  step?: number
  hint?: string
}

interface NodeTypeMeta {
  name: string
  label: string
  category: 'composite' | 'decorator' | 'condition' | 'action'
  description: string
  params: ParamDef[]
}

// ============================================================
//           NODE_TYPE_REGISTRY — 58 种节点完整定义
// ============================================================

const NODE_TYPE_REGISTRY: NodeTypeMeta[] = [
  // ==================== 复合节点 ====================
  { name: 'Sequence', label: '顺序执行', category: 'composite', description: '依次执行所有子节点，全部成功才成功', params: [] },
  { name: 'Selector', label: '选择执行', category: 'composite', description: '依次尝试子节点，有一个成功就成功', params: [] },
  { name: 'Parallel', label: '并行执行', category: 'composite', description: '同时执行所有子节点', params: [
    { key: 'success_threshold', label: '成功阈值', type: 'number', default: 1, min: 1, max: 20, step: 1, hint: '需要多少个子节点成功' },
  ]},
  { name: 'PrioritySelector', label: '优先选择', category: 'composite', description: '按优先级排序后选择执行', params: [] },

  // ==================== 装饰器节点 ====================
  { name: 'Inverter', label: '取反', category: 'decorator', description: '反转子节点结果：成功→失败，失败→成功', params: [] },
  { name: 'Repeat', label: '重复', category: 'decorator', description: '重复执行子节点指定次数', params: [
    { key: 'times', label: '重复次数', type: 'number', default: -1, min: -1, max: 9999, step: 1, hint: '-1 表示无限循环' },
  ]},
  { name: 'Timeout', label: '超时', category: 'decorator', description: '限制子节点执行时间', params: [
    { key: 'timeout_ticks', label: '超时步数', type: 'number', default: 100, min: 1, max: 9999, step: 10 },
  ]},
  { name: 'Condition', label: '条件守卫', category: 'decorator', description: '条件满足时才执行子节点', params: [
    { key: 'condition_key', label: '条件键名', type: 'string', default: '', hint: '上下文中的键名' },
    { key: 'expected', label: '期望值', type: 'boolean', default: true },
  ]},
  { name: 'ReactiveCondition', label: '响应式条件', category: 'decorator', description: '持续监控条件，不满足时中断子节点', params: [
    { key: 'condition_key', label: '条件键名', type: 'string', default: '' },
    { key: 'expected', label: '期望值', type: 'boolean', default: true },
    { key: 'abort_on_false', label: '不满足时中止', type: 'boolean', default: true },
  ]},

  // ==================== 条件节点 — 威胁与距离 ====================
  { name: 'ThreatLevelCondition', label: '威胁等级', category: 'condition', description: '检查威胁等级是否在范围内', params: [
    { key: 'min_level', label: '最低等级', type: 'number', default: 0, min: 0, max: 5, step: 1 },
    { key: 'max_level', label: '最高等级', type: 'number', default: 4, min: 0, max: 5, step: 1 },
  ]},
  { name: 'DistanceCondition', label: '距离条件', category: 'condition', description: '检查目标距离是否在范围内', params: [
    { key: 'min_distance', label: '最小距离(m)', type: 'number', default: 0, min: 0, max: 200000, step: 1000 },
    { key: 'max_distance', label: '最大距离(m)', type: 'number', default: 100000, min: 0, max: 200000, step: 1000 },
  ]},
  { name: 'ThreatEnvelopeCondition', label: '威胁包络', category: 'condition', description: '检查是否在威胁包络内/外', params: [
    { key: 'check_inside', label: '检查在包络内', type: 'boolean', default: true },
    { key: 'max_depth', label: '最大深度', type: 'number', default: 1.0, min: 0, max: 5, step: 0.1 },
  ]},
  { name: 'ThreatProximityCondition', label: '威胁距离', category: 'condition', description: '检查最近威胁距离', params: [
    { key: 'danger_distance', label: '危险距离(m)', type: 'number', default: 10000, min: 0, max: 100000, step: 1000 },
    { key: 'critical_distance', label: '紧急距离(m)', type: 'number', default: 5000, min: 0, max: 100000, step: 1000 },
  ]},

  // ==================== 条件节点 — 武器与传感器 ====================
  { name: 'MissileCondition', label: '导弹数量', category: 'condition', description: '检查是否有足够导弹', params: [
    { key: 'min_count', label: '最少数量', type: 'number', default: 1, min: 0, max: 20, step: 1 },
    { key: 'missile_type', label: '导弹类型', type: 'select', default: '', options: [
      { value: '', label: '任意类型' },
      { value: 'IR', label: '红外 (IR)' },
      { value: 'SARH', label: '半主动雷达 (SARH)' },
      { value: 'ARH', label: '主动雷达 (ARH)' },
    ]},
  ]},
  { name: 'RadarLockCondition', label: '雷达锁定', category: 'condition', description: '检查雷达是否已锁定目标', params: [] },
  { name: 'MissileWarningCondition', label: '导弹告警', category: 'condition', description: '检查是否有导弹来袭告警', params: [] },
  { name: 'WeaponAdvantageCondition', label: '武器优势', category: 'condition', description: '检查导弹数量优势', params: [
    { key: 'min_missile_advantage', label: '最小导弹优势', type: 'number', default: 0, min: -10, max: 10, step: 1 },
  ]},

  // ==================== 条件节点 — 状态检查 ====================
  { name: 'FuelCondition', label: '燃油检查', category: 'condition', description: '检查燃油是否充足', params: [
    { key: 'min_fuel', label: '最低燃油比例', type: 'number', default: 0.2, min: 0, max: 1, step: 0.05 },
  ]},
  { name: 'AliveCondition', label: '存活检查', category: 'condition', description: '检查是否存活', params: [] },
  { name: 'HasWingmanCondition', label: '僚机检查', category: 'condition', description: '检查是否有存活僚机', params: [] },
  { name: 'WingmanThreatCondition', label: '僚机受威胁', category: 'condition', description: '检查僚机是否受到威胁', params: [
    { key: 'min_threat_level', label: '最低威胁等级', type: 'number', default: 2, min: 0, max: 5, step: 1 },
  ]},

  // ==================== 条件节点 — 能量与位置 ====================
  { name: 'EnergyStateCondition', label: '能量状态', category: 'condition', description: '检查能量优势和速度', params: [
    { key: 'min_energy_advantage', label: '最小能量优势', type: 'number', default: -1000, min: -10000, max: 10000, step: 100 },
    { key: 'min_speed_mach', label: '最低马赫数', type: 'number', default: 0, min: 0, max: 3, step: 0.1 },
  ]},
  { name: 'EnergyAdvantageCondition', label: '能量优势', category: 'condition', description: '检查相对能量优势', params: [
    { key: 'min_advantage', label: '最小优势', type: 'number', default: 0, min: -10000, max: 10000, step: 100 },
  ]},
  { name: 'PositionAdvantageCondition', label: '位置优势', category: 'condition', description: '检查综合位置优势', params: [
    { key: 'min_advantage', label: '最小优势', type: 'number', default: 0, min: -10, max: 10, step: 0.1 },
  ]},
  { name: 'AltitudeCondition', label: '高度条件', category: 'condition', description: '检查飞行高度范围', params: [
    { key: 'min_altitude', label: '最低高度(m)', type: 'number', default: 0, min: 0, max: 25000, step: 500 },
    { key: 'max_altitude', label: '最高高度(m)', type: 'number', default: 25000, min: 0, max: 25000, step: 500 },
  ]},
  { name: 'SpeedCondition', label: '速度条件', category: 'condition', description: '检查飞行速度范围', params: [
    { key: 'min_speed', label: '最低速度(m/s)', type: 'number', default: 0, min: 0, max: 1000, step: 10 },
    { key: 'max_speed', label: '最高速度(m/s)', type: 'number', default: 1000, min: 0, max: 1000, step: 10 },
  ]},
  { name: 'AspectAngleCondition', label: '方位角条件', category: 'condition', description: '检查目标方位角', params: [
    { key: 'min_angle', label: '最小角度(°)', type: 'number', default: 0, min: 0, max: 180, step: 5 },
    { key: 'max_angle', label: '最大角度(°)', type: 'number', default: 180, min: 0, max: 180, step: 5 },
  ]},

  // ==================== 条件节点 — 战术判断 ====================
  { name: 'DisengageCondition', label: '脱离条件', category: 'condition', description: '检查是否应脱离战斗', params: [
    { key: 'fuel_threshold', label: '燃油阈值', type: 'number', default: 0.2, min: 0, max: 1, step: 0.05 },
    { key: 'missile_threshold', label: '导弹阈值', type: 'number', default: 0, min: 0, max: 10, step: 1 },
    { key: 'threat_threshold', label: '威胁阈值', type: 'number', default: 3, min: 0, max: 5, step: 1 },
  ]},
  { name: 'NumericalSuperiority', label: '数量优势', category: 'condition', description: '检查己方数量优势比', params: [
    { key: 'min_ratio', label: '最小比例', type: 'number', default: 1.0, min: 0.1, max: 10, step: 0.1 },
  ]},

  // ==================== 条件节点 — 工具 ====================
  { name: 'AlwaysSuccess', label: '始终成功', category: 'condition', description: '始终返回成功（占位/测试）', params: [] },
  { name: 'AlwaysFailure', label: '始终失败', category: 'condition', description: '始终返回失败（占位/测试）', params: [] },

  // ==================== 动作节点 — 武器 ====================
  { name: 'LaunchMissileAction', label: '发射导弹', category: 'action', description: '向目标发射导弹', params: [
    { key: 'missile_type', label: '导弹类型', type: 'select', default: '', options: [
      { value: '', label: '自动选择' },
      { value: 'IR', label: '红外 (IR)' },
      { value: 'SARH', label: '半主动雷达 (SARH)' },
      { value: 'ARH', label: '主动雷达 (ARH)' },
    ]},
    { key: 'min_range', label: '最小射程(m)', type: 'number', default: 1000, min: 0, max: 100000, step: 500 },
    { key: 'max_range', label: '最大射程(m)', type: 'number', default: 50000, min: 0, max: 200000, step: 1000 },
  ]},
  { name: 'ReleaseCountermeasureAction', label: '释放干扰', category: 'action', description: '释放箔条/热焰弹', params: [
    { key: 'cm_type', label: '干扰类型', type: 'select', default: 'auto', options: [
      { value: 'auto', label: '自动' },
      { value: 'chaff', label: '箔条' },
      { value: 'flare', label: '热焰弹' },
    ]},
    { key: 'count', label: '释放数量', type: 'number', default: 1, min: 1, max: 10, step: 1 },
  ]},

  // ==================== 动作节点 — 传感器 ====================
  { name: 'RadarModeAction', label: '雷达模式', category: 'action', description: '切换雷达工作模式', params: [
    { key: 'mode', label: '模式', type: 'select', default: 'SEARCH', options: [
      { value: 'SEARCH', label: '搜索' },
      { value: 'TWS', label: '边扫描边跟踪' },
      { value: 'STT', label: '单目标跟踪' },
      { value: 'ACM', label: '近距格斗' },
    ]},
  ]},

  // ==================== 动作节点 — 编队与通信 ====================
  { name: 'FormationAction', label: '编队指令', category: 'action', description: '设置编队类型', params: [
    { key: 'formation_type', label: '编队类型', type: 'select', default: 'line_abreast', options: [
      { value: 'line_abreast', label: '横列' },
      { value: 'echelon', label: '梯形' },
      { value: 'trail', label: '纵列' },
      { value: 'spread', label: '散开' },
      { value: 'wedge', label: '楔形' },
    ]},
    { key: 'spacing', label: '间距(m)', type: 'number', default: 2000, min: 500, max: 10000, step: 500 },
  ]},
  { name: 'CommunicateAction', label: '发送通信', category: 'action', description: '向队友发送消息', params: [
    { key: 'message_type', label: '消息类型', type: 'select', default: 'SITUATION_UPDATE', options: [
      { value: 'SITUATION_UPDATE', label: '态势更新' },
      { value: 'TARGET_ASSIGNED', label: '目标分配' },
      { value: 'LAUNCH_NOTIFY', label: '发射通知' },
      { value: 'TARGET_HANDOFF', label: '目标移交' },
      { value: 'SUPPORT_REQUEST', label: '请求支援' },
      { value: 'FORMATION_CHANGE', label: '编队变更' },
    ]},
    { key: 'priority', label: '优先级', type: 'select', default: 'NORMAL', options: [
      { value: 'LOW', label: '低' },
      { value: 'NORMAL', label: '普通' },
      { value: 'HIGH', label: '高' },
      { value: 'CRITICAL', label: '紧急' },
    ]},
  ]},

  // ==================== 动作节点 — 导航 ====================
  { name: 'SetMissionWaypointAction', label: '设置航点', category: 'action', description: '设置任务航点', params: [
    { key: 'mode', label: '航点模式', type: 'select', default: 'target', options: [
      { value: 'target', label: '目标位置' },
      { value: 'absolute', label: '绝对坐标' },
      { value: 'relative', label: '相对偏移' },
    ]},
  ]},

  // ==================== 动作节点 — 基础机动 ====================
  { name: 'ManeuverAction', label: '通用机动', category: 'action', description: '执行通用机动动作', params: [
    { key: 'maneuver_type', label: '机动类型', type: 'select', default: 'intercept', options: [
      { value: 'intercept', label: '拦截' },
      { value: 'approach_optimal', label: '最优接近' },
      { value: 'disengage', label: '脱离' },
      { value: 'break_turn', label: '急转' },
      { value: 'hold', label: '保持' },
    ]},
    { key: 'max_ticks', label: '最大步数', type: 'number', default: 100, min: 1, max: 9999, step: 10 },
  ]},
  { name: 'AdaptiveManeuverAction', label: '自适应机动', category: 'action', description: '根据态势自动选择机动方式', params: [
    { key: 'base_maneuver_type', label: '基础类型', type: 'select', default: 'intercept', options: [
      { value: 'intercept', label: '拦截' },
      { value: 'approach_optimal', label: '最优接近' },
      { value: 'disengage', label: '脱离' },
    ]},
  ]},

  // ==================== 动作节点 — 战术机动 ====================
  { name: 'HighYoYoAction', label: '高溜溜', category: 'action', description: '爬升后俯冲获取能量优势', params: [
    { key: 'climb_angle', label: '爬升角(°)', type: 'number', default: 30, min: 10, max: 60, step: 5 },
    { key: 'duration_ticks', label: '持续步数', type: 'number', default: 50, min: 10, max: 200, step: 10 },
  ]},
  { name: 'LowYoYoAction', label: '低溜溜', category: 'action', description: '俯冲后拉起追击目标', params: [
    { key: 'dive_angle', label: '俯冲角(°)', type: 'number', default: 20, min: 5, max: 45, step: 5 },
    { key: 'duration_ticks', label: '持续步数', type: 'number', default: 40, min: 10, max: 200, step: 10 },
  ]},
  { name: 'BarrelRollAction', label: '滚桶', category: 'action', description: '螺旋接近目标', params: [
    { key: 'roll_direction', label: '滚转方向', type: 'select', default: 'right', options: [
      { value: 'right', label: '右滚' },
      { value: 'left', label: '左滚' },
    ]},
    { key: 'duration_ticks', label: '持续步数', type: 'number', default: 60, min: 10, max: 200, step: 10 },
  ]},
  { name: 'BeamManeuverAction', label: '横向机动', category: 'action', description: '侧向规避雷达跟踪', params: [
    { key: 'beam_direction', label: '方向', type: 'select', default: 'auto', options: [
      { value: 'auto', label: '自动' },
      { value: 'left', label: '左' },
      { value: 'right', label: '右' },
    ]},
    { key: 'turn_rate', label: '转弯率(°/s)', type: 'number', default: 6, min: 1, max: 20, step: 1 },
  ]},
  { name: 'NotchManeuverAction', label: '缺口机动', category: 'action', description: '下降高度躲避雷达', params: [
    { key: 'descent_rate', label: '下降率(m/s)', type: 'number', default: 30, min: 5, max: 100, step: 5 },
    { key: 'target_altitude', label: '目标高度(m)', type: 'number', default: 500, min: 50, max: 5000, step: 50 },
  ]},
  { name: 'ChaffBreakAction', label: '箔条脱离', category: 'action', description: '释放箔条配合急转', params: [
    { key: 'break_direction', label: '脱离方向', type: 'select', default: 'auto', options: [
      { value: 'auto', label: '自动' },
      { value: 'left', label: '左' },
      { value: 'right', label: '右' },
    ]},
    { key: 'chaff_count', label: '箔条数量', type: 'number', default: 2, min: 1, max: 10, step: 1 },
  ]},
  { name: 'SandwichAttackAction', label: '三明治攻击', category: 'action', description: '协同夹击目标', params: [] },
  { name: 'TacticalRetreatAction', label: '战术撤退', category: 'action', description: '有序脱离战斗', params: [
    { key: 'min_distance', label: '撤退距离(m)', type: 'number', default: 20000, min: 5000, max: 100000, step: 5000 },
  ]},

  // ==================== 动作节点 — 协同作战 ====================
  { name: 'CoordinatedAttackAction', label: '协同攻击', category: 'action', description: '多机协同攻击', params: [
    { key: 'attack_timing', label: '攻击时机', type: 'select', default: 'simultaneous', options: [
      { value: 'simultaneous', label: '同时攻击' },
      { value: 'staggered', label: '错时攻击' },
    ]},
    { key: 'spacing', label: '攻击间隔(s)', type: 'number', default: 3, min: 1, max: 30, step: 1 },
  ]},
  { name: 'WingmanSupportAction', label: '僚机支援', category: 'action', description: '僚机配合长机', params: [
    { key: 'support_type', label: '支援方式', type: 'select', default: 'cover', options: [
      { value: 'cover', label: '掩护' },
      { value: 'attack', label: '侧翼攻击' },
      { value: 'decoy', label: '诱饵' },
    ]},
    { key: 'offset_distance', label: '偏移距离(m)', type: 'number', default: 2000, min: 500, max: 10000, step: 500 },
  ]},
  { name: 'PincerMovementAction', label: '钳形攻击', category: 'action', description: '两翼包抄', params: [
    { key: 'pincer_side', label: '包抄方向', type: 'select', default: 'auto', options: [
      { value: 'auto', label: '自动' },
      { value: 'left', label: '左翼' },
      { value: 'right', label: '右翼' },
    ]},
    { key: 'approach_angle', label: '包抄角(°)', type: 'number', default: 60, min: 20, max: 120, step: 10 },
  ]},
  { name: 'DefensiveSplitAction', label: '防御分离', category: 'action', description: '紧急分散规避', params: [
    { key: 'split_angle', label: '分离角(°)', type: 'number', default: 90, min: 30, max: 180, step: 10 },
    { key: 'split_altitude', label: '高度差(m)', type: 'number', default: 1000, min: 200, max: 5000, step: 200 },
  ]},
  { name: 'TargetHandoffAction', label: '目标移交', category: 'action', description: '将目标交给队友', params: [
    { key: 'handoff_reason', label: '移交原因', type: 'select', default: 'low_ammo', options: [
      { value: 'low_ammo', label: '弹药不足' },
      { value: 'low_fuel', label: '燃油不足' },
      { value: 'better_position', label: '队友位置更好' },
      { value: 'damage', label: '受损' },
    ]},
  ]},
  { name: 'BaitAndSwitchAction', label: '诱饵战术', category: 'action', description: '一方诱敌一方偷袭', params: [
    { key: 'role', label: '角色', type: 'select', default: 'bait', options: [
      { value: 'bait', label: '诱饵' },
      { value: 'striker', label: '偷袭者' },
    ]},
    { key: 'switch_distance', label: '切换距离(m)', type: 'number', default: 10000, min: 3000, max: 50000, step: 1000 },
  ]},
  { name: 'CombatSpreadAction', label: '战斗散开', category: 'action', description: '进入战斗队形', params: [
    { key: 'spread_distance', label: '散开距离(m)', type: 'number', default: 3000, min: 1000, max: 10000, step: 500 },
    { key: 'spread_type', label: '队形类型', type: 'select', default: 'line_abreast', options: [
      { value: 'line_abreast', label: '横列' },
      { value: 'echelon', label: '梯形' },
      { value: 'trail', label: '纵列' },
    ]},
  ]},

  // ==================== 动作节点 — 侦察与脱离 ====================
  { name: 'ReconnaissanceAction', label: '侦察', category: 'action', description: '执行侦察巡逻', params: [
    { key: 'scan_mode', label: '扫描模式', type: 'select', default: 'wide', options: [
      { value: 'wide', label: '广域扫描' },
      { value: 'focused', label: '定向扫描' },
    ]},
  ]},
  { name: 'DisengageAction', label: '脱离', category: 'action', description: '脱离战斗区域', params: [
    { key: 'direction', label: '脱离方向', type: 'select', default: 'away', options: [
      { value: 'away', label: '远离威胁' },
      { value: 'home', label: '返回基地' },
    ]},
  ]},

  // ==================== 动作节点 — 工具 ====================
  { name: 'WaitAction', label: '等待', category: 'action', description: '等待指定步数', params: [
    { key: 'wait_ticks', label: '等待步数', type: 'number', default: 10, min: 1, max: 9999, step: 5 },
  ]},
  { name: 'LogAction', label: '日志', category: 'action', description: '输出调试日志', params: [
    { key: 'message', label: '消息内容', type: 'string', default: '' },
    { key: 'log_level', label: '日志级别', type: 'select', default: 'info', options: [
      { value: 'debug', label: 'Debug' },
      { value: 'info', label: 'Info' },
      { value: 'warning', label: 'Warning' },
    ]},
  ]},
]

// 按分类分组
const NODE_CATEGORIES = [
  { key: 'composite' as const, label: '复合节点', color: 'text-blue-600' },
  { key: 'decorator' as const, label: '装饰器节点', color: 'text-cyan-600' },
  { key: 'condition' as const, label: '条件节点', color: 'text-green-600' },
  { key: 'action' as const, label: '动作节点', color: 'text-red-600' },
]

const CATEGORY_COLORS: Record<string, { bg: string; border: string; text: string; badge: string }> = {
  composite: { bg: 'bg-blue-50', border: 'border-blue-200', text: 'text-blue-700', badge: 'bg-blue-100 text-blue-700' },
  decorator: { bg: 'bg-cyan-50', border: 'border-cyan-200', text: 'text-cyan-700', badge: 'bg-cyan-100 text-cyan-700' },
  condition: { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', badge: 'bg-green-100 text-green-700' },
  action: { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', badge: 'bg-red-100 text-red-700' },
}

function getNodeMeta(typeName: string): NodeTypeMeta | undefined {
  return NODE_TYPE_REGISTRY.find(n => n.name === typeName)
}

// ============================================================
//                  唯一 ID 生成
// ============================================================

let _idCounter = 0
function genId(): string {
  return `node_${Date.now()}_${++_idCounter}`
}

/**
 * 将注册名映射为 BehaviorTreeView 支持的 type 值。
 * BehaviorTreeView 支持: sequence | selector | parallel | condition | action | decorator
 */
function registryNameToBtType(typeName: string, category: string): BehaviorTreeNode['type'] {
  const lower = typeName.toLowerCase()
  if (lower === 'selector' || lower === 'priorityselector') return 'selector'
  if (lower === 'parallel') return 'parallel'
  if (category === 'composite') return 'sequence'
  if (category === 'decorator') return 'decorator'
  if (category === 'condition') return 'condition'
  return 'action'
}

function createDefaultNode(typeName: string): BehaviorTreeNode {
  const meta = getNodeMeta(typeName)
  const params: Record<string, any> = {}
  if (meta) {
    for (const p of meta.params) {
      if (p.default !== '' && p.default !== undefined) {
        params[p.key] = p.default
      }
    }
  }
  const category = meta?.category || 'action'
  return {
    id: genId(),
    // type 精确映射，用于 BehaviorTreeView 渲染正确的颜色和标签
    type: registryNameToBtType(typeName, category),
    // name 存储 NodeRegistry 注册名，后端 _normalize_bt_node 会将 name → type
    name: typeName,
    parameters: Object.keys(params).length > 0 ? params : undefined,
    children: (category === 'composite') ? [] : undefined,
  }
}

// ============================================================
//                    NodeParamsForm
// ============================================================

function NodeParamsForm({
  params,
  values,
  onChange,
}: {
  params: ParamDef[]
  values: Record<string, any>
  onChange: (key: string, value: any) => void
}) {
  if (params.length === 0) return null

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">
      {params.map(p => (
        <div key={p.key} className="flex flex-col gap-0.5">
          <label className="text-[11px] font-medium text-gray-500">{p.label}</label>
          {p.type === 'number' && (
            <input
              type="number"
              value={values[p.key] ?? p.default}
              onChange={e => onChange(p.key, Number(e.target.value))}
              min={p.min}
              max={p.max}
              step={p.step}
              className="w-full px-2 py-1 text-xs border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
            />
          )}
          {p.type === 'string' && (
            <input
              type="text"
              value={values[p.key] ?? p.default}
              onChange={e => onChange(p.key, e.target.value)}
              placeholder={p.hint}
              className="w-full px-2 py-1 text-xs border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400"
            />
          )}
          {p.type === 'boolean' && (
            <button
              type="button"
              onClick={() => onChange(p.key, !(values[p.key] ?? p.default))}
              className={`w-10 h-5 rounded-full transition-colors ${(values[p.key] ?? p.default) ? 'bg-blue-500' : 'bg-gray-300'}`}
            >
              <span className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${(values[p.key] ?? p.default) ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          )}
          {p.type === 'select' && (
            <select
              value={values[p.key] ?? p.default}
              onChange={e => onChange(p.key, e.target.value)}
              className="w-full px-2 py-1 text-xs border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400 focus:border-blue-400 bg-white"
            >
              {p.options?.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}
          {p.hint && p.type !== 'string' && (
            <span className="text-[10px] text-gray-400">{p.hint}</span>
          )}
        </div>
      ))}
    </div>
  )
}

// ============================================================
//                   NodeTypeSelector
// ============================================================

// 工具/调试节点，默认折叠在"更多"中
const UTILITY_NODES = new Set(['AlwaysSuccess', 'AlwaysFailure', 'WaitAction', 'LogAction'])

/**
 * 根据上下文过滤可选节点类型：
 * - contextHint='root'    → 只显示复合节点（根节点必须是复合节点）
 * - contextHint='child'   → 显示全部
 * - contextHint='only'    → 装饰器的唯一子节点，显示全部
 */
type ContextHint = 'root' | 'child' | 'only' | 'any'

function NodeTypeSelector({
  value,
  onChange,
  contextHint = 'any',
}: {
  value: string
  onChange: (typeName: string) => void
  contextHint?: ContextHint
}) {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [showUtility, setShowUtility] = useState(false)

  const filtered = useMemo(() => {
    const term = search.toLowerCase()
    return NODE_TYPE_REGISTRY.filter(n => {
      // 根节点只能选复合节点
      if (contextHint === 'root' && n.category !== 'composite') return false
      // 工具节点默认隐藏（搜索时除外）
      if (!showUtility && !term && UTILITY_NODES.has(n.name)) return false
      if (!term) return true
      return n.label.toLowerCase().includes(term) ||
             n.name.toLowerCase().includes(term) ||
             n.description.toLowerCase().includes(term)
    })
  }, [search, contextHint, showUtility])

  const selected = getNodeMeta(value)

  // 对分类排序：根据 contextHint 调整优先显示
  const orderedCategories = useMemo(() => {
    if (contextHint === 'root') {
      return NODE_CATEGORIES.filter(c => c.key === 'composite')
    }
    return NODE_CATEGORIES
  }, [contextHint])

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs border border-gray-200 rounded-lg hover:border-gray-300 bg-white transition-colors"
      >
        <span className={selected ? 'text-gray-800 font-medium' : 'text-gray-400'}>
          {selected ? selected.label : '选择节点类型...'}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setSearch(''); setShowUtility(false) }} />
          <div className="absolute left-0 top-full mt-1 z-50 w-72 max-h-80 bg-white rounded-xl border border-gray-200 shadow-xl overflow-hidden">
            {/* 搜索栏 */}
            <div className="p-2 border-b border-gray-100">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="搜索节点类型..."
                  className="w-full pl-7 pr-2 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400"
                  autoFocus
                />
              </div>
            </div>

            {/* 节点列表 */}
            <div className="max-h-60 overflow-y-auto p-1">
              {orderedCategories.map(cat => {
                const items = filtered.filter(n => n.category === cat.key)
                if (items.length === 0) return null
                return (
                  <div key={cat.key} className="mb-0.5">
                    <div className={`px-2 py-1 text-[10px] font-bold tracking-wider ${cat.color} sticky top-0 bg-white z-10`}>
                      {cat.label}
                    </div>
                    {items.map(n => (
                      <button
                        key={n.name}
                        type="button"
                        onClick={() => { onChange(n.name); setOpen(false); setSearch(''); setShowUtility(false) }}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          value === n.name
                            ? 'bg-blue-50 text-blue-700'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span className="font-medium">{n.label}</span>
                        <span className="text-[10px] text-gray-400 ml-1.5">{n.description}</span>
                      </button>
                    ))}
                  </div>
                )
              })}

              {/* 工具节点折叠 */}
              {!search && contextHint !== 'root' && !showUtility && (
                <button
                  type="button"
                  onClick={() => setShowUtility(true)}
                  className="w-full text-center py-1.5 text-[10px] text-gray-400 hover:text-gray-600 transition-colors"
                >
                  显示工具/调试节点 ({UTILITY_NODES.size})
                </button>
              )}

              {filtered.length === 0 && (
                <div className="px-3 py-4 text-xs text-gray-400 text-center">无匹配节点</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================
//               AddChildPicker — 快速添加子节点
// ============================================================

const QUICK_ADD_ITEMS: { name: string; label: string; cat: string }[] = [
  { name: 'Sequence', label: '顺序', cat: '复合' },
  { name: 'Selector', label: '选择', cat: '复合' },
  { name: 'Parallel', label: '并行', cat: '复合' },
  { name: 'ThreatLevelCondition', label: '威胁等级', cat: '条件' },
  { name: 'DistanceCondition', label: '距离', cat: '条件' },
  { name: 'MissileCondition', label: '导弹数量', cat: '条件' },
  { name: 'MissileWarningCondition', label: '导弹告警', cat: '条件' },
  { name: 'RadarLockCondition', label: '雷达锁定', cat: '条件' },
  { name: 'FuelCondition', label: '燃油', cat: '条件' },
  { name: 'LaunchMissileAction', label: '发射导弹', cat: '动作' },
  { name: 'ManeuverAction', label: '通用机动', cat: '动作' },
  { name: 'RadarModeAction', label: '雷达模式', cat: '动作' },
  { name: 'ReleaseCountermeasureAction', label: '释放干扰', cat: '动作' },
  { name: 'CommunicateAction', label: '发送通信', cat: '动作' },
]

function AddChildPicker({ onAdd }: { onAdd: (typeName: string) => void }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<'quick' | 'all'>('quick')

  const allFiltered = useMemo(() => {
    if (tab !== 'all') return []
    const term = search.toLowerCase()
    return NODE_TYPE_REGISTRY.filter(n => {
      if (!term) return !UTILITY_NODES.has(n.name)
      return n.label.toLowerCase().includes(term) ||
             n.name.toLowerCase().includes(term)
    })
  }, [search, tab])

  const handleSelect = (name: string) => {
    onAdd(name)
    setOpen(false)
    setSearch('')
    setTab('quick')
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
      >
        <Plus className="w-3 h-3" /> 添加子节点
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => { setOpen(false); setSearch(''); setTab('quick') }} />
          <div className="absolute right-0 top-full mt-1 z-50 w-64 bg-white rounded-xl border border-gray-200 shadow-xl overflow-hidden">
            {/* 标签切换 */}
            <div className="flex border-b border-gray-100">
              <button
                type="button"
                onClick={() => setTab('quick')}
                className={`flex-1 px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  tab === 'quick' ? 'text-blue-600 border-b-2 border-blue-500' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                常用节点
              </button>
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`flex-1 px-3 py-1.5 text-[11px] font-medium transition-colors ${
                  tab === 'all' ? 'text-blue-600 border-b-2 border-blue-500' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                全部 ({NODE_TYPE_REGISTRY.length})
              </button>
            </div>

            {/* 常用节点 */}
            {tab === 'quick' && (
              <div className="max-h-56 overflow-y-auto p-1">
                {QUICK_ADD_ITEMS.map(item => (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => handleSelect(item.name)}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-between"
                  >
                    <span className="font-medium">{item.label}</span>
                    <span className={`text-[9px] px-1 py-0.5 rounded ${
                      CATEGORY_COLORS[getNodeMeta(item.name)?.category || 'action']?.badge || ''
                    }`}>{item.cat}</span>
                  </button>
                ))}
              </div>
            )}

            {/* 全部节点 */}
            {tab === 'all' && (
              <>
                <div className="p-1.5 border-b border-gray-100">
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-gray-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="搜索..."
                      className="w-full pl-6 pr-2 py-1 text-[11px] border border-gray-200 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-400"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto p-1">
                  {NODE_CATEGORIES.map(cat => {
                    const items = allFiltered.filter(n => n.category === cat.key)
                    if (items.length === 0) return null
                    return (
                      <div key={cat.key} className="mb-0.5">
                        <div className={`px-2 py-0.5 text-[9px] font-bold tracking-wider ${cat.color} sticky top-0 bg-white`}>
                          {cat.label}
                        </div>
                        {items.map(n => (
                          <button
                            key={n.name}
                            type="button"
                            onClick={() => handleSelect(n.name)}
                            className="w-full text-left px-2.5 py-1 rounded-lg text-xs text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            <span className="font-medium">{n.label}</span>
                            <span className="text-[10px] text-gray-400 ml-1">{n.description}</span>
                          </button>
                        ))}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

// ============================================================
//                   TreeNodeEditor (递归)
// ============================================================

interface TreeNodeEditorProps {
  node: BehaviorTreeNode
  depth: number
  index: number
  siblingCount: number
  onUpdate: (node: BehaviorTreeNode) => void
  onDelete: () => void
  onMoveUp?: () => void
  onMoveDown?: () => void
  onDuplicate?: () => void
}

function TreeNodeEditor({
  node,
  depth,
  index,
  siblingCount,
  onUpdate,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDuplicate,
}: TreeNodeEditorProps) {
  const [expanded, setExpanded] = useState(depth < 2)
  const meta = getNodeMeta(node.name) || getNodeMeta(node.type)
  const category = meta?.category || 'action'
  const colors = CATEGORY_COLORS[category] || CATEGORY_COLORS.action
  const hasChildren = category === 'composite' || category === 'decorator'
  const children = node.children || []

  // 切换节点类型
  const handleTypeChange = useCallback((typeName: string) => {
    const newNode = createDefaultNode(typeName)
    newNode.id = node.id
    // 保留子节点（如果新节点也是复合/装饰器类型）
    const newMeta = getNodeMeta(typeName)
    if (newMeta?.category === 'composite') {
      newNode.children = node.children || []
    } else if (newMeta?.category === 'decorator') {
      newNode.children = (node.children || []).slice(0, 1)
    }
    onUpdate(newNode)
  }, [node, onUpdate])

  // 更新参数
  const handleParamChange = useCallback((key: string, value: any) => {
    const params = { ...(node.parameters || {}) }
    if (value === undefined) {
      delete params[key]
    } else {
      params[key] = value
    }
    onUpdate({ ...node, parameters: Object.keys(params).length > 0 ? params : undefined })
  }, [node, onUpdate])

  // 子节点操作
  const addChild = useCallback((typeName: string) => {
    const child = createDefaultNode(typeName)
    onUpdate({ ...node, children: [...(node.children || []), child] })
  }, [node, onUpdate])

  const updateChild = useCallback((idx: number, child: BehaviorTreeNode) => {
    const newChildren = [...(node.children || [])]
    newChildren[idx] = child
    onUpdate({ ...node, children: newChildren })
  }, [node, onUpdate])

  const deleteChild = useCallback((idx: number) => {
    const newChildren = [...(node.children || [])]
    newChildren.splice(idx, 1)
    onUpdate({ ...node, children: newChildren })
  }, [node, onUpdate])

  const moveChild = useCallback((idx: number, dir: -1 | 1) => {
    const newChildren = [...(node.children || [])]
    const target = idx + dir
    if (target < 0 || target >= newChildren.length) return
    ;[newChildren[idx], newChildren[target]] = [newChildren[target], newChildren[idx]]
    onUpdate({ ...node, children: newChildren })
  }, [node, onUpdate])

  const duplicateChild = useCallback((idx: number) => {
    const newChildren = [...(node.children || [])]
    const clone = JSON.parse(JSON.stringify(newChildren[idx]))
    // 为克隆的节点和所有子节点生成新 ID
    const reassignIds = (n: BehaviorTreeNode) => {
      n.id = genId()
      n.children?.forEach(reassignIds)
    }
    reassignIds(clone)
    newChildren.splice(idx + 1, 0, clone)
    onUpdate({ ...node, children: newChildren })
  }, [node, onUpdate])

  return (
    <div className={`rounded-xl border ${colors.border} ${colors.bg} transition-all`} style={{ marginLeft: depth > 0 ? 16 : 0 }}>
      {/* 节点头部 */}
      <div className="flex items-center gap-1.5 px-3 py-2">
        {/* 展开/收起 */}
        {hasChildren ? (
          <button type="button" onClick={() => setExpanded(!expanded)} className="p-0.5 hover:bg-white/60 rounded">
            {expanded ? <ChevronDown className="w-3.5 h-3.5 text-gray-500" /> : <ChevronRight className="w-3.5 h-3.5 text-gray-500" />}
          </button>
        ) : (
          <span className="w-4.5" />
        )}

        {/* 分类徽章 */}
        <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${colors.badge} uppercase`}>
          {category === 'composite' ? '复合' : category === 'decorator' ? '装饰' : category === 'condition' ? '条件' : '动作'}
        </span>

        {/* 节点类型选择器 */}
        <div className="flex-1 min-w-0">
          <NodeTypeSelector
            value={meta?.name || ''}
            onChange={handleTypeChange}
            contextHint={depth === 0 ? 'root' : 'child'}
          />
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center gap-0.5 flex-shrink-0">
          {onMoveUp && index > 0 && (
            <button type="button" onClick={onMoveUp} className="p-1 hover:bg-white/60 rounded text-gray-400 hover:text-gray-600" title="上移">
              <ArrowUp className="w-3 h-3" />
            </button>
          )}
          {onMoveDown && index < siblingCount - 1 && (
            <button type="button" onClick={onMoveDown} className="p-1 hover:bg-white/60 rounded text-gray-400 hover:text-gray-600" title="下移">
              <ArrowDown className="w-3 h-3" />
            </button>
          )}
          {onDuplicate && (
            <button type="button" onClick={onDuplicate} className="p-1 hover:bg-white/60 rounded text-gray-400 hover:text-gray-600" title="复制">
              <Copy className="w-3 h-3" />
            </button>
          )}
          <button type="button" onClick={onDelete} className="p-1 hover:bg-red-50 rounded text-gray-400 hover:text-red-500" title="删除">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* 展开内容 */}
      {expanded && (
        <div className="px-3 pb-3 space-y-2">
          {/* 节点说明 */}
          {meta && (
            <div className="flex items-start gap-1.5 text-[11px] text-gray-500">
              <Info className="w-3 h-3 mt-0.5 flex-shrink-0 text-gray-400" />
              <span>{meta.description}</span>
            </div>
          )}

          {/* 参数表单 */}
          {meta && meta.params.length > 0 && (
            <NodeParamsForm
              params={meta.params}
              values={node.parameters || {}}
              onChange={handleParamChange}
            />
          )}

          {/* 子节点区域 */}
          {hasChildren && (
            <div className="mt-2 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                  子节点 ({children.length})
                </span>
                {(category === 'composite' || (category === 'decorator' && children.length === 0)) && (
                  <AddChildPicker onAdd={addChild} />
                )}
              </div>
              {children.map((child, idx) => (
                <TreeNodeEditor
                  key={child.id}
                  node={child}
                  depth={depth + 1}
                  index={idx}
                  siblingCount={children.length}
                  onUpdate={(updated) => updateChild(idx, updated)}
                  onDelete={() => deleteChild(idx)}
                  onMoveUp={() => moveChild(idx, -1)}
                  onMoveDown={() => moveChild(idx, 1)}
                  onDuplicate={() => duplicateChild(idx)}
                />
              ))}
              {children.length === 0 && (
                <div className="text-center py-3 text-[11px] text-gray-400 border border-dashed border-gray-200 rounded-lg">
                  暂无子节点，点击上方"添加"按钮
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
//                 BehaviorTreeEditor (主组件)
// ============================================================

interface BehaviorTreeEditorProps {
  value: BehaviorTreeNode | null
  onChange: (tree: BehaviorTreeNode | null) => void
  className?: string
}

export function BehaviorTreeEditor({ value, onChange, className = '' }: BehaviorTreeEditorProps) {
  const handleCreateRoot = useCallback(() => {
    onChange(createDefaultNode('Sequence'))
  }, [onChange])

  const handleUpdateRoot = useCallback((node: BehaviorTreeNode) => {
    onChange(node)
  }, [onChange])

  const handleDeleteRoot = useCallback(() => {
    onChange(null)
  }, [onChange])

  // 统计节点数
  const nodeCount = useMemo(() => {
    if (!value) return 0
    let count = 0
    const walk = (n: BehaviorTreeNode) => { count++; n.children?.forEach(walk) }
    walk(value)
    return count
  }, [value])

  return (
    <div className={`space-y-3 ${className}`}>
      {/* 工具栏 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">
            {value ? `${nodeCount} 个节点` : '空行为树'}
          </span>
        </div>
        {value && (
          <button
            type="button"
            onClick={handleDeleteRoot}
            className="flex items-center gap-1 px-2 py-1 text-[11px] text-red-500 hover:bg-red-50 rounded-md transition-colors"
          >
            <Trash2 className="w-3 h-3" /> 清空
          </button>
        )}
      </div>

      {/* 编辑器内容 */}
      {value ? (
        <TreeNodeEditor
          node={value}
          depth={0}
          index={0}
          siblingCount={1}
          onUpdate={handleUpdateRoot}
          onDelete={handleDeleteRoot}
        />
      ) : (
        <button
          type="button"
          onClick={handleCreateRoot}
          className="w-full flex flex-col items-center gap-2 py-8 border-2 border-dashed border-gray-200 rounded-xl text-gray-400 hover:border-blue-300 hover:text-blue-500 transition-colors"
        >
          <Plus className="w-6 h-6" />
          <span className="text-sm font-medium">创建根节点</span>
          <span className="text-xs">点击开始构建行为树</span>
        </button>
      )}

      {/* 节点类型说明 */}
      <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
        {NODE_CATEGORIES.map(cat => (
          <span key={cat.key} className={`px-2 py-0.5 text-[10px] font-medium rounded ${CATEGORY_COLORS[cat.key].badge}`}>
            {cat.label}: {NODE_TYPE_REGISTRY.filter(n => n.category === cat.key).length}种
          </span>
        ))}
      </div>
    </div>
  )
}

export default BehaviorTreeEditor
