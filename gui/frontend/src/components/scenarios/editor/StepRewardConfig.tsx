/**
 * Step 4: 终止条件与基础奖励配置
 * 高度限制、加速度、燃料终止 + 高度/姿态/导弹/事件驱动奖励
 */
import { Target, Award, Rocket, Zap, Info, Fuel, Gauge } from 'lucide-react'
import { useEditor } from './EditorContext'
import { InputField } from './SharedWidgets'
import { metersToFeet } from '@/types/scenarioConfig'

export default function StepRewardConfig() {
  const { config, setConfig, needsMissileConfig, isControlTaskType } = useEditor()
  const fuelThreshold = config.fuel_threshold ?? 0.05
  const lowFuelWarningThreshold = config.low_fuel_warning_threshold ?? 0.2
  const criticalFuelThreshold = config.critical_fuel_threshold ?? 0.1
  const fuelThresholdValuesFinite = [
    fuelThreshold,
    lowFuelWarningThreshold,
    criticalFuelThreshold,
  ].every(value => Number.isFinite(value))
  const showFuelThresholdOrderWarning = Boolean(config.use_fuel_termination)
    && (!fuelThresholdValuesFinite || !(fuelThreshold < criticalFuelThreshold && criticalFuelThreshold < lowFuelWarningThreshold))
  const safeAltitude = config.AltitudeReward_safe_altitude ?? 4.0
  const dangerAltitude = config.AltitudeReward_danger_altitude ?? 3.5
  const showAltitudeOrderWarning = !isControlTaskType
    && Number.isFinite(safeAltitude)
    && Number.isFinite(dangerAltitude)
    && safeAltitude <= dangerAltitude

  return (
    <div className="space-y-6">
      {/* ===== 终止条件 ===== */}
      <div className="p-5 bg-gradient-to-r from-slate-700/50 to-slate-800/50 rounded-xl border border-slate-600">
        <h4 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
          <Target className="w-4 h-4" /> 终止条件
        </h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">高度限制 (m)</label>
            <input type="number" value={config.altitude_limit}
              onChange={e => setConfig({ ...config, altitude_limit: parseInt(e.target.value) || 2500 })}
              className="w-full px-3 py-2 border border-slate-600 rounded-lg bg-slate-800 text-slate-200 focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 transition-all" />
            <p className="text-xs text-slate-500 mt-1">≈ {Math.round(metersToFeet(config.altitude_limit))} ft</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">X轴加速度 (G)</label>
            <input type="number" step="0.1" value={config.acceleration_limit_x}
              onChange={e => setConfig({ ...config, acceleration_limit_x: parseFloat(e.target.value) || 10 })}
              className="w-full px-3 py-2 border border-slate-600 rounded-lg bg-slate-800 text-slate-200 focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 transition-all" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Y轴加速度 (G)</label>
            <input type="number" step="0.1" value={config.acceleration_limit_y}
              onChange={e => setConfig({ ...config, acceleration_limit_y: parseFloat(e.target.value) || 10 })}
              className="w-full px-3 py-2 border border-slate-600 rounded-lg bg-slate-800 text-slate-200 focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 transition-all" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">Z轴加速度 (G)</label>
            <input type="number" step="0.1" value={config.acceleration_limit_z}
              onChange={e => setConfig({ ...config, acceleration_limit_z: parseFloat(e.target.value) || 10 })}
              className="w-full px-3 py-2 border border-slate-600 rounded-lg bg-slate-800 text-slate-200 focus:ring-2 focus:ring-cyan-500/30 focus:border-cyan-400 transition-all" />
          </div>
        </div>

        {/* 可选终止开关 */}
        <div className="mt-4 pt-4 border-t border-slate-700 grid grid-cols-2 gap-4">
          <label className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg border border-slate-700 cursor-pointer hover:bg-slate-700 transition-colors">
            <input type="checkbox" checked={config.use_aircraft_g_limits || false}
              onChange={e => setConfig({ ...config, use_aircraft_g_limits: e.target.checked })}
              className="w-4 h-4 rounded border-slate-500 text-cyan-500 bg-slate-800" />
            <div className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-slate-400" />
              <div>
                <span className="text-sm font-medium text-slate-200">使用飞机型号过载限制</span>
                <p className="text-xs text-slate-400">按机型配置的 G 限制终止</p>
              </div>
            </div>
          </label>
          <label className="flex items-center gap-3 p-3 bg-slate-800 rounded-lg border border-slate-700 cursor-pointer hover:bg-slate-700 transition-colors">
            <input type="checkbox" checked={config.use_fuel_termination || false}
              onChange={e => setConfig({ ...config, use_fuel_termination: e.target.checked })}
              className="w-4 h-4 rounded border-slate-500 text-amber-500 bg-slate-800" />
            <div className="flex items-center gap-2">
              <Fuel className="w-4 h-4 text-slate-400" />
              <div>
                <span className="text-sm font-medium text-slate-200">燃料耗尽终止</span>
                <p className="text-xs text-slate-400">燃油低于阈值时结束回合</p>
              </div>
            </div>
          </label>
        </div>

        {/* 燃料终止详细参数 */}
        {config.use_fuel_termination && (
          <div className="mt-4 p-4 bg-amber-500/10 rounded-lg border border-amber-500/20">
            <h5 className="text-sm font-semibold text-amber-400 mb-3 flex items-center gap-2">
              <Fuel className="w-4 h-4" /> 燃料终止参数
            </h5>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <InputField label="耗尽阈值 (0-1)" value={config.fuel_threshold ?? 0.05} step="0.01" color="orange" small
                onChange={v => setConfig({ ...config, fuel_threshold: parseFloat(v) })} />
              <InputField label="低燃油警告" value={config.low_fuel_warning_threshold ?? 0.2} step="0.05" color="orange" small
                onChange={v => setConfig({ ...config, low_fuel_warning_threshold: parseFloat(v) })} />
              <InputField label="危急燃油" value={config.critical_fuel_threshold ?? 0.1} step="0.01" color="orange" small
                onChange={v => setConfig({ ...config, critical_fuel_threshold: parseFloat(v) })} />
              <label className="flex items-center gap-2 self-end pb-1.5">
                <input type="checkbox" checked={config.fuel_exhausted_penalty || false}
                  onChange={e => setConfig({ ...config, fuel_exhausted_penalty: e.target.checked })}
                  className="w-3.5 h-3.5 rounded border-amber-500/50 text-amber-500 bg-slate-800" />
                <span className="text-xs font-medium text-amber-400">耗尽惩罚</span>
              </label>
            </div>
            {showFuelThresholdOrderWarning && (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-400">
                <p className="font-semibold">燃油阈值顺序建议调整</p>
                <p className="mt-1">
                  建议满足 <code>fuel_threshold &lt; critical_fuel_threshold &lt; low_fuel_warning_threshold</code>；
                  当前为 {fuelThreshold} / {criticalFuelThreshold} / {lowFuelWarningThreshold}。
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===== 奖励配置双栏 ===== */}
      <div className="grid grid-cols-2 gap-4">
        {/* 高度奖励 */}
        <div className="p-5 bg-gradient-to-br from-cyan-500/10 to-blue-500/10 rounded-xl border border-cyan-500/20">
          <h4 className="font-semibold text-cyan-400 mb-4 flex items-center gap-2">
            <Award className="w-4 h-4" /> 高度奖励
          </h4>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <NumInput label="安全高度 (km)" value={config.AltitudeReward_safe_altitude || 4.0} step="0.1" color="blue"
                onChange={v => setConfig({ ...config, AltitudeReward_safe_altitude: v })} />
              <NumInput label="危险高度 (km)" value={config.AltitudeReward_danger_altitude || 3.5} step="0.1" color="blue"
                onChange={v => setConfig({ ...config, AltitudeReward_danger_altitude: v })} />
            </div>
            <NumInput label="Kv 系数" value={config.AltitudeReward_Kv || 0.2} step="0.1" color="blue"
              onChange={v => setConfig({ ...config, AltitudeReward_Kv: v })} />
            {showAltitudeOrderWarning && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-400">
                建议将安全高度设为大于危险高度，当前为 {safeAltitude}km / {dangerAltitude}km。
              </div>
            )}
          </div>
        </div>

        {/* 姿态奖励 或 控制任务说明 */}
        {!isControlTaskType ? (
          <div className="p-5 bg-gradient-to-br from-emerald-500/10 to-green-500/10 rounded-xl border border-emerald-500/20">
            <h4 className="font-semibold text-emerald-400 mb-4 flex items-center gap-2">
              <Award className="w-4 h-4" /> 姿态奖励
            </h4>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <NumInput label="缩放系数" value={config.PostureReward_scale || 15.0} step="0.1" color="emerald"
                  onChange={v => setConfig({ ...config, PostureReward_scale: v })} />
                <NumInput label="目标距离 (km)" value={config.PostureReward_target_dist ?? 3.0} step="0.5" color="emerald"
                  onChange={v => setConfig({ ...config, PostureReward_target_dist: v })} />
              </div>
              <div className="flex items-center gap-4 mt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={config.PostureReward_potential ?? true}
                    onChange={e => setConfig({ ...config, PostureReward_potential: e.target.checked })}
                    className="w-4 h-4 rounded border-emerald-500/50 text-emerald-500 bg-slate-800" />
                  <span className="text-xs font-medium text-emerald-400">势能函数</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3 mt-2">
                <div>
                  <label className="block text-xs font-medium text-emerald-400 mb-1">方向版本</label>
                  <select value={config.PostureReward_orientation_version || 'v2'}
                    onChange={e => setConfig({ ...config, PostureReward_orientation_version: e.target.value })}
                    className="w-full px-3 py-2 border border-emerald-500/30 rounded-lg bg-slate-800 text-slate-200">
                    <option value="v0">v0</option><option value="v1">v1</option><option value="v2">v2</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-emerald-400 mb-1">范围版本</label>
                  <select value={config.PostureReward_range_version || 'v3'}
                    onChange={e => setConfig({ ...config, PostureReward_range_version: e.target.value })}
                    className="w-full px-3 py-2 border border-emerald-500/30 rounded-lg bg-slate-800 text-slate-200">
                    <option value="v0">v0</option><option value="v1">v1</option><option value="v2">v2</option><option value="v3">v3</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-5 bg-gradient-to-br from-slate-700/50 to-slate-800/50 rounded-xl border border-slate-600">
            <h4 className="font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Info className="w-4 h-4" /> 控制任务说明
            </h4>
            <p className="text-sm text-slate-400">单机控制任务不使用姿态奖励，专注于飞行控制指令的执行。</p>
          </div>
        )}
      </div>

      {/* ===== 导弹姿态奖励 + 事件驱动奖励 ===== */}
      {(needsMissileConfig || !isControlTaskType) && (
        <div className="grid grid-cols-2 gap-4">
          {needsMissileConfig && (
            <div className="p-5 bg-gradient-to-br from-orange-500/10 to-amber-500/10 rounded-xl border border-orange-500/20">
              <h4 className="font-semibold text-orange-400 mb-4 flex items-center gap-2">
                <Rocket className="w-4 h-4" /> 导弹姿态奖励
              </h4>
              <div className="space-y-3">
                <NumInput label="缩放系数" value={config.MissilePostureReward_scale || 10.0} step="1" color="orange"
                  onChange={v => setConfig({ ...config, MissilePostureReward_scale: v })} />
                <NumInput label="命中范围 (m)" value={config.MissilePostureReward_hit_range ?? 3000} step="100" color="orange"
                  onChange={v => setConfig({ ...config, MissilePostureReward_hit_range: v })} />
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={config.MissilePostureReward_potential ?? false}
                    onChange={e => setConfig({ ...config, MissilePostureReward_potential: e.target.checked })}
                    className="w-4 h-4 rounded border-orange-500/50 text-orange-500 bg-slate-800" />
                  <span className="text-xs font-medium text-orange-400">势能函数</span>
                </label>
              </div>
            </div>
          )}
          {!isControlTaskType && (
            <div className="p-5 bg-gradient-to-br from-purple-500/10 to-violet-500/10 rounded-xl border border-purple-500/20">
              <h4 className="font-semibold text-purple-400 mb-4 flex items-center gap-2">
                <Zap className="w-4 h-4" /> 事件驱动奖励
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <NumInput label="缩放系数" value={config.EventDrivenReward_scale || 1.0} step="0.1" color="purple"
                  onChange={v => setConfig({ ...config, EventDrivenReward_scale: v })} />
                <div className="flex items-end pb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={config.EventDrivenReward_potential ?? true}
                      onChange={e => setConfig({ ...config, EventDrivenReward_potential: e.target.checked })}
                      className="w-4 h-4 rounded border-purple-500/50 text-purple-500 bg-slate-800" />
                    <span className="text-xs font-medium text-purple-400">势能函数</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ============================================================
//                    输入子组件
// ============================================================

const borderMap: Record<string, string> = {
  blue: 'border-cyan-500/30', emerald: 'border-emerald-500/30', orange: 'border-orange-500/30', purple: 'border-purple-500/30',
}
const textMap: Record<string, string> = {
  blue: 'text-cyan-400', emerald: 'text-emerald-400', orange: 'text-orange-400', purple: 'text-purple-400',
}

function NumInput({ label, value, onChange, step, color = 'blue' }: {
  label: string; value: number; onChange: (v: number) => void; step?: string; color?: string
}) {
  return (
    <div>
      <label className={`block text-xs font-medium ${textMap[color] || 'text-slate-400'} mb-1`}>{label}</label>
      <input type="number" step={step} value={value}
        onChange={e => onChange(parseFloat(e.target.value))}
        className={`w-full px-3 py-2 border ${borderMap[color] || 'border-slate-600'} rounded-lg bg-slate-800 text-slate-200 focus:ring-2 focus:ring-cyan-500/30`} />
    </div>
  )
}
