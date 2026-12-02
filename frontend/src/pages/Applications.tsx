import { useEffect, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Activity, Globe, Plus, RotateCw, Trash2, Timer } from 'lucide-react'
import { api, type Target } from '../lib/api'
import { usePolling } from '../lib/hooks'
import { useMonitoring } from '../lib/MonitoringContext'
import { timeAgo } from '../lib/format'
import { CHART, TimeSeriesChart } from '../components/charts'
import CheckHistory from '../components/CheckHistory'
import { Button, Card, CardHeader, EmptyState, ErrorBanner, PageHeader, Skeleton, TargetStatusBadge, cx } from '../components/ui'

function AddTargetForm({ onAdded }: { onAdded: (t: Target) => void }) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    const trimmed = url.trim()
    if (!/^https?:\/\//i.test(trimmed)) {
      setErr('URL must start with http:// or https://')
      return
    }
    setBusy(true)
    try {
      const t = await api.createTarget(name.trim() || new URL(trimmed).hostname, trimmed)
      onAdded(t)
      setName('')
      setUrl('')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="p-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_2fr_auto]">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name (e.g. Company website)"
          maxLength={80}
          className="rounded-lg border border-ink-600 bg-ink-950/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 transition-shadow focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.com/health"
          required
          className="rounded-lg border border-ink-600 bg-ink-950/60 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 transition-shadow focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <Button type="submit" variant="primary" loading={busy} className="py-2">
          <Plus className="h-4 w-4" /> Add endpoint
        </Button>
      </div>
      {err && <p className="mt-2 text-xs text-critText">{err}</p>}
      <p className="mt-2 text-xs text-slate-500">The endpoint is checked immediately, then every health-check interval. Only http and https URLs are accepted.</p>
    </form>
  )
}

function ResponseChart({ target }: { target: Target }) {
  const { settings } = useMonitoring()
  const q = usePolling(() => api.targetHistory(target.id), 5000, [target.id])
  const rows = (q.data?.samples ?? []).map((s) => ({ t: s.timestamp, rt: s.response_time_ms }))
  const th = settings?.response_time_warning_ms
  return (
    <TimeSeriesChart
      data={rows}
      series={[{ key: 'rt', label: 'Response time', color: CHART.series[0] }]}
      format={(v) => `${Math.round(v)} ms`}
      thresholds={th ? [{ value: th, label: `Slow threshold ${th} ms`, level: 'warn' }] : []}
      height={240}
      emptyLabel="Response times appear after a couple of health checks. Gaps mean the endpoint was unreachable."
    />
  )
}

export default function Applications() {
  const q = usePolling(api.targets, 3000)
  const [selected, setSelected] = useState<number | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [actionErr, setActionErr] = useState<string | null>(null)
  const targets = q.data ?? []

  useEffect(() => {
    if (selected == null && targets.length) setSelected(targets[0].id)
    if (selected != null && targets.length && !targets.some((t) => t.id === selected)) setSelected(targets[0].id)
  }, [targets, selected])

  const sel = targets.find((t) => t.id === selected)

  const checkNow = async (id: number) => {
    setBusyId(id)
    try {
      await api.checkTarget(id)
      await q.refresh()
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (t: Target) => {
    if (!window.confirm(`Stop monitoring "${t.name}"?`)) return
    try {
      await api.deleteTarget(t.id)
      await q.refresh()
    } catch (e) {
      setActionErr(e instanceof Error ? e.message : String(e))
    }
  }

  const up = targets.filter((t) => t.status === 'UP').length
  const down = targets.filter((t) => t.status === 'DOWN').length
  const degraded = targets.filter((t) => t.status === 'DEGRADED').length

  return (
    <>
      <PageHeader
        eyebrow="Synthetic monitoring"
        title="Application monitoring"
        description="Periodic HTTP health checks with response-time, availability and failure tracking."
        actions={
          <div className="flex gap-2 text-xs">
            {[
              { n: up, label: 'Up', cls: 'border-ok/30 bg-ok/10 text-okText', dot: 'bg-ok' },
              { n: degraded, label: 'Degraded', cls: 'border-warn/30 bg-warn/10 text-warn', dot: 'bg-warn' },
              { n: down, label: 'Down', cls: 'border-crit/40 bg-crit/10 text-critText', dot: 'bg-crit' },
            ].map((c) => (
              <span key={c.label} className={cx('flex items-center gap-1.5 rounded-lg border px-2.5 py-1', c.cls)}>
                <span className={cx('h-1.5 w-1.5 rounded-full', c.dot)} />
                <span className="font-mono font-semibold tabular-nums">{c.n}</span> {c.label}
              </span>
            ))}
          </div>
        }
      />
      {(q.error || actionErr) && <ErrorBanner message={(q.error || actionErr)!} onRetry={() => { setActionErr(null); q.refresh() }} />}

      <Card>
        <CardHeader title="Add an endpoint" subtitle="Websites, APIs or health endpoints" icon={<Plus className="h-3.5 w-3.5" />} />
        <AddTargetForm onAdded={(t) => { q.refresh(); setSelected(t.id) }} />
      </Card>

      <Card className="mt-4 overflow-hidden">
        <CardHeader title="Monitored endpoints" subtitle={`${targets.length} target(s)`} icon={<Globe className="h-3.5 w-3.5" />} />
        {q.loading && !q.data ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : targets.length === 0 ? (
          <EmptyState icon={<Globe className="h-5 w-5" />} title="No endpoints yet" description="Add your first endpoint above to start monitoring its availability." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px] text-sm">
              <thead>
                <tr className="border-b border-ink-700/60 bg-ink-900/40 text-left text-[11px] uppercase tracking-[0.08em] text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Endpoint</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">HTTP</th>
                  <th className="px-3 py-2.5 text-right font-medium">Response</th>
                  <th className="px-3 py-2.5 text-right font-medium">Availability</th>
                  <th className="px-3 py-2.5 text-right font-medium">Failures</th>
                  <th className="px-3 py-2.5 font-medium">Recent checks</th>
                  <th className="px-3 py-2.5 font-medium">Last success</th>
                  <th className="px-5 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700/50">
                <AnimatePresence initial={false}>
                  {targets.map((t) => (
                    <motion.tr
                      key={t.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setSelected(t.id)}
                      className={cx('cursor-pointer transition-colors hover:bg-ink-800/50', selected === t.id && 'bg-accent/[0.06] shadow-[inset_3px_0_0_0_#6d8cff]')}
                    >
                      <td className="max-w-[320px] px-5 py-3">
                        <div className="truncate font-medium text-slate-200">{t.name}</div>
                        <div className="truncate font-mono text-[11px] text-slate-500" title={t.url}>{t.url}</div>
                        {t.status === 'DOWN' && t.last_error && <div className="mt-0.5 truncate text-[11px] text-critText" title={t.last_error}>{t.last_error}</div>}
                      </td>
                      <td className="px-3 py-3"><TargetStatusBadge status={t.status} /></td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-300">{t.http_status ?? '—'}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-300">{t.response_time_ms != null ? `${Math.round(t.response_time_ms)} ms` : '—'}</td>
                      <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-slate-300">{t.availability_percent != null ? `${t.availability_percent.toFixed(1)}%` : '—'}</td>
                      <td className={cx('px-3 py-3 text-right font-mono text-xs', t.consecutive_failures ? 'text-critText' : 'text-slate-500')}>{t.consecutive_failures}</td>
                      <td className="w-[170px] px-3 py-3"><CheckHistory targetId={t.id} slots={24} /></td>
                      <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-400">{timeAgo(t.last_success)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" className="px-2" title="Check now" onClick={() => checkNow(t.id)} loading={busyId === t.id}>
                            {busyId !== t.id && <RotateCw className="h-3.5 w-3.5" />}
                          </Button>
                          <Button variant="ghost" className="px-2 hover:text-critText" title="Remove" onClick={() => remove(t)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {sel && (
        <Card className="mt-4">
          <CardHeader
            title={`Response time · ${sel.name}`}
            subtitle={`${sel.total_checks} checks · ${sel.successful_checks} successful · last checked ${timeAgo(sel.last_checked)}`}
            icon={<Timer className="h-3.5 w-3.5" />}
            right={<span className="hidden items-center gap-1 text-xs text-slate-500 sm:flex"><Activity className="h-3 w-3" /> select a row to switch</span>}
          />
          <div className="p-4">
            <ResponseChart target={sel} />
          </div>
        </Card>
      )}
    </>
  )
}
