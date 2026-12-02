import { api, type ResponseSample } from '../lib/api'
import { usePolling } from '../lib/hooks'
import { clockTime } from '../lib/format'
import { cx } from './ui'

const COLORS: Record<ResponseSample['status'], string> = {
  UP: 'bg-ok/80 hover:bg-ok',
  DEGRADED: 'bg-warn/80 hover:bg-warn',
  DOWN: 'bg-crit/85 hover:bg-crit',
  PENDING: 'bg-slate-600',
}

/**
 * Status-page style strip of the most recent real health checks of one target
 * (oldest → newest). Slots without a check yet stay empty, never invented.
 */
export default function CheckHistory({ targetId, slots = 30, className }: { targetId: number; slots?: number; className?: string }) {
  const q = usePolling(() => api.targetHistory(targetId), 5000, [targetId])
  const samples = (q.data?.samples ?? []).slice(-slots)
  const empty = Math.max(0, slots - samples.length)
  const ok = samples.filter((s) => s.status !== 'DOWN').length

  return (
    <div className={cx('min-w-0', className)}>
      <div className="flex h-5 items-stretch gap-[2px]" role="img" aria-label={`Last ${samples.length} checks: ${ok} successful`}>
        {Array.from({ length: empty }).map((_, i) => (
          <span key={`e${i}`} className="flex-1 rounded-[2px] bg-ink-700/60" title="No check yet" />
        ))}
        {samples.map((s, i) => (
          <span
            key={`${s.timestamp}-${i}`}
            className={cx('flex-1 rounded-[2px] transition-colors', COLORS[s.status])}
            title={`${clockTime(s.timestamp)} · ${s.status}${s.http_status ? ` · HTTP ${s.http_status}` : ''}${s.response_time_ms != null ? ` · ${Math.round(s.response_time_ms)} ms` : ''}`}
          />
        ))}
      </div>
    </div>
  )
}
