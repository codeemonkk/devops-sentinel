import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, BookOpen, ChevronRight, Cpu, Gauge, Globe, LayoutDashboard, Menu, RefreshCw, Server, Settings, ShieldCheck, X } from 'lucide-react'
import { useMonitoring } from '../lib/MonitoringContext'
import { useNow } from '../lib/hooks'
import { clockTime, timeAgo } from '../lib/format'
import { Eyebrow, LiveBadge, cx, overallLevel, StatusDot } from './ui'

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/system', label: 'System', icon: Cpu },
  { to: '/applications', label: 'Applications', icon: Globe },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

function Brand() {
  return (
    <div className="flex items-center gap-3 px-2">
      <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-accent/30 bg-gradient-to-b from-accent/20 to-accent/5 shadow-[0_0_24px_-6px_rgba(109,140,255,0.6)]">
        <ShieldCheck className="text-accent" style={{ width: 18, height: 18 }} />
      </div>
      <div className="leading-tight">
        <div className="text-[15px] font-semibold tracking-[-0.01em] text-slate-50">DevOps Sentinel</div>
        <div className="text-[11px] text-slate-500">Observability Platform</div>
      </div>
    </div>
  )
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { overview, settings, error } = useMonitoring()
  const activeAlerts = overview?.alerts.active_total ?? 0
  const critical = (overview?.alerts.active_critical ?? 0) > 0
  const level = overview ? overallLevel(overview.overall_status) : 'neutral'
  return (
    <div className="flex h-full flex-col">
      <div className="py-5">
        <Brand />
      </div>
      <Eyebrow className="px-3 pb-2 text-slate-600">Monitoring</Eyebrow>
      <nav className="flex flex-col gap-0.5" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150',
                isActive ? 'bg-gradient-to-r from-ink-750 to-ink-800/40 text-slate-50' : 'text-slate-400 hover:bg-ink-800/70 hover:text-slate-200',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-indicator" className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-accent shadow-[0_0_10px_rgba(109,140,255,0.8)]" />}
                <Icon className={cx('h-4 w-4 transition-colors', isActive ? 'text-accent' : 'text-slate-500 group-hover:text-slate-300')} />
                <span className="flex-1 font-medium">{label}</span>
                {label === 'Alerts' && activeAlerts > 0 && (
                  <span className={cx('min-w-[20px] rounded-md px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums', critical ? 'bg-crit/20 text-critText' : 'bg-warn/15 text-warn')}>
                    {activeAlerts}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <Eyebrow className="mt-7 px-3 pb-2 text-slate-600">Integrations</Eyebrow>
      <div className="flex flex-col gap-0.5">
        <a href="/docs" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-ink-800/70 hover:text-slate-200">
          <BookOpen className="h-4 w-4 text-slate-500" /> API Docs
        </a>
        <a href="/metrics" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 transition-colors hover:bg-ink-800/70 hover:text-slate-200">
          <Gauge className="h-4 w-4 text-slate-500" /> Prometheus metrics
        </a>
      </div>

      <div className="mt-auto rounded-xl border border-ink-700/80 bg-gradient-to-b from-ink-850 to-ink-900 p-3.5">
        <div className="flex items-center justify-between">
          <Eyebrow className="text-slate-600">Monitored host</Eyebrow>
          <StatusDot level={error && !overview ? 'crit' : level} size="sm" />
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Server className="h-3.5 w-3.5 shrink-0 text-slate-500" />
          <span className="truncate text-sm font-medium text-slate-200">{overview?.system.hostname ?? '—'}</span>
        </div>
        <div className="mt-0.5 truncate pl-5 text-xs text-slate-500">
          {overview ? `${overview.system.os} ${overview.system.os_release} · ${overview.system.cpu_cores_logical} cores` : 'Connecting…'}
        </div>
        <div className="mt-3 flex items-center justify-between border-t border-ink-700/60 pt-2.5 text-[11px] text-slate-500">
          <span>Sampling every {settings?.collection_interval_seconds ?? '—'}s</span>
          <span className="font-mono text-slate-600">v1.0</span>
        </div>
      </div>
    </div>
  )
}

function StatusPill() {
  const { overview, error } = useMonitoring()
  if (error && !overview) {
    return (
      <span className="flex items-center gap-2 rounded-full border border-crit/40 bg-crit/10 px-3 py-1 text-xs font-medium text-critText">
        <StatusDot level="crit" /> Backend offline
      </span>
    )
  }
  if (!overview) {
    return <span className="rounded-full border border-ink-600 px-3 py-1 text-xs text-slate-400">Connecting…</span>
  }
  const level = overallLevel(overview.overall_status)
  const text = { ok: 'All systems operational', warn: 'Degraded performance', crit: 'Critical issues detected' }[level]
  const style = { ok: 'border-ok/30 bg-ok/10 text-okText', warn: 'border-warn/30 bg-warn/10 text-warn', crit: 'border-crit/40 bg-crit/10 text-critText' }[level]
  return (
    <span className={cx('flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium', style)}>
      <StatusDot level={level} />
      <span className="hidden md:inline">{text}</span>
      <span className="md:hidden">{overview.overall_status}</span>
    </span>
  )
}

/** Thin bar that fills between real data refreshes: makes the polling cadence visible. */
function RefreshCadence() {
  const { overview, settings, error } = useMonitoring()
  if (!overview || error) return null
  const ms = (settings?.collection_interval_seconds ?? 3) * 1000
  return (
    <div className="absolute inset-x-0 bottom-0 h-px overflow-hidden bg-transparent" aria-hidden>
      <motion.div
        key={overview.last_updated}
        className="h-full bg-gradient-to-r from-accent/0 via-accent/60 to-accent/0"
        initial={{ width: '0%' }}
        animate={{ width: '100%' }}
        transition={{ duration: ms / 1000, ease: 'linear' }}
      />
    </div>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const { overview, settings, error, refreshAll } = useMonitoring()
  const [spinning, setSpinning] = useState(false)
  const location = useLocation()
  const now = useNow(1000)

  useEffect(() => setOpen(false), [location.pathname])

  const refresh = async () => {
    setSpinning(true)
    await refreshAll()
    setTimeout(() => setSpinning(false), 400)
  }

  const page = NAV.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))?.label ?? 'Overview'
  const interval = settings?.collection_interval_seconds ?? 3
  // Stale = polling failed, or the newest sample is older than 3 collection intervals.
  const stale = !!error || (overview ? now / 1000 - overview.last_updated > interval * 3 + 2 : false)

  return (
    <div className="min-h-screen text-slate-200">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-ink-700/60 bg-ink-950/70 px-3 pb-4 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-ink-700 bg-ink-900 px-3 pb-4 lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'tween', duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <button className="absolute right-3 top-6 rounded-md p-1 text-slate-400 hover:bg-ink-800" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              <SidebarContent onNavigate={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-ink-700/60 bg-ink-900/75 backdrop-blur-xl">
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <button className="rounded-lg p-1.5 text-slate-400 hover:bg-ink-800 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <nav className="hidden items-center gap-1.5 text-sm sm:flex" aria-label="Breadcrumb">
              <span className="text-slate-500">Sentinel</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-600" />
              <span className="font-medium text-slate-200">{page}</span>
            </nav>
            <span className="mx-1 hidden h-5 w-px bg-ink-700 sm:block" />
            <StatusPill />
            <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
              {overview && <LiveBadge stale={stale} />}
              {overview && (
                <span className="hidden items-center gap-1.5 lg:flex" title={`Refreshes every ${interval}s`}>
                  Updated <span className="font-mono tabular-nums text-slate-300">{clockTime(overview.last_updated)}</span>
                  <span className="text-slate-600">· {timeAgo(overview.last_updated)}</span>
                </span>
              )}
              <button
                onClick={refresh}
                className="rounded-lg border border-ink-700 bg-ink-850 p-1.5 text-slate-400 transition-colors hover:border-ink-600 hover:text-slate-200"
                aria-label="Refresh now"
                title="Refresh now"
              >
                <RefreshCw className={cx('h-3.5 w-3.5', spinning && 'animate-spin')} />
              </button>
            </div>
          </div>
          <RefreshCadence />
        </header>
        <main className="mx-auto min-w-0 max-w-[1440px] px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          <motion.div key={location.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}>
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  )
}
