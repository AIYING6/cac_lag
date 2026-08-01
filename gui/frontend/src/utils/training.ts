import type { TrainingTask } from '@/types'

type TaskProgressSource = Pick<TrainingTask, 'progress_percent' | 'progress' | 'current_episode' | 'total_episodes'>

export function getTaskProgressPercent(task: TaskProgressSource): number {
  const rawProgress =
    typeof task.progress_percent === 'number'
      ? task.progress_percent
      : typeof task.progress === 'number'
        ? task.progress
        : 0

  if (Number.isFinite(rawProgress) && rawProgress > 0) {
    return Math.max(0, Math.min(100, rawProgress))
  }

  const total = typeof task.total_episodes === 'number' ? task.total_episodes : 0
  const current = typeof task.current_episode === 'number' ? task.current_episode : 0

  if (Number.isFinite(total) && total > 0 && Number.isFinite(current) && current > 0) {
    return Math.max(0, Math.min(100, (current / total) * 100))
  }

  return 0
}

export function formatProgressPercent(value: number): string {
  const v = Math.max(0, Math.min(100, value))
  if (v === 0) return '0%'
  if (v < 1) return `${v.toFixed(2)}%`
  if (v < 10) return `${v.toFixed(1)}%`
  return `${Math.round(v)}%`
}
