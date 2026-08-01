/**
 * Step 2: 仿真参数配置
 * 仿真设置、战场中心、武器参数（导弹发射条件）
 */
import { Settings, Target, Rocket } from 'lucide-react'
import { useEditor } from './EditorContext'
import { InputField } from './SharedWidgets'
import { MISSILE_MODEL_OPTIONS, isRadarGuidedMissileModel } from '@/types/scenarioConfig'

export default function StepSimConfig() {
  const { config, setConfig, needsMissileConfig, enableAdvancedFeatures } = useEditor()
  const toInt = (raw: string, fallback: number) => {
    const parsed = parseInt(raw, 10)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  const toFloat = (raw: string, fallback: number) => {
    const parsed = parseFloat(raw)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  const hasValidTiming = Number.isFinite(config.sim_freq)
    && config.sim_freq > 0
    && Number.isFinite(config.agent_interaction_steps)
    && Number.isFinite(config.max_steps)
  const episodeSeconds = hasValidTiming
    ? Math.round(config.max_steps * config.agent_interaction_steps / config.sim_freq)
    : 0
  const maxAttackAngle = config.max_attack_angle ?? 45
  const maxAttackDistance = config.max_attack_distance ?? 14000
  const minAttackInterval = config.min_attack_interval ?? 125
  const attackConfigHints: string[] = []
  if (Number.isFinite(maxAttackAngle) && (maxAttackAngle <= 0 || maxAttackAngle > 180)) {
    attackConfigHints.push('最大攻击角建议在 (0, 180] 范围内。')
  }
  if (Number.isFinite(maxAttackDistance) && maxAttackDistance <= 0) {
    attackConfigHints.push('最大攻击距离需要大于 0。')
  }
  if (Number.isFinite(minAttackInterval) && minAttackInterval < 0) {
    attackConfigHints.push('最小攻击间隔不能小于 0。')
  } else if (Number.isFinite(minAttackInterval) && minAttackInterval < 10) {
    attackConfigHints.push('最小攻击间隔过小，可能导致连续发射。')
  }
  const selectedDefaultMissileModel = (config.default_missile_model || 'AIM-120C').trim()
  const showRadarDefaultMissileHint = needsMissileConfig
    && isRadarGuidedMissileModel(selectedDefaultMissileModel)
    && !config.enable_sensor_system

  return (
    <div className="space-y-6">
      {/* ===== 仿真参数 + 战场中心 ===== */}
      <div className="grid grid-cols-2 gap-6">
        {/* 仿真设置 */}
        <div className="p-5 bg-gradient-to-br from-cyan-500/10 to-blue-500/10 rounded-xl border border-cyan-500/20">
          <h4 className="font-semibold text-cyan-400 mb-4 flex items-center gap-2">
            <Settings className="w-4 h-4" /> 仿真设置
          </h4>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <InputField label="仿真频率 (Hz)" value={config.sim_freq} color="blue"
                onChange={v => setConfig({ ...config, sim_freq: toInt(v, config.sim_freq) })} />
              <InputField label="交互步数" value={config.agent_interaction_steps} color="blue"
                onChange={v => setConfig({ ...config, agent_interaction_steps: toInt(v, config.agent_interaction_steps) })} />
            </div>
            <div>
              <InputField label="最大步数" value={config.max_steps} color="blue"
                onChange={v => setConfig({ ...config, max_steps: toInt(v, config.max_steps) })} />
              <p className="text-xs text-cyan-400 mt-2 font-medium">
                回合时长: {episodeSeconds} 秒
              </p>
            </div>
          </div>
        </div>

        {/* 战场中心 */}
        <div className="p-5 bg-gradient-to-br from-slate-700/50 to-slate-800/50 rounded-xl border border-slate-600">
          <h4 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
            <Target className="w-4 h-4" /> 战场中心
          </h4>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <InputField label="经度 (°)" value={config.battle_field_center[0]} step="0.1" color="gray"
                onChange={v => setConfig({ ...config, battle_field_center: [toFloat(v, config.battle_field_center[0]), config.battle_field_center[1], config.battle_field_center[2]] })} />
              <InputField label="纬度 (°)" value={config.battle_field_center[1]} step="0.1" color="gray"
                onChange={v => setConfig({ ...config, battle_field_center: [config.battle_field_center[0], toFloat(v, config.battle_field_center[1]), config.battle_field_center[2]] })} />
            </div>
            <InputField label="参考高度 (m)" value={config.battle_field_center[2]} color="gray"
              onChange={v => setConfig({ ...config, battle_field_center: [config.battle_field_center[0], config.battle_field_center[1], toFloat(v, config.battle_field_center[2])] })} />
          </div>
        </div>
      </div>

      {/* ===== 武器参数 ===== */}
      {needsMissileConfig && (
        <div className="p-5 bg-gradient-to-r from-orange-500/10 to-red-500/10 rounded-xl border border-orange-500/20">
          <h4 className="font-semibold text-orange-400 mb-4 flex items-center gap-2">
            <Rocket className="w-4 h-4" /> 攻击参数
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <InputField label="最大攻击角 (°)" value={config.max_attack_angle ?? 45} color="orange"
              onChange={v => setConfig({ ...config, max_attack_angle: toInt(v, config.max_attack_angle ?? 45) })} />
            <InputField label="最大攻击距离 (m)" value={config.max_attack_distance ?? 14000} color="orange"
              onChange={v => setConfig({ ...config, max_attack_distance: toInt(v, config.max_attack_distance ?? 14000) })} />
            <InputField label="最小攻击间隔 (步)" value={config.min_attack_interval ?? 125} color="orange"
              onChange={v => setConfig({ ...config, min_attack_interval: toInt(v, config.min_attack_interval ?? 125) })} />
            <div>
              <label className="block text-xs font-medium text-orange-400 mb-1.5">默认导弹型号</label>
              <select value={config.default_missile_model || 'AIM-120C'}
                onChange={e => setConfig({ ...config, default_missile_model: e.target.value })}
                className="w-full px-3 py-2 border border-orange-500/30 rounded-lg bg-slate-800 text-sm text-slate-200 focus:ring-2 focus:ring-orange-500/30 focus:border-orange-400 transition-all">
                {MISSILE_MODEL_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label} ({opt.type})</option>
                ))}
              </select>
              <p className="text-xs text-orange-400/70 mt-1">飞机未指定型号时使用</p>
            </div>
          </div>
          {(showRadarDefaultMissileHint || attackConfigHints.length > 0) && (
            <div className="mt-4 space-y-2">
              {showRadarDefaultMissileHint && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
                  默认导弹当前为雷达制导（ARH/SARH），请在第 4 步开启"传感器系统（雷达）"。
                  {!enableAdvancedFeatures && ' 若未启用高级功能，请先启用高级功能。'}
                </div>
              )}
              {attackConfigHints.length > 0 && (
                <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-2 text-xs text-orange-400">
                  {attackConfigHints.map((hint, index) => (
                    <p key={`${hint}-${index}`}>{hint}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
