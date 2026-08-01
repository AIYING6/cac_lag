/**
 * Step 1: 场景基本设置
 * 场景类型 / 武器配置 / 控制结构 / 对手配置 / 单机任务选择
 */
import { Info, Users, Swords, Layers, Gamepad2, Target } from 'lucide-react'
import { useEditor } from './EditorContext'
import {
  SCENARIO_CATEGORY_OPTIONS,
  WEAPON_CATEGORY_OPTIONS,
  CONTROL_STRUCTURE_OPTIONS,
  BATTLE_MODE_OPTIONS,
  SINGLE_TASK_OPTIONS,
} from '@/types/scenarioConfig'

export default function StepBasicSetup() {
  const {
    scenarioCategory, setScenarioCategory,
    weaponCategory, setWeaponCategory,
    controlStructure, setControlStructure,
    battleMode, setBattleMode,
    singleTaskType, setSingleTaskType,
    taskType, editPath,
  } = useEditor()

  const isEditing = !!editPath
  const isSingleMode = scenarioCategory === '1'

  return (
    <div className="space-y-8">
      {/* ===== 场景类型 ===== */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
            <Target className="w-4 h-4 text-cyan-400" />
            场景类型
          </label>
          {isEditing && (
            <span className="text-xs text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-md font-medium border border-amber-500/20">
              编辑模式不可修改
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {SCENARIO_CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setScenarioCategory(opt.value)}
              disabled={isEditing}
              className={`
                group flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium
                transition-all duration-200 border
                ${scenarioCategory === opt.value
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-400'
                  : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                }
                ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}
              `}
            >
              <span className="text-base">{opt.icon}</span>
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* ===== 单机任务选择（仅单机模式显示）===== */}
      {isSingleMode && (
        <section>
          <label className="block text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <Gamepad2 className="w-4 h-4 text-teal-400" />
            控制任务
          </label>
          <div className="flex flex-wrap gap-2">
            {SINGLE_TASK_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => setSingleTaskType(opt.value)}
                disabled={isEditing}
                className={`
                  px-4 py-2 rounded-lg text-sm font-medium
                  transition-all duration-200 border
                  ${singleTaskType === opt.value
                    ? 'bg-teal-500/15 border-teal-500/50 text-teal-400'
                    : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                  }
                  ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}
                `}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ===== 武器配置 + 控制结构（非单机时并排）===== */}
      {!isSingleMode && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* 武器配置 */}
          <section>
            <label className="block text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
              <Swords className="w-4 h-4 text-orange-400" />
              武器配置
            </label>
            <div className="flex flex-wrap gap-2">
              {WEAPON_CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setWeaponCategory(opt.value)}
                  disabled={isEditing}
                  className={`
                    flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium
                    transition-all duration-200 border
                    ${weaponCategory === opt.value
                      ? 'bg-orange-500/15 border-orange-500/50 text-orange-400'
                      : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                    }
                    ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  <span className="text-base">{opt.icon}</span>
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* 控制结构 */}
          <section>
            <label className="block text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-400" />
              控制结构
            </label>
            <div className="flex flex-wrap gap-2">
              {CONTROL_STRUCTURE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setControlStructure(opt.value)}
                  disabled={isEditing}
                  className={`
                    flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium
                    transition-all duration-200 border
                    ${controlStructure === opt.value
                      ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-400'
                      : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                    }
                    ${isEditing ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  <span className="text-base">{opt.icon}</span>
                  {opt.label}
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ===== 对手配置（非单机时显示）===== */}
      {!isSingleMode && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <label className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-rose-400" />
              对手配置
            </label>
            <span className="text-xs text-slate-500">
              baseline 会写入 YAML
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {BATTLE_MODE_OPTIONS.map((opt) => {
              const disableShared = scenarioCategory === '1v1' && opt.value === 'shared'
              return (
                <button
                  key={opt.value}
                  onClick={() => setBattleMode(opt.value)}
                  disabled={isEditing || disableShared}
                  title={disableShared ? '仅多机场景可用' : undefined}
                  className={`
                    flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium
                    transition-all duration-200 border relative
                    ${battleMode === opt.value
                      ? 'bg-rose-500/15 border-rose-500/50 text-rose-400'
                      : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                    }
                    ${(isEditing || disableShared) ? 'opacity-50 cursor-not-allowed' : ''}
                  `}
                >
                  <span className="text-base">{opt.icon}</span>
                  {opt.label}
                  {disableShared && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 bg-rose-500 rounded-full" />
                  )}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* ===== 推断的任务类型提示 ===== */}
      <div className="flex items-center gap-3 p-3 bg-slate-800/50 rounded-lg border border-slate-700/50">
        <Info className="w-4 h-4 text-slate-500 flex-shrink-0" />
        <div className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">任务类型:</span>
          <code className="text-cyan-400 font-medium">{taskType}</code>
        </div>
      </div>
    </div>
  )
}
