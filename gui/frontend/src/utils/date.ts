/**
 * 后端返回的时间字符串解析工具
 *
 * 后端使用 datetime.utcnow() 存储 UTC 时间，但序列化时不包含时区标识。
 * JavaScript 的 new Date() 对没有时区标识的 ISO 字符串会按本地时区解析，
 * 导致在非 UTC 时区下产生偏差（例如 UTC+8 会偏差 8 小时）。
 *
 * 本工具确保将无时区标识的时间字符串正确解析为 UTC。
 */

/**
 * 将后端返回的时间字符串解析为 Date 对象（无时区标识时视为 UTC）
 */
export function parseUTCDate(dateStr: string): Date {
  if (!dateStr) return new Date(NaN)
  // 如果末尾已有时区标识（Z 或 +/-偏移），直接解析
  if (/Z|[+-]\d{2}:\d{2}$/.test(dateStr)) {
    return new Date(dateStr)
  }
  // 否则追加 'Z' 将其视为 UTC
  return new Date(dateStr + 'Z')
}

/**
 * 格式化日期时间为本地化显示字符串
 */
export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return '-'
  return parseUTCDate(dateStr).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

/**
 * 格式化运行时长（根据 started_at 和 finished_at 计算）
 */
export function formatElapsedTime(startedAt?: string | null, finishedAt?: string | null): string {
  if (!startedAt) return '-'
  const start = parseUTCDate(startedAt).getTime()
  const end = finishedAt ? parseUTCDate(finishedAt).getTime() : Date.now()
  const diff = (end - start) / 1000
  if (diff < 0) return '-'
  if (diff < 60) return `${Math.floor(diff)}s`
  if (diff < 3600) return `${Math.floor(diff / 60)}m`
  const h = Math.floor(diff / 3600)
  const m = Math.floor((diff % 3600) / 60)
  return `${h}h ${m}m`
}
