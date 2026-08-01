import type { ReactNode } from 'react'
import { FileText, Plane, Settings, Rocket, CheckCircle, Copy } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useEditor } from './EditorContext'
import scenarioService from '@/services/scenarioService'

export default function StepPreview() {
  const {
    taskType,
    weaponCategory,
    aircraftList,
    enableAdvancedFeatures,
    config,
    filePath,
    validateAllSteps,
    generateYamlContent,
    customFileName,
    setCustomFileName,
    defaultFileName,
    editPath,
  } = useEditor()

  const yamlContent = generateYamlContent()
  const validation = validateAllSteps()
  const { data: scenarioFiles } = useQuery({
    queryKey: ['scenario-files'],
    queryFn: () => scenarioService.getScenarioFiles(),
    staleTime: 5 * 60 * 1000,
    enabled: !editPath,
  })
  const isPathConflict = !editPath && !!scenarioFiles?.some((file) => file.path === filePath)

  const advancedFeaturesCount = enableAdvancedFeatures
    ? [
        config.enable_sensor_system,
        config.enable_situation_awareness,
        config.enable_command_decision,
        config.enable_tactics_module,
        config.use_formation_rewards,
        config.use_mission_obs,
        config.enable_path_planning,
      ].filter(Boolean).length
    : 0

  const handleCopyText = async (text: string, successMessage: string) => {
    if (!navigator?.clipboard?.writeText) {
      toast.error('当前浏览器不支持剪贴板')
      return
    }

    try {
      await navigator.clipboard.writeText(text)
      toast.success(successMessage)
    } catch {
      toast.error('复制失败')
    }
  }

  return (
    <div className="space-y-6">
      {(validation.errors.length > 0 || validation.warnings.length > 0) && (
        <div className="space-y-3">
          {validation.errors.length > 0 && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-red-400">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-bold text-white">!</span>
                配置错误 ({validation.errors.length})
              </h4>
              <ul className="space-y-1 text-sm text-red-400">
                {validation.errors.map((error, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-0.5 text-red-400">•</span>
                    {error}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {validation.warnings.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-400">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-xs font-bold text-white">!</span>
                配置警告 ({validation.warnings.length})
              </h4>
              <ul className="space-y-1 text-sm text-amber-400">
                {validation.warnings.map((warning, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-0.5 text-amber-400">•</span>
                    {warning}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <SummaryCard icon={FileText} color="blue" label="任务类型" value={taskType} mono />
        <SummaryCard
          icon={Plane}
          color="emerald"
          label="飞机配置"
          value={
            <>
              <span className="text-red-400">{aircraftList.filter((item) => item.coalition === 'Red').length}</span>
              <span className="mx-1 text-slate-400">vs</span>
              <span className="text-cyan-400">{aircraftList.filter((item) => item.coalition === 'Blue').length}</span>
            </>
          }
        />
        <SummaryCard
          icon={Settings}
          color="purple"
          label="高级功能"
          value={enableAdvancedFeatures ? `${advancedFeaturesCount} 项` : '未启用'}
        />
        <SummaryCard
          icon={Rocket}
          color="orange"
          label="武器配置"
          value={weaponCategory === 'ShootMissile' ? '有武器' : weaponCategory === 'DodgeMissile' ? '躲避导弹' : '无武器'}
        />
      </div>

      <div className="rounded-xl border border-slate-700 bg-gradient-to-r from-slate-800 to-slate-800/50 p-4">
        <div className="flex items-center justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="text-sm text-slate-400">保存路径</p>
              <p className="truncate font-mono text-sm font-medium text-slate-200">{filePath}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyText(filePath, '路径已复制')}
            className="flex-shrink-0 rounded-lg p-2 transition-colors hover:bg-slate-700"
          >
            <Copy className="h-4 w-4 text-slate-400" />
          </button>
        </div>
        {!editPath && (
          <div className="mt-4 grid gap-2">
            <label className="text-xs font-medium text-slate-400">保存名称（可选）</label>
            <input
              type="text"
              value={customFileName}
              placeholder={defaultFileName}
              onChange={(event) => setCustomFileName(event.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-200 transition-all focus:border-cyan-400 focus:ring-2 focus:ring-cyan-500/30"
            />
            <p className="text-[11px] text-slate-500">
              留空将使用自动名称：<span className="font-mono">{defaultFileName}</span>
            </p>
            {isPathConflict && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                当前保存路径已存在，请修改"保存名称"以避免覆盖。
              </div>
            )}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-700 shadow-sm">
        <div className="flex items-center justify-between bg-gradient-to-r from-slate-800 to-slate-900 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex gap-1.5">
              <div className="h-3 w-3 rounded-full bg-red-500" />
              <div className="h-3 w-3 rounded-full bg-yellow-500" />
              <div className="h-3 w-3 rounded-full bg-green-500" />
            </div>
            <span className="ml-2 text-sm font-medium text-slate-400">config.yaml</span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyText(yamlContent, '配置已复制到剪贴板')}
            className="flex items-center gap-1.5 rounded-lg bg-slate-700 px-3 py-1.5 text-sm text-slate-300 transition-colors hover:bg-slate-600"
          >
            <Copy className="h-3.5 w-3.5" /> 复制
          </button>
        </div>
        <div className="max-h-[400px] overflow-auto bg-[#1e1e2e] p-4">
          <pre className="font-mono text-sm leading-relaxed">
            {yamlContent.split('\n').map((line, index) => {
              const isComment = line.trim().startsWith('#')
              const hasColon = line.includes(':')
              const key = hasColon ? line.split(':')[0] : ''
              const value = hasColon ? line.slice(line.indexOf(':') + 1) : ''

              if (isComment) return <div key={index} className="text-slate-500">{line}</div>

              if (hasColon) {
                return (
                  <div key={index}>
                    <span className="text-sky-400">{key}</span>
                    <span className="text-slate-500">:</span>
                    <span
                      className={
                        value.trim() === 'true'
                          ? 'text-emerald-400'
                          : value.trim() === 'false'
                            ? 'text-rose-400'
                            : /^-?\d+\.?\d*$/.test(value.trim())
                              ? 'text-amber-400'
                              : value.trim().startsWith('[')
                                ? 'text-violet-400'
                                : 'text-slate-300'
                      }
                    >
                      {value}
                    </span>
                  </div>
                )
              }

              return <div key={index} className="text-slate-300">{line || ' '}</div>
            })}
          </pre>
        </div>
      </div>
    </div>
  )
}

const bgMap: Record<string, string> = {
  blue: 'from-cyan-500/10 to-blue-500/10 border-cyan-500/30',
  emerald: 'from-emerald-500/10 to-green-500/10 border-emerald-500/30',
  purple: 'from-purple-500/10 to-violet-500/10 border-purple-500/30',
  orange: 'from-orange-500/10 to-amber-500/10 border-orange-500/30',
}

const iconBgMap: Record<string, string> = {
  blue: 'bg-cyan-500',
  emerald: 'bg-emerald-500',
  purple: 'bg-purple-500',
  orange: 'bg-orange-500',
}

const labelMap: Record<string, string> = {
  blue: 'text-cyan-400',
  emerald: 'text-emerald-400',
  purple: 'text-purple-400',
  orange: 'text-orange-400',
}

const valueMap: Record<string, string> = {
  blue: 'text-cyan-400',
  emerald: 'text-emerald-400',
  purple: 'text-purple-400',
  orange: 'text-orange-400',
}

function SummaryCard({
  icon: Icon,
  color,
  label,
  value,
  mono,
}: {
  icon: any
  color: string
  label: string
  value: ReactNode
  mono?: boolean
}) {
  return (
    <div className={`rounded-xl border bg-gradient-to-br p-4 ${bgMap[color]}`}>
      <div className="flex items-center gap-3">
        <div className={`rounded-lg p-2 ${iconBgMap[color]}`}>
          <Icon className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <p className={`text-xs font-medium ${labelMap[color]}`}>{label}</p>
          <p className={`truncate text-sm font-bold ${valueMap[color]} ${mono ? 'font-mono' : ''}`} title={typeof value === 'string' ? value : undefined}>
            {value}
          </p>
        </div>
      </div>
    </div>
  )
}
