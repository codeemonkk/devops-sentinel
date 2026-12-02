import { useEffect, useState } from 'react'
import { CheckCircle2, Cpu, FlaskConical, Gauge, KeyRound, Lock, RotateCcw, Save, SlidersHorizontal, Timer, Unlock, Zap, Square } from 'lucide-react'
import { adminToken, api, type DemoStatus, type MonitorSettings } from '../lib/api'
import { usePolling } from '../lib/hooks'
import { useMonitoring } from '../lib/MonitoringContext'
import { Button, Card, CardHeader, ErrorBanner, PageHeader, Skeleton, cx } from '../components/ui'

type Key = keyof MonitorSettings

function NumberField({ label, k, value, onChange, unit, min, max, step = 1, hint }: {
  label: string; k: Key; value: number; onChange: (k: Key, v: number) => void; unit: string; min: number; max: number; step?: number; hint?: string
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-400">{label}</span>
      <div className="mt-1.5 flex items-center rounded-lg border border-ink-600 bg-ink-950/60 transition-shadow focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ''}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(k, e.target.value === '' ? NaN : Number(e.target.value))}
          className="w-full bg-transparent px-3 py-2 font-mono text-sm tabular-nums text-slate-100 focus:outline-none"
        />
        <span className="pr-3 text-xs text-slate-500">{unit}</span>
      </div>
      {hint && <span className="mt-1 block text-[11px] text-slate-600">{hint}</span>}
    </label>
  )
}

function ThresholdRow({ label, icon, prefix, form, onChange }: { label: string; icon: React.ReactNode; prefix: 'cpu' | 'memory' | 'disk'; form: MonitorSettings; onChange: (k: Key, v: number) => void }) {
  const w = `${prefix}_warning` as Key
  const c = `${prefix}_critical` as Key
  return (
    <div className="grid grid-cols-1 items-start gap-3 py-4 sm:grid-cols-[180px_1fr_1fr]">
      <div className="flex items-center gap-2 pt-6 text-sm font-medium text-slate-200">{icon} {label}</div>
      <NumberField label="Warning above" k={w} value={form[w]} onChange={onChange} unit="%" min={1} max={100} />
      <NumberField label="Critical above" k={c} value={form[c]} onChange={onChange} unit="%" min={1} max={100} />
    </div>
  )
}

function AdminAccess() {
  const health = usePolling(api.health, 30000)
  const [value, setValue] = useState(adminToken.get())
  const [saved, setSaved] = useState(!!adminToken.get())
  if (!health.data?.auth_required) return null
  return (
    <Card>
      <CardHeader title="Admin access" subtitle="This deployment is read-only for visitors" icon={<KeyRound className="h-4 w-4" />} />
      <div className="space-y-3 p-5">
        <p className="text-xs text-slate-500">
          Changing thresholds, adding targets, acknowledging alerts and the demo controls need the admin token set on the server
          (<span className="font-mono">SENTINEL_ADMIN_TOKEN</span>). It is stored only in this browser.
        </p>
        <div className="flex gap-2">
          <input
            type="password"
            value={value}
            onChange={(e) => { setValue(e.target.value); setSaved(false) }}
            placeholder="Admin token"
            autoComplete="off"
            className="min-w-0 flex-1 rounded-lg border border-ink-600 bg-ink-950/60 px-3 py-2 font-mono text-sm text-slate-100 placeholder:text-slate-600 transition-shadow focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
          />
          <Button onClick={() => { adminToken.set(value.trim()); setSaved(!!value.trim()) }}>Save</Button>
        </div>
        <div className={cx('flex items-center gap-1.5 text-xs', saved ? 'text-okText' : 'text-slate-500')}>
          {saved ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {saved ? 'Token saved - changes will be sent with it' : 'No token - read-only'}
        </div>
      </div>
    </Card>
  )
}

function DemoControls() {
  const q = usePolling(api.demoStatus, 2000)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setErr(null)
    try {
      await fn()
      await q.refresh()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const mode = q.data?.service_mode
  const stress = q.data?.stress
  const modes: { v: DemoStatus['service_mode']; label: string; desc: string; cls: string }[] = [
    { v: 'healthy', label: 'Healthy', desc: 'HTTP 200, fast', cls: 'border-ok/40 bg-ok/10 text-okText' },
    { v: 'slow', label: 'Slow', desc: '2.5 s response', cls: 'border-warn/40 bg-warn/10 text-warn' },
    { v: 'down', label: 'Down', desc: 'HTTP 503', cls: 'border-crit/50 bg-crit/10 text-critText' },
  ]

  return (
    <Card>
      <CardHeader title="Demonstration controls" subtitle="Trigger real conditions to show the alert engine working" icon={<FlaskConical className="h-4 w-4" />} />
      <div className="space-y-6 p-5">
        {err && <p className="text-xs text-critText">{err}</p>}
        <div>
          <div className="text-sm font-medium text-slate-200">Demo Service behaviour</div>
          <p className="mb-3 text-xs text-slate-500">The built-in "Demo Service" target (/api/demo/service) will respond this way on its next health check.</p>
          {!q.data ? (
            <Skeleton className="h-14" />
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {modes.map((m) => (
                <button
                  key={m.v}
                  disabled={busy}
                  onClick={() => run(() => api.setDemoMode(m.v))}
                  className={cx('rounded-lg border px-3 py-2 text-left transition-colors', mode === m.v ? m.cls : 'border-ink-600 text-slate-400 hover:border-ink-600 hover:bg-ink-800')}
                >
                  <div className="flex items-center gap-1.5 text-sm font-medium">{mode === m.v && <CheckCircle2 className="h-3.5 w-3.5" />}{m.label}</div>
                  <div className="text-[11px] opacity-80">{m.desc}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        <div>
          <div className="text-sm font-medium text-slate-200">CPU stress test</div>
          <p className="mb-3 text-xs text-slate-500">Starts one busy-loop process per logical core for 45 seconds, generating genuine CPU load that the collector measures.</p>
          {stress?.running ? (
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-1.5 text-sm text-warn">
                <Zap className="h-4 w-4" /> Running on {stress.workers} cores · {stress.seconds_remaining}s left
              </span>
              <Button variant="danger" onClick={() => run(api.stopStress)} loading={busy}>
                <Square className="h-3.5 w-3.5" /> Stop
              </Button>
            </div>
          ) : (
            <Button onClick={() => run(() => api.startStress(45))} loading={busy}>
              <Zap className="h-4 w-4" /> Start 45 s CPU stress
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

export default function Settings() {
  const { settings, setSettings, refreshAll } = useMonitoring()
  const [form, setForm] = useState<MonitorSettings | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (settings && !form) setForm(settings)
  }, [settings, form])

  const onChange = (k: Key, v: number) => {
    setSaved(false)
    setForm((f) => (f ? { ...f, [k]: v } : f))
  }

  const dirty = form && settings && JSON.stringify(form) !== JSON.stringify(settings)

  const save = async (fn: () => Promise<MonitorSettings>) => {
    setSaving(true)
    setErr(null)
    try {
      const s = await fn()
      setSettings(s)
      setForm(s)
      setSaved(true)
      refreshAll()
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const validate = (f: MonitorSettings): string | null => {
    if (Object.values(f).some((v) => !Number.isFinite(v))) return 'All fields are required.'
    for (const p of ['cpu', 'memory', 'disk'] as const) {
      if (f[`${p}_warning`] >= f[`${p}_critical`]) return `${p.toUpperCase()}: warning threshold must be lower than critical.`
    }
    return null
  }

  return (
    <>
      <PageHeader eyebrow="Configuration" title="Settings" description="Alert thresholds and collection intervals. Changes apply immediately and are persisted in SQLite." />
      {err && <ErrorBanner message={err} />}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Resource thresholds" subtitle="Alerts fire when a value is at or above the threshold" icon={<SlidersHorizontal className="h-4 w-4" />} />
            {!form ? (
              <div className="space-y-3 p-5">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : (
              <div className="divide-y divide-ink-700/50 px-5">
                <ThresholdRow label="CPU" icon={<Cpu className="h-4 w-4 text-slate-500" />} prefix="cpu" form={form} onChange={onChange} />
                <ThresholdRow label="Memory" icon={<Gauge className="h-4 w-4 text-slate-500" />} prefix="memory" form={form} onChange={onChange} />
                <ThresholdRow label="Disk" icon={<Gauge className="h-4 w-4 text-slate-500" />} prefix="disk" form={form} onChange={onChange} />
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Application checks & intervals" icon={<Timer className="h-4 w-4" />} />
            {!form ? (
              <div className="p-5"><Skeleton className="h-24" /></div>
            ) : (
              <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                <NumberField label="Slow response warning" k="response_time_warning_ms" value={form.response_time_warning_ms} onChange={onChange} unit="ms" min={10} max={60000} step={50} hint="Above this an endpoint is DEGRADED and a WARNING fires" />
                <NumberField label="Failures before DOWN alert" k="failure_threshold" value={form.failure_threshold} onChange={onChange} unit="checks" min={1} max={20} hint="Consecutive failed checks before a CRITICAL alert" />
                <NumberField label="Metrics collection interval" k="collection_interval_seconds" value={form.collection_interval_seconds} onChange={onChange} unit="sec" min={1} max={60} hint="Also the dashboard refresh rate" />
                <NumberField label="Health check interval" k="health_check_interval_seconds" value={form.health_check_interval_seconds} onChange={onChange} unit="sec" min={2} max={600} />
                <NumberField label="Sustained breach before alert" k="alert_sustain_samples" value={form.alert_sustain_samples} onChange={onChange} unit="samples" min={1} max={20} hint="Like Prometheus 'for:' - ignores one-off spikes" />
              </div>
            )}
          </Card>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={!dirty}
              loading={saving}
              onClick={() => {
                const v = form && validate(form)
                if (v) return setErr(v)
                save(() => api.saveSettings(form!))
              }}
            >
              <Save className="h-4 w-4" /> Save changes
            </Button>
            <Button onClick={() => save(api.resetSettings)} disabled={saving}>
              <RotateCcw className="h-4 w-4" /> Restore defaults
            </Button>
            {saved && !dirty && <span className="flex items-center gap-1 text-xs text-okText"><CheckCircle2 className="h-3.5 w-3.5" /> Saved</span>}
          </div>
        </div>

        <div className="space-y-4 self-start">
          <AdminAccess />
          <DemoControls />
        </div>
      </div>
    </>
  )
}
