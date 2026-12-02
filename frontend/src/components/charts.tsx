import { useId } from 'react'
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity } from 'lucide-react'
import { clockTime } from '../lib/format'
import type { Level } from '../lib/format'
import { EmptyState, cx } from './ui'

// Dark-mode chart tokens (categorical series in fixed order + recessive grid/axis inks).
export const CHART = {
  series: ['#338ced', '#e76624', '#00a888'],
  grid: '#1a2233',
  axis: '#5b6b82',
  surface: '#0f1520',
  warn: '#fbb315',
  crit: '#dc3c3d',
}

export interface Series {
  key: string
  label: string
  color: string
}

export interface Threshold {
  value: number
  label: string
  level: Exclude<Level, 'ok'>
}

type Row = { t: number } & Record<string, number | null>

interface TimeSeriesProps {
  data: Row[]
  series: Series[]
  format: (v: number) => string
  /** Optional compact formatter for Y-axis ticks (defaults to `format`). */
  axisFormat?: (v: number) => string
  height?: number
  yDomain?: [number | 'auto', number | 'auto']
  thresholds?: Threshold[]
  emptyLabel?: string
  /** Show a Now / Avg / Peak summary computed from the plotted (real) samples. */
  showStats?: boolean
}

function ChartTooltip({ active, payload, label, series, format }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-[160px] rounded-lg border border-ink-600/80 bg-ink-950/95 px-3 py-2.5 text-xs shadow-2xl shadow-black/50 backdrop-blur">
      <div className="mb-2 border-b border-ink-700/70 pb-1.5 font-mono text-[11px] text-slate-400">{clockTime(label)}</div>
      <div className="space-y-1">
        {series.map((s: Series) => {
          const p = payload.find((x: any) => x.dataKey === s.key)
          if (!p) return null
          return (
            <div key={s.key} className="flex items-center justify-between gap-6">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="font-mono font-medium tabular-nums text-slate-50">{p.value == null ? 'no data' : format(p.value)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null
  return (
    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  )
}

/** Pulsing marker on the most recent real sample: signals the series is live. */
function LiveDot({ cx: x, cy: y, color }: { cx: number; cy: number; color: string }) {
  if (x == null || y == null || Number.isNaN(x) || Number.isNaN(y)) return <g />
  return (
    <g>
      <circle cx={x} cy={y} r={4} fill={color} opacity={0.35}>
        <animate attributeName="r" values="4;10;4" dur="2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.4;0;0.4" dur="2s" repeatCount="indefinite" />
      </circle>
      <circle cx={x} cy={y} r={3.5} fill={color} stroke={CHART.surface} strokeWidth={2} />
    </g>
  )
}

function seriesStats(data: Row[], key: string) {
  const vals = data.map((d) => d[key]).filter((v): v is number => v != null && Number.isFinite(v))
  if (!vals.length) return null
  return {
    now: vals[vals.length - 1],
    avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    peak: Math.max(...vals),
  }
}

function StatsStrip({ data, series, format }: { data: Row[]; series: Series[]; format: (v: number) => string }) {
  const rows = series.map((s) => ({ s, st: seriesStats(data, s.key) })).filter((r) => r.st)
  if (!rows.length) return null
  return (
    // Multi-series: one aligned row per series (label | now | avg | peak) instead of ragged wrapping.
    <div className={cx(series.length > 1 ? 'grid grid-cols-[auto_auto_auto_auto] gap-x-4 gap-y-1' : 'flex flex-wrap gap-x-6 gap-y-1.5')}>
      {rows.map(({ s, st }) => (
        <div key={s.key} className={cx('items-baseline text-[11px]', series.length > 1 ? 'contents' : 'flex gap-3')}>
          {series.length > 1 && (
            <span className="flex items-center gap-1.5 text-slate-400">
              <span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          )}
          {(['now', 'avg', 'peak'] as const).map((k) => (
            <span key={k} className="text-slate-500">
              {k === 'now' ? 'Now' : k === 'avg' ? 'Avg' : 'Peak'}{' '}
              <span className={cx('font-mono tabular-nums', k === 'now' ? 'text-slate-100' : 'text-slate-300')}>{format(st![k])}</span>
            </span>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Area chart of real collected samples. Never invents points: gaps stay gaps. */
export function TimeSeriesChart({ data, series, format, axisFormat, height = 220, yDomain = [0, 'auto'], thresholds = [], emptyLabel, showStats = true }: TimeSeriesProps) {
  const id = useId().replace(/:/g, '')
  if (data.length < 2) {
    return (
      <div style={{ height }} className="flex items-center justify-center">
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title="Collecting data…"
          description={emptyLabel ?? 'The chart fills in as real samples are collected.'}
        />
      </div>
    )
  }
  const lastIdx = data.length - 1
  const span = data[lastIdx].t - data[0].t
  const tickOpts: Intl.DateTimeFormatOptions = span < 600 ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' }

  return (
    <div>
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: -8 }}>
          <defs>
            {series.map((s) => (
              <linearGradient key={s.key} id={`g-${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={0.32} />
                <stop offset="60%" stopColor={s.color} stopOpacity={0.08} />
                <stop offset="100%" stopColor={s.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={CHART.grid} strokeDasharray="2 6" vertical={false} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(t) => new Date(t * 1000).toLocaleTimeString([], tickOpts)}
            stroke={CHART.axis}
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: CHART.grid }}
            tickMargin={8}
            minTickGap={64}
          />
          <YAxis
            domain={yDomain}
            stroke={CHART.axis}
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tickFormatter={axisFormat ?? format}
            width={axisFormat ? 76 : 56}
            tickCount={5}
          />
          {thresholds.map((th) => (
            <ReferenceLine key={th.label} y={th.value} stroke={th.level === 'crit' ? CHART.crit : CHART.warn} strokeDasharray="4 4" strokeOpacity={0.65} />
          ))}
          <Tooltip
            content={<ChartTooltip series={series} format={format} />}
            cursor={{ stroke: '#64748b', strokeWidth: 1, strokeDasharray: '3 3' }}
            isAnimationActive={false}
          />
          {series.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#g-${id}-${s.key})`}
              isAnimationActive={false}
              connectNulls={false}
              dot={(p: any) =>
                p.index === lastIdx && p.payload?.[s.key] != null ? (
                  <LiveDot key={`live-${s.key}`} cx={p.cx} cy={p.cy} color={s.color} />
                ) : (
                  <g key={`d-${s.key}-${p.index}`} />
                )
              }
              activeDot={{ r: 4.5, strokeWidth: 2, stroke: CHART.surface }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>

      {(showStats || thresholds.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-ink-700/40 px-2 pt-3">
          {showStats ? <StatsStrip data={data} series={series} format={format} /> : <span />}
          {thresholds.length > 0 && (
            // Threshold key outside the plot, so nearby threshold lines never have colliding labels.
            <div className="flex flex-wrap justify-end gap-4 text-[11px] text-slate-500">
              {thresholds.map((th) => (
                <span key={th.label} className="flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed" style={{ borderColor: th.level === 'crit' ? CHART.crit : CHART.warn }} />
                  {th.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** Tiny trend line for stat cards. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return <div className="h-11" />
  const data = values.map((v, i) => ({ i, v }))
  return (
    <ResponsiveContainer width="100%" height={44}>
      <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <YAxis hide domain={[0, 'auto']} />
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#sp-${id})`} isAnimationActive={false} dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  )
}

/** Semi-circular utilisation gauge (pure SVG) with warning/critical tick marks. */
export function RadialGauge({
  value,
  level,
  label,
  sublabel,
  warning,
  critical,
}: {
  value: number
  level: Level
  label: string
  sublabel?: string
  warning?: number
  critical?: number
}) {
  const r = 52
  const c = Math.PI * r // half circumference
  const pct = Math.min(100, Math.max(0, value))
  const color = { ok: CHART.series[0], warn: CHART.warn, crit: CHART.crit }[level]
  const gid = useId().replace(/:/g, '')

  // Tick mark across the arc at a given percentage (0% = left end, 100% = right end).
  const tick = (p: number, stroke: string) => {
    const a = Math.PI * (1 - p / 100)
    const x1 = 64 + 43 * Math.cos(a)
    const y1 = 66 - 43 * Math.sin(a)
    const x2 = 64 + 61 * Math.cos(a)
    const y2 = 66 - 61 * Math.sin(a)
    return <line key={p} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={1.5} strokeLinecap="round" opacity={0.9} />
  }

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 128 76" className="w-full max-w-[190px] overflow-visible" role="img" aria-label={`${label} ${pct.toFixed(1)}%`}>
        <defs>
          <filter id={`glow-${gid}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path d="M 12 66 A 52 52 0 0 1 116 66" fill="none" stroke={CHART.grid} strokeWidth="9" strokeLinecap="round" />
        <path
          d="M 12 66 A 52 52 0 0 1 116 66"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          filter={`url(#glow-${gid})`}
          style={{ transition: 'stroke-dasharray 0.7s cubic-bezier(0.22,1,0.36,1), stroke 0.3s' }}
        />
        {warning != null && tick(warning, CHART.warn)}
        {critical != null && tick(critical, CHART.crit)}
        <text x="64" y="58" textAnchor="middle" className="fill-slate-50" style={{ fontSize: 19, fontWeight: 600, fontFamily: 'Inter', fontVariantNumeric: 'tabular-nums' }}>
          {pct.toFixed(1)}%
        </text>
      </svg>
      <div className="mt-0.5 text-sm font-medium text-slate-200">{label}</div>
      {sublabel && <div className="text-xs text-slate-500">{sublabel}</div>}
    </div>
  )
}
