import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Check, CheckCircle2, Clock } from 'lucide-react'
import { api, type AlertStatus, type Severity } from '../lib/api'
import { usePolling } from '../lib/hooks'
import { useMonitoring } from '../lib/MonitoringContext'
import { dateTime, formatValue, timeAgo } from '../lib/format'
import { Button, Card, EmptyState, ErrorBanner, PageHeader, Segmented, SeverityBadge, SeverityIcon, Skeleton, cx } from '../components/ui'

const STATUS_TABS: { label: string; value?: AlertStatus }[] = [{ label: 'All' }, { label: 'Active', value: 'ACTIVE' }, { label: 'Resolved', value: 'RESOLVED' }]
const SEVERITIES: (Severity | undefined)[] = [undefined, 'CRITICAL', 'WARNING', 'INFO']

export default function Alerts() {
  const { overview, refreshAll } = useMonitoring()
  const [status, setStatus] = useState<AlertStatus | undefined>(undefined)
  const [severity, setSeverity] = useState<Severity | undefined>(undefined)
  const q = usePolling(() => api.alerts({ status, severity }), 3000, [status, severity])
  const [acking, setAcking] = useState<number | null>(null)

  const ack = async (id: number) => {
    setAcking(id)
    try {
      await api.acknowledge(id)
      await Promise.all([q.refresh(), refreshAll()])
    } finally {
      setAcking(null)
    }
  }

  const sum = overview?.alerts
  type Accent = 'crit' | 'warn' | undefined
  const counters: { label: string; value?: number; cls: string; accent: Accent }[] = [
    { label: 'Active', value: sum?.active_total, cls: 'text-slate-50', accent: undefined },
    { label: 'Critical', value: sum?.active_critical, cls: 'text-critText', accent: sum?.active_critical ? 'crit' : undefined },
    { label: 'Warning', value: sum?.active_warning, cls: 'text-warn', accent: sum?.active_warning ? 'warn' : undefined },
    { label: 'Unacknowledged', value: sum?.unacknowledged, cls: 'text-slate-50', accent: undefined },
    { label: 'Total history', value: sum?.total_history, cls: 'text-slate-300', accent: undefined },
  ]

  return (
    <>
      <PageHeader eyebrow="Incident management" title="Alerts" description="Rule-based alerts with automatic de-duplication, escalation and resolution. History is stored in SQLite." />

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {counters.map((c) => (
          <Card key={c.label} className="px-4 py-3.5" accent={c.accent}>
            <div className="text-[11px] uppercase tracking-[0.08em] text-slate-500">{c.label}</div>
            <div className={cx('mt-1.5 font-mono text-[26px] font-semibold leading-none tabular-nums', c.cls)}>{c.value ?? '—'}</div>
          </Card>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented label="Status" options={STATUS_TABS} value={STATUS_TABS.find((t) => t.value === status)!} onChange={(t) => setStatus(t.value)} render={(t) => t.label} />
        <Segmented label="Severity" options={SEVERITIES} value={severity} onChange={setSeverity} render={(s) => (s ? s.charAt(0) + s.slice(1).toLowerCase() : 'All severities')} />
      </div>

      {q.error && <ErrorBanner message={q.error} onRetry={q.refresh} />}

      <Card className="overflow-hidden">
        {q.loading && !q.data ? (
          <div className="space-y-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : !q.data?.length ? (
          <EmptyState
            icon={status === 'ACTIVE' ? <CheckCircle2 className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            title={status === 'ACTIVE' ? 'No active alerts' : 'No alerts match these filters'}
            description="Tip: lower a threshold on the Settings page, or switch the demo service to 'down', to see the engine fire an alert."
          />
        ) : (
          <ul className="divide-y divide-ink-700/60">
            <AnimatePresence initial={false}>
              {q.data.map((a) => (
                <motion.li key={a.id} layout initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className={cx('relative flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center', a.status === 'RESOLVED' && 'opacity-70')}>
                  {a.status === 'ACTIVE' && <span className={cx('absolute inset-y-0 left-0 w-0.5', a.severity === 'CRITICAL' ? 'bg-crit' : a.severity === 'WARNING' ? 'bg-warn' : 'bg-s1')} />}
                  <SeverityIcon severity={a.severity} className="hidden h-5 w-5 shrink-0 sm:block" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={a.severity} />
                      <span className="font-medium text-slate-100">{a.title}</span>
                      <span className={cx('rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase', a.status === 'ACTIVE' ? 'bg-ink-700 text-slate-200' : 'bg-ok/10 text-okText')}>{a.status}</span>
                      {a.acknowledged && a.status === 'ACTIVE' && <span className="rounded bg-s1/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-s1">Acknowledged</span>}
                    </div>
                    <p className="mt-1 text-sm text-slate-400">{a.description}</p>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span className="font-mono">{a.resource}</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {dateTime(a.created_at)} ({timeAgo(a.created_at)})</span>
                      {a.resolved_at && <span>Resolved {timeAgo(a.resolved_at)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 sm:flex-col sm:items-end sm:gap-1">
                    <div className="text-right">
                      <div className="font-mono text-sm tabular-nums text-slate-100">{formatValue(a.value, a.unit)}</div>
                      {a.threshold != null && <div className="text-[11px] text-slate-500">threshold {formatValue(a.threshold, a.unit)}</div>}
                    </div>
                    {a.status === 'ACTIVE' && !a.acknowledged && (
                      <Button onClick={() => ack(a.id)} loading={acking === a.id} className="text-xs">
                        <Check className="h-3.5 w-3.5" /> Acknowledge
                      </Button>
                    )}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>
    </>
  )
}
