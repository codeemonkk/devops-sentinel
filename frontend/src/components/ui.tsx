import { useEffect, useState, type ReactNode } from 'react'
import { animate, useMotionValue } from 'framer-motion'
import { AlertCircle, AlertTriangle, CheckCircle2, CircleDashed, Info, Loader2, OctagonAlert, XCircle } from 'lucide-react'
import type { OverallStatus, Severity, TargetStatus } from '../lib/api'
import type { Level } from '../lib/format'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/* ---------------------------------------------------------------- Card */
/**
 * Surface with a hairline top highlight (light catching the edge) and an
 * optional status accent along the top border.
 */
export function Card({ children, className, accent }: { children: ReactNode; className?: string; accent?: Level }) {
  const accentColor = accent ? { ok: 'via-ok/50', warn: 'via-warn/70', crit: 'via-crit/80' }[accent] : null
  return (
    <div
      className={cx(
        'relative min-w-0 rounded-xl border border-ink-700/70 bg-gradient-to-b from-ink-850 to-ink-850/70 shadow-card transition-[border-color,box-shadow] duration-200 hover:border-ink-600/90',
        className,
      )}
    >
      <div
        aria-hidden
        className={cx(
          'pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent to-transparent',
          accentColor ?? 'via-white/[0.08]',
        )}
      />
      {children}
    </div>
  )
}

/** Small boxed icon used in card headers and lists. */
export function IconChip({ children, tone = 'neutral' }: { children: ReactNode; tone?: Level | 'neutral' | 'accent' }) {
  const styles = {
    neutral: 'border-ink-600/80 bg-ink-750 text-slate-400',
    accent: 'border-accent/25 bg-accent/10 text-accent',
    ok: 'border-ok/25 bg-ok/10 text-okText',
    warn: 'border-warn/25 bg-warn/10 text-warn',
    crit: 'border-crit/30 bg-crit/10 text-critText',
  }[tone]
  return <span className={cx('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border', styles)}>{children}</span>
}

export function CardHeader({ title, subtitle, icon, right }: { title: string; subtitle?: string; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-ink-700/50 px-5 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        {icon && <IconChip>{icon}</IconChip>}
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-semibold tracking-[-0.005em] text-slate-100">{title}</h3>
          {subtitle && <p className="truncate text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  )
}

/** Uppercase micro-label used to group content. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-[11px] font-medium uppercase tracking-[0.08em] text-slate-500', className)}>{children}</div>
}

/* ---------------------------------------------------------------- Page header */
export function PageHeader({ title, description, actions, eyebrow = 'Monitoring' }: { title: string; description?: string; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Eyebrow className="mb-1.5 text-accent/80">{eyebrow}</Eyebrow>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-slate-50">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/* ---------------------------------------------------------------- Segmented control */
export function Segmented<T>({ options, value, onChange, render, label }: { options: T[]; value: T; onChange: (v: T) => void; render: (v: T) => string; label?: string }) {
  return (
    <div className="flex rounded-lg border border-ink-700 bg-ink-900/60 p-0.5" role="tablist" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={i}
          role="tab"
          aria-selected={o === value}
          onClick={() => onChange(o)}
          className={cx(
            'rounded-md px-3 py-1 text-xs font-medium transition-all duration-150',
            o === value ? 'bg-ink-700 text-slate-50 shadow-sm ring-1 ring-inset ring-white/[0.06]' : 'text-slate-400 hover:text-slate-200',
          )}
        >
          {render(o)}
        </button>
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- Button */
type BtnVariant = 'primary' | 'ghost' | 'danger' | 'subtle'
export function Button({
  children,
  variant = 'subtle',
  loading,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }) {
  const styles: Record<BtnVariant, string> = {
    primary: 'bg-accent text-white hover:bg-[#5b7bff] border-transparent shadow-[0_1px_0_0_rgba(255,255,255,0.15)_inset,0_4px_14px_-4px_rgba(109,140,255,0.5)]',
    subtle: 'bg-ink-750 text-slate-200 hover:bg-ink-700 border-ink-600',
    ghost: 'bg-transparent text-slate-300 hover:bg-ink-750 border-transparent',
    danger: 'bg-transparent text-critText hover:bg-crit/10 border-crit/40',
  }
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        styles[variant],
        className,
      )}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------- Animated number */
/** Smoothly tweens between real values so live updates read as motion, not flicker. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (v: number) => string; className?: string }) {
  const mv = useMotionValue(value)
  const [display, setDisplay] = useState(value)
  useEffect(() => {
    const controls = animate(mv, value, { duration: 0.6, ease: [0.22, 1, 0.36, 1], onUpdate: setDisplay })
    return () => controls.stop()
  }, [value, mv])
  return <span className={cx('tabular-nums', className)}>{format(display)}</span>
}

/* ---------------------------------------------------------------- Status badges */
const levelStyles: Record<Level, string> = {
  ok: 'bg-ok/10 text-okText ring-ok/30',
  warn: 'bg-warn/10 text-warn ring-warn/30',
  crit: 'bg-crit/10 text-critText ring-crit/40',
}

export function Badge({ level, children, icon }: { level: Level | 'neutral'; children: ReactNode; icon?: ReactNode }) {
  const style = level === 'neutral' ? 'bg-slate-500/10 text-slate-300 ring-slate-500/30' : levelStyles[level]
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset', style)}>
      {icon}
      {children}
    </span>
  )
}

export function TargetStatusBadge({ status }: { status: TargetStatus }) {
  switch (status) {
    case 'UP':
      return <Badge level="ok" icon={<CheckCircle2 className="h-3 w-3" />}>Up</Badge>
    case 'DEGRADED':
      return <Badge level="warn" icon={<AlertTriangle className="h-3 w-3" />}>Degraded</Badge>
    case 'DOWN':
      return <Badge level="crit" icon={<XCircle className="h-3 w-3" />}>Down</Badge>
    default:
      return <Badge level="neutral" icon={<CircleDashed className="h-3 w-3" />}>Pending</Badge>
  }
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  if (severity === 'CRITICAL') return <Badge level="crit" icon={<OctagonAlert className="h-3 w-3" />}>Critical</Badge>
  if (severity === 'WARNING') return <Badge level="warn" icon={<AlertTriangle className="h-3 w-3" />}>Warning</Badge>
  return <Badge level="neutral" icon={<Info className="h-3 w-3" />}>Info</Badge>
}

export function SeverityIcon({ severity, className }: { severity: Severity; className?: string }) {
  if (severity === 'CRITICAL') return <OctagonAlert className={cx('text-critText', className)} />
  if (severity === 'WARNING') return <AlertTriangle className={cx('text-warn', className)} />
  return <Info className={cx('text-s1', className)} />
}

export const overallLevel = (s: OverallStatus): Level => (s === 'CRITICAL' ? 'crit' : s === 'WARNING' ? 'warn' : 'ok')

/** Pulsing status dot */
export function StatusDot({ level, pulse = true, size = 'md' }: { level: Level | 'neutral'; pulse?: boolean; size?: 'sm' | 'md' }) {
  const color = { ok: 'bg-ok', warn: 'bg-warn', crit: 'bg-crit', neutral: 'bg-slate-500' }[level]
  const dim = size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5'
  return (
    <span className={cx('relative inline-flex shrink-0', dim)}>
      {pulse && level !== 'neutral' && <span className={cx('absolute inline-flex h-full w-full rounded-full opacity-60 animate-ping2', color)} />}
      <span className={cx('relative inline-flex rounded-full', dim, color)} />
    </span>
  )
}

/** "LIVE" badge: shows data is streaming (or stale/offline when polling fails). */
export function LiveBadge({ stale }: { stale?: boolean }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]',
        stale ? 'border-crit/40 bg-crit/10 text-critText' : 'border-ok/30 bg-ok/10 text-okText',
      )}
    >
      <StatusDot level={stale ? 'crit' : 'ok'} size="sm" pulse={!stale} />
      {stale ? 'Stale' : 'Live'}
    </span>
  )
}

/* ---------------------------------------------------------------- Progress bar */
export function UsageBar({ value, level, markers = [] }: { value: number; level: Level; markers?: number[] }) {
  const color = { ok: 'from-s1/70 to-s1', warn: 'from-warn/70 to-warn', crit: 'from-crit/70 to-crit' }[level]
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-ink-700/80" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out', color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      {markers.map((m) => (
        <span key={m} className="absolute top-0 h-full w-px bg-ink-950/80" style={{ left: `${m}%` }} title={`Threshold ${m}%`} />
      ))}
    </div>
  )
}

/* ---------------------------------------------------------------- Loading & empty states */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cx('relative overflow-hidden rounded-lg bg-ink-750/80', className)}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
    </div>
  )
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-ink-600 bg-gradient-to-b from-ink-750 to-ink-800 text-slate-400 shadow-card">{icon}</div>
      <p className="text-sm font-medium text-slate-200">{title}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="mb-5 flex items-center gap-3 rounded-xl border border-crit/40 bg-crit/10 px-4 py-3 text-sm text-critText">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <Button variant="danger" onClick={onRetry} className="py-1 text-xs">
          Retry
        </Button>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- Key/value row */
export function KV({ label, value, mono }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className={cx('truncate text-right text-slate-200', mono && 'font-mono text-xs')}>{value}</span>
    </div>
  )
}
