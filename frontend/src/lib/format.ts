export function formatBytes(bytes: number | null | undefined, digits = 1): string {
  if (bytes == null || !isFinite(bytes)) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  let v = Math.abs(bytes)
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`
}

export function formatRate(bps: number | null | undefined): string {
  if (bps == null) return 'n/a'
  return `${formatBytes(bps)}/s`
}

export function formatDuration(seconds: number): string {
  const s = Math.floor(seconds)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s % 60}s`
  return `${s}s`
}

/** Parses ISO strings (UTC from the backend) or epoch seconds. */
export function toDate(t: string | number): Date {
  return typeof t === 'number' ? new Date(t * 1000) : new Date(t)
}

export function timeAgo(t: string | number | null | undefined): string {
  if (t == null) return 'never'
  const diff = (Date.now() - toDate(t).getTime()) / 1000
  if (diff < 5) return 'just now'
  if (diff < 60) return `${Math.floor(diff)}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return `${Math.floor(diff / 86400)}d ago`
}

export function clockTime(t: string | number): string {
  return toDate(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function dateTime(t: string | number): string {
  return toDate(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatValue(value: number | null, unit: string): string {
  if (value == null) return '—'
  if (unit === '%') return `${value.toFixed(1)}%`
  if (unit === 'ms') return `${Math.round(value)} ms`
  if (unit === 'failures') return `${value} fail${value === 1 ? '' : 's'}`
  return `${value}${unit ? ' ' + unit : ''}`
}

/** Level of a utilisation value against warning / critical thresholds. */
export type Level = 'ok' | 'warn' | 'crit'
export function levelFor(value: number, warning: number, critical: number): Level {
  if (value >= critical) return 'crit'
  if (value >= warning) return 'warn'
  return 'ok'
}

/** Compact rate for chart axes, e.g. "120 KB/s". */
export function formatRateShort(bps: number): string {
  return `${formatBytes(bps, 0)}/s`
}
