import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { Sparkline, CHART } from './charts'
import { AnimatedNumber, Card, IconChip, UsageBar, cx } from './ui'
import type { Level } from '../lib/format'

interface Props {
  label: string
  icon: ReactNode
  /** Real current value and how to display it (animated between updates). */
  value: number
  format: (v: number) => string
  detail?: ReactNode
  /** Change vs. an earlier real sample (e.g. ~1 minute ago); omitted when not enough history. */
  delta?: { value: number; format: (v: number) => string; window: string }
  percent?: number
  level?: Level
  /** Threshold markers (percent) drawn on the usage bar. */
  markers?: number[]
  trend?: number[]
  trendColor?: string
  footer?: ReactNode
}

const levelText: Record<Level, string> = { ok: 'Normal', warn: 'Warning', crit: 'Critical' }
const levelColor: Record<Level, string> = { ok: 'text-okText', warn: 'text-warn', crit: 'text-critText' }
const levelDot: Record<Level, string> = { ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit' }

function Delta({ d }: { d: NonNullable<Props['delta']> }) {
  const flat = Math.abs(d.value) < 0.05
  const Icon = flat ? Minus : d.value > 0 ? ArrowUpRight : ArrowDownRight
  // Neutral ink: a change in utilisation is information, not a status by itself.
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400" title={`Change over the last ${d.window}`}>
      <Icon className="h-3 w-3" />
      <span className="font-mono tabular-nums">{flat ? '0' : (d.value > 0 ? '+' : '−') + d.format(Math.abs(d.value))}</span>
      <span className="text-slate-600">/{d.window}</span>
    </span>
  )
}

export default function MetricCard({ label, icon, value, format, detail, delta, percent, level, markers, trend, trendColor, footer }: Props) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden" accent={level && level !== 'ok' ? level : undefined}>
      <div className="p-5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-slate-300">
            <IconChip>{icon}</IconChip>
            {label}
          </div>
          {level && (
            <span className={cx('flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]', levelColor[level])}>
              <span className={cx('h-1.5 w-1.5 rounded-full', levelDot[level])} />
              {levelText[level]}
            </span>
          )}
        </div>
        <div className="mt-4 flex items-end justify-between gap-2">
          <AnimatedNumber value={value} format={format} className="font-mono text-[28px] font-semibold leading-none tracking-tight text-slate-50" />
          {delta && <Delta d={delta} />}
        </div>
        {detail && <div className="mt-1.5 truncate text-xs text-slate-500">{detail}</div>}
        {percent != null && level && (
          <div className="mt-3.5">
            <UsageBar value={percent} level={level} markers={markers} />
          </div>
        )}
        {footer && <div className="mt-3 text-xs text-slate-500">{footer}</div>}
      </div>
      {trend && (
        <div className="mt-auto opacity-80 transition-opacity duration-200 group-hover:opacity-100">
          <Sparkline values={trend} color={trendColor ?? CHART.series[0]} />
        </div>
      )}
    </Card>
  )
}
