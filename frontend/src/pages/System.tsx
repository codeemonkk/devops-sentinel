import { useState } from 'react'
import { Cpu, HardDrive, MemoryStick, Network, Server, HardDriveDownload } from 'lucide-react'
import { useMonitoring } from '../lib/MonitoringContext'
import { usePolling } from '../lib/hooks'
import { api } from '../lib/api'
import { formatBytes, formatDuration, formatRate, formatRateShort, levelFor, dateTime } from '../lib/format'
import { CHART, Legend, RadialGauge, TimeSeriesChart, type Threshold } from '../components/charts'
import { Card, CardHeader, ErrorBanner, KV, PageHeader, Segmented, Skeleton, cx } from '../components/ui'

const RANGES = [5, 15, 60] as const

export default function System() {
  const { overview, history, settings: th, error, refreshAll } = useMonitoring()
  const [range, setRange] = useState<(typeof RANGES)[number]>(15)
  const s = overview?.sample
  const sys = overview?.system

  // The shared context holds 15 minutes; the 1h view fetches its own (less frequently).
  const longQ = usePolling(() => (range === 60 ? api.history(60) : Promise.resolve(null)), 10_000, [range])
  const cutoff = Date.now() / 1000 - range * 60
  const rows = range === 60 && longQ.data ? longQ.data.samples : history.filter((h) => h.timestamp >= cutoff)

  const thresholds = (w?: number, c?: number): Threshold[] =>
    w == null || c == null ? [] : [
      { value: w, label: `Warning ${w}%`, level: 'warn' },
      { value: c, label: `Critical ${c}%`, level: 'crit' },
    ]

  const pct = (v: number) => `${Math.round(v)}%`
  const netSeries = [
    { key: 'down', label: 'Download', color: CHART.series[0] },
    { key: 'up', label: 'Upload', color: CHART.series[1] },
  ]
  const ioSeries = [
    { key: 'read', label: 'Read', color: CHART.series[0] },
    { key: 'write', label: 'Write', color: CHART.series[1] },
  ]
  const ioSupported = s?.disk_read_bytes_per_sec != null

  return (
    <>
      <PageHeader
        title="System monitoring"
        eyebrow="Infrastructure"
        description="Live host metrics collected with psutil. Charts plot only real samples; ticks on the gauges mark the alert thresholds."
        actions={
          <Segmented label="Time range" options={[...RANGES]} value={range} onChange={setRange} render={(r) => (r === 60 ? '1h' : `${r}m`)} />
        }
      />
      {error && <ErrorBanner message={error} onRetry={refreshAll} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Current utilisation" icon={<Cpu className="h-3.5 w-3.5" />} />
          {!s || !th ? (
            <div className="grid grid-cols-3 gap-4 p-6">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>
          ) : (
            <div className="grid grid-cols-1 gap-6 px-6 py-7 sm:grid-cols-3">
              <RadialGauge value={s.cpu_percent} level={levelFor(s.cpu_percent, th.cpu_warning, th.cpu_critical)} label="CPU" sublabel={`${s.process_count} processes`} warning={th.cpu_warning} critical={th.cpu_critical} />
              <RadialGauge
                value={s.memory_percent}
                level={levelFor(s.memory_percent, th.memory_warning, th.memory_critical)}
                label="Memory"
                warning={th.memory_warning}
                critical={th.memory_critical}
                sublabel={`${formatBytes(s.memory_used)} of ${formatBytes(s.memory_total)}`}
              />
              <RadialGauge
                value={s.disk_percent}
                level={levelFor(s.disk_percent, th.disk_warning, th.disk_critical)}
                label="Disk"
                warning={th.disk_warning}
                critical={th.disk_critical}
                sublabel={`${formatBytes(s.disk_used)} of ${formatBytes(s.disk_total)}`}
              />
            </div>
          )}
          {s && (
            <div className="grid grid-cols-2 gap-px border-t border-ink-700/60 bg-ink-700/40 sm:grid-cols-4">
              {[
                ['Processes', String(s.process_count)],
                ['Swap used', `${s.swap_percent.toFixed(1)}%`],
                ['Memory available', formatBytes(s.memory_available)],
                ['Load average', s.load_average ? s.load_average.map((l) => l.toFixed(2)).join(' / ') : 'n/a'],
              ].map(([k, v]) => (
                <div key={k} className="bg-ink-850 px-5 py-3">
                  <div className="text-[11px] uppercase tracking-[0.08em] text-slate-500">{k}</div>
                  <div className="mt-1 truncate font-mono text-sm tabular-nums text-slate-100">{v}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Host information" icon={<Server className="h-3.5 w-3.5" />} />
          {!sys ? (
            <div className="space-y-2 p-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-6" />)}</div>
          ) : (
            <div className="divide-y divide-ink-700/50 px-5 py-1">
              <KV label="Hostname" value={sys.hostname} />
              <KV label="Operating system" value={`${sys.os} ${sys.os_release}`} />
              <KV label="Architecture" value={sys.architecture} />
              <KV label="CPU" value={<span title={sys.cpu_model}>{sys.cpu_model}</span>} />
              <KV label="Cores" value={`${sys.cpu_cores_physical ?? '?'} physical · ${sys.cpu_cores_logical} logical`} />
              <KV label="Uptime" value={formatDuration(sys.uptime_seconds)} />
              <KV label="Booted" value={dateTime(sys.boot_time)} />
              <KV label="Disk path" value={sys.disk_path} mono />
            </div>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="CPU usage" subtitle="Percent of total CPU capacity" icon={<Cpu className="h-3.5 w-3.5" />} />
          <div className="p-4">
            <TimeSeriesChart data={rows.map((h) => ({ t: h.timestamp, cpu: h.cpu_percent }))} series={[{ key: 'cpu', label: 'CPU', color: CHART.series[0] }]} format={pct} yDomain={[0, 100]} thresholds={thresholds(th?.cpu_warning, th?.cpu_critical)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Memory usage" subtitle="Percent of physical RAM in use" icon={<MemoryStick className="h-3.5 w-3.5" />} />
          <div className="p-4">
            <TimeSeriesChart data={rows.map((h) => ({ t: h.timestamp, mem: h.memory_percent }))} series={[{ key: 'mem', label: 'Memory', color: CHART.series[1] }]} format={pct} yDomain={[0, 100]} thresholds={thresholds(th?.memory_warning, th?.memory_critical)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Disk usage" subtitle={sys ? `Filesystem ${sys.disk_path}` : undefined} icon={<HardDrive className="h-3.5 w-3.5" />} />
          <div className="p-4">
            <TimeSeriesChart data={rows.map((h) => ({ t: h.timestamp, disk: h.disk_percent }))} series={[{ key: 'disk', label: 'Disk', color: CHART.series[2] }]} format={pct} yDomain={[0, 100]} thresholds={thresholds(th?.disk_warning, th?.disk_critical)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Network throughput" subtitle={s ? `↓ ${formatRate(s.net_recv_bytes_per_sec)} · ↑ ${formatRate(s.net_sent_bytes_per_sec)}` : undefined} icon={<Network className="h-3.5 w-3.5" />} right={<Legend series={netSeries} />} />
          <div className="p-4">
            <TimeSeriesChart data={rows.map((h) => ({ t: h.timestamp, down: h.net_recv_bytes_per_sec, up: h.net_sent_bytes_per_sec }))} series={netSeries} format={(v) => formatRate(v)} axisFormat={formatRateShort} />
          </div>
        </Card>
        <Card>
          <CardHeader
            title="Disk I/O"
            subtitle={ioSupported ? `Read ${formatRate(s!.disk_read_bytes_per_sec)} · Write ${formatRate(s!.disk_write_bytes_per_sec)}` : 'Not supported on this platform'}
            icon={<HardDriveDownload className="h-3.5 w-3.5" />}
            right={<Legend series={ioSeries} />}
          />
          <div className="p-4">
            <TimeSeriesChart
              data={rows.map((h) => ({ t: h.timestamp, read: h.disk_read_bytes_per_sec, write: h.disk_write_bytes_per_sec }))}
              series={ioSeries}
              format={(v) => formatRate(v)}
              axisFormat={formatRateShort}
              emptyLabel={ioSupported ? undefined : 'Disk I/O counters are not available on this host.'}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Per-core utilisation" subtitle={sys ? `${sys.cpu_cores_logical} logical cores` : undefined} icon={<Cpu className="h-3.5 w-3.5" />} />
          <div className="grid grid-cols-4 gap-2 p-5 sm:grid-cols-6 md:grid-cols-8">
            {!s || !th
              ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-16" />)
              : s.cpu_per_core.map((c, i) => {
                  const lv = levelFor(c, th.cpu_warning, th.cpu_critical)
                  const bar = { ok: 'from-s1/60 to-s1', warn: 'from-warn/60 to-warn', crit: 'from-crit/60 to-crit' }[lv]
                  return (
                    <div key={i} className="flex flex-col items-center gap-1" title={`Core ${i}: ${c}%`}>
                      <div className="relative flex h-16 w-full items-end overflow-hidden rounded-md bg-ink-750">
                        <div className={cx('w-full rounded-t-[4px] bg-gradient-to-t transition-[height] duration-700 ease-out', bar)} style={{ height: `${Math.max(2, c)}%` }} />
                      </div>
                      <span className="font-mono text-[10px] tabular-nums text-slate-500">
                        {i}·{Math.round(c)}%
                      </span>
                    </div>
                  )
                })}
          </div>
        </Card>
      </div>
    </>
  )
}
