import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpDown, Bell, CheckCircle2, Clock, Cpu, Globe, HardDrive, MemoryStick, OctagonAlert, AlertTriangle, Activity } from 'lucide-react'
import { useMonitoring } from '../lib/MonitoringContext'
import { usePolling } from '../lib/hooks'
import { api, type MetricSample } from '../lib/api'
import { formatBytes, formatDuration, formatRate, formatValue, levelFor, timeAgo } from '../lib/format'
import MetricCard from '../components/MetricCard'
import CheckHistory from '../components/CheckHistory'
import { CHART, Legend, TimeSeriesChart } from '../components/charts'
import { AnimatedNumber, Card, CardHeader, EmptyState, ErrorBanner, Eyebrow, PageHeader, SeverityIcon, Skeleton, TargetStatusBadge, cx, overallLevel } from '../components/ui'

const pct1 = (v: number) => `${v.toFixed(1)}%`

/** Real sample from ~`seconds` ago (the newest one at or before that moment), if history reaches that far. */
function sampleAgo(history: MetricSample[], seconds: number): MetricSample | null {
  if (!history.length) return null
  const cutoff = history[history.length - 1].timestamp - seconds
  for (let i = history.length - 1; i >= 0; i--) if (history[i].timestamp <= cutoff) return history[i]
  return null
}

function HealthHero() {
  const { overview } = useMonitoring()
  if (!overview) return <Skeleton className="mb-6 h-[132px] rounded-2xl" />
  const level = overallLevel(overview.overall_status)
  const Icon = level === 'ok' ? CheckCircle2 : level === 'warn' ? AlertTriangle : OctagonAlert
  const headline = { ok: 'All systems operational', warn: 'Performance degraded', crit: 'Critical issues require attention' }[level]
  const sub = {
    ok: 'Every resource is within its thresholds and all monitored applications are responding.',
    warn: `${overview.alerts.active_warning} warning alert${overview.alerts.active_warning === 1 ? '' : 's'} active${overview.targets_degraded ? ` · ${overview.targets_degraded} application(s) degraded` : ''}.`,
    crit: `${overview.alerts.active_critical} critical alert${overview.alerts.active_critical === 1 ? '' : 's'} active${overview.targets_down ? ` · ${overview.targets_down} application(s) down` : ''}.`,
  }[level]
  const tone = {
    ok: { border: 'border-ok/25', glow: 'from-ok/[0.10]', icon: 'text-okText bg-ok/15 ring-ok/30', halo: 'bg-ok/20' },
    warn: { border: 'border-warn/30', glow: 'from-warn/[0.10]', icon: 'text-warn bg-warn/15 ring-warn/30', halo: 'bg-warn/20' },
    crit: { border: 'border-crit/40', glow: 'from-crit/[0.12]', icon: 'text-critText bg-crit/15 ring-crit/40', halo: 'bg-crit/25' },
  }[level]

  const upCount = overview.targets_up + overview.targets_degraded
  const stats = [
    { label: 'Active alerts', icon: Bell, node: <AnimatedNumber value={overview.alerts.active_total} format={(v) => String(Math.round(v))} /> },
    { label: 'Apps reachable', icon: Globe, node: <span className="tabular-nums">{upCount}<span className="text-slate-500">/{overview.targets_total}</span></span> },
    { label: 'Host uptime', icon: Clock, node: <span className="tabular-nums">{formatDuration(overview.system.uptime_seconds)}</span> },
  ]

  return (
    <motion.section
      layout
      aria-live="polite"
      className={cx('relative mb-6 overflow-hidden rounded-2xl border bg-gradient-to-r via-ink-850/60 to-ink-850/40 p-5 shadow-card sm:p-6', tone.border, tone.glow)}
    >
      <div aria-hidden className={cx('pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full blur-3xl', tone.halo)} />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex flex-1 items-center gap-4">
          <div className={cx('relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ring-1 ring-inset', tone.icon)}>
            <Icon className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <Eyebrow>System status · {overview.overall_status}</Eyebrow>
            <div className="mt-0.5 text-xl font-semibold tracking-[-0.015em] text-slate-50">{headline}</div>
            <div className="mt-0.5 text-sm text-slate-400">{sub}</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:w-[460px]">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0 rounded-xl border border-ink-700/80 bg-ink-950/40 px-3 py-3 backdrop-blur sm:px-4">
              <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-500">
                <s.icon className="h-3 w-3 shrink-0" /> <span className="truncate">{s.label}</span>
              </div>
              <div className="mt-1 truncate font-mono text-base font-semibold text-slate-50 sm:text-xl">{s.node}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.section>
  )
}

export default function Overview() {
  const { overview, history, settings, error, refreshAll } = useMonitoring()
  const targetsQ = usePolling(api.targets, 5000)
  const s = overview?.sample
  const th = settings
  const prev = sampleAgo(history, 60)

  const trend = (k: 'cpu_percent' | 'memory_percent' | 'disk_percent') => history.slice(-48).map((h) => h[k])
  const netTrend = history.slice(-48).map((h) => h.net_sent_bytes_per_sec + h.net_recv_bytes_per_sec)
  const chartData = history.map((h) => ({ t: h.timestamp, cpu: h.cpu_percent, mem: h.memory_percent, disk: h.disk_percent }))
  const series = [
    { key: 'cpu', label: 'CPU', color: CHART.series[0] },
    { key: 'mem', label: 'Memory', color: CHART.series[1] },
    { key: 'disk', label: 'Disk', color: CHART.series[2] },
  ]
  const ptDelta = (k: 'cpu_percent' | 'memory_percent' | 'disk_percent') =>
    s && prev ? { value: s[k] - prev[k], format: (v: number) => `${v.toFixed(1)}pt`, window: '1m' } : undefined

  return (
    <>
      <PageHeader eyebrow="Monitoring" title="Overview" description="Real-time health of the monitored host and its applications." />
      {error && <ErrorBanner message={error} onRetry={refreshAll} />}
      <HealthHero />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!s || !th ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[196px] rounded-xl" />)
        ) : (
          [
            <MetricCard
              key="cpu"
              label="CPU"
              icon={<Cpu className="h-3.5 w-3.5" />}
              value={s.cpu_percent}
              format={pct1}
              delta={ptDelta('cpu_percent')}
              detail={`${overview!.system.cpu_cores_logical} logical cores · ${s.process_count} processes`}
              percent={s.cpu_percent}
              level={levelFor(s.cpu_percent, th.cpu_warning, th.cpu_critical)}
              markers={[th.cpu_warning, th.cpu_critical]}
              trend={trend('cpu_percent')}
              trendColor={CHART.series[0]}
            />,
            <MetricCard
              key="mem"
              label="Memory"
              icon={<MemoryStick className="h-3.5 w-3.5" />}
              value={s.memory_percent}
              format={pct1}
              delta={ptDelta('memory_percent')}
              detail={`${formatBytes(s.memory_used)} of ${formatBytes(s.memory_total)} in use`}
              percent={s.memory_percent}
              level={levelFor(s.memory_percent, th.memory_warning, th.memory_critical)}
              markers={[th.memory_warning, th.memory_critical]}
              trend={trend('memory_percent')}
              trendColor={CHART.series[1]}
            />,
            <MetricCard
              key="disk"
              label="Disk"
              icon={<HardDrive className="h-3.5 w-3.5" />}
              value={s.disk_percent}
              format={pct1}
              delta={ptDelta('disk_percent')}
              detail={`${formatBytes(s.disk_free)} free of ${formatBytes(s.disk_total)}`}
              percent={s.disk_percent}
              level={levelFor(s.disk_percent, th.disk_warning, th.disk_critical)}
              markers={[th.disk_warning, th.disk_critical]}
              trend={trend('disk_percent')}
              trendColor={CHART.series[2]}
            />,
            <MetricCard
              key="net"
              label="Network"
              icon={<ArrowUpDown className="h-3.5 w-3.5" />}
              value={s.net_recv_bytes_per_sec}
              format={(v) => formatRate(v)}
              detail="Download throughput"
              footer={
                <span className="flex items-center justify-between">
                  <span>Upload</span>
                  <span className="font-mono tabular-nums text-slate-300">{formatRate(s.net_sent_bytes_per_sec)}</span>
                </span>
              }
              trend={netTrend}
              trendColor={CHART.series[0]}
            />,
          ].map((card, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="h-full">
              {card}
            </motion.div>
          ))
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Resource utilisation" subtitle="Last 15 minutes · real samples" icon={<Activity className="h-3.5 w-3.5" />} right={<Legend series={series} />} />
          <div className="px-4 pb-4 pt-5">
            <TimeSeriesChart data={chartData} series={series} format={(v) => `${Math.round(v)}%`} yDomain={[0, 100]} height={268} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Applications"
            subtitle="Last 30 health checks per endpoint"
            icon={<Globe className="h-3.5 w-3.5" />}
            right={
              <Link to="/applications" className="flex items-center gap-1 text-xs text-slate-400 transition-colors hover:text-accent">
                View all <ArrowRight className="h-3 w-3" />
              </Link>
            }
          />
          <div className="divide-y divide-ink-700/50">
            {!targetsQ.data ? (
              <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
            ) : targetsQ.data.length === 0 ? (
              <EmptyState icon={<Globe className="h-5 w-5" />} title="No applications monitored" description="Add an endpoint on the Applications page." />
            ) : (
              targetsQ.data.slice(0, 6).map((t) => (
                <Link key={t.id} to="/applications" className="block px-5 py-3.5 transition-colors hover:bg-ink-800/50">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-slate-200">{t.name}</div>
                      <div className="truncate font-mono text-[11px] text-slate-500">{t.url}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <TargetStatusBadge status={t.status} />
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {t.response_time_ms != null ? `${Math.round(t.response_time_ms)} ms` : '—'}
                        {t.availability_percent != null && <span className="text-slate-600"> · {t.availability_percent.toFixed(1)}%</span>}
                      </span>
                    </div>
                  </div>
                  <CheckHistory targetId={t.id} className="mt-2.5" />
                </Link>
              ))
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-4 overflow-hidden">
        <CardHeader
          title="Recent alerts"
          subtitle="Generated automatically by the rule engine"
          icon={<Bell className="h-3.5 w-3.5" />}
          right={
            <Link to="/alerts" className="flex items-center gap-1 text-xs text-slate-400 transition-colors hover:text-accent">
              Alert history <ArrowRight className="h-3 w-3" />
            </Link>
          }
        />
        {!overview ? (
          <div className="space-y-2 p-4">{[0, 1].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : overview.recent_alerts.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="h-5 w-5" />} title="No alerts yet" description="Alerts appear here when a metric crosses a threshold or an application becomes unavailable." />
        ) : (
          <div className="divide-y divide-ink-700/50">
            {overview.recent_alerts.map((a) => {
              const active = a.status === 'ACTIVE'
              const rail = a.severity === 'CRITICAL' ? 'bg-crit' : a.severity === 'WARNING' ? 'bg-warn' : 'bg-s1'
              return (
                <div key={a.id} className={cx('relative flex items-center gap-3 px-5 py-3 transition-colors hover:bg-ink-800/40', !active && 'opacity-60')}>
                  {active && <span className={cx('absolute inset-y-2 left-0 w-[3px] rounded-r', rail)} />}
                  <SeverityIcon severity={a.severity} className="h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-200">{a.title}</div>
                    <div className="truncate text-xs text-slate-500">{a.description}</div>
                  </div>
                  <div className="hidden text-right sm:block">
                    <div className="font-mono text-xs tabular-nums text-slate-300">{formatValue(a.value, a.unit)}</div>
                    <div className="text-[11px] text-slate-500">{timeAgo(a.created_at)}</div>
                  </div>
                  <span
                    className={cx(
                      'w-[74px] rounded-md px-2 py-0.5 text-center text-[10px] font-semibold uppercase tracking-wide',
                      active ? 'bg-ink-700 text-slate-100 ring-1 ring-inset ring-white/[0.06]' : 'text-slate-500',
                    )}
                  >
                    {a.status}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </>
  )
}
