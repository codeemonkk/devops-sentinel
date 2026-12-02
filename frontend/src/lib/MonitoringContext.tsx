import { createContext, useContext, type ReactNode } from 'react'
import { api, type MetricSample, type MonitorSettings, type Overview } from './api'
import { usePolling } from './hooks'

interface MonitoringState {
  overview: Overview | null
  history: MetricSample[]
  settings: MonitorSettings | null
  error: string | null
  loading: boolean
  refreshAll: () => Promise<void>
  setSettings: (s: MonitorSettings) => void
}

const Ctx = createContext<MonitoringState | null>(null)

/**
 * Single polling source shared by every page, so the status indicator, the
 * "last updated" timestamp and all charts stay consistent.
 */
export function MonitoringProvider({ children }: { children: ReactNode }) {
  const settingsQ = usePolling(api.settings, 30_000)
  const intervalMs = Math.max(1000, (settingsQ.data?.collection_interval_seconds ?? 3) * 1000)
  const overviewQ = usePolling(api.overview, intervalMs)
  const historyQ = usePolling(() => api.history(15), intervalMs)

  const value: MonitoringState = {
    overview: overviewQ.data,
    history: historyQ.data?.samples ?? [],
    settings: settingsQ.data,
    error: overviewQ.error ?? historyQ.error,
    loading: overviewQ.loading,
    refreshAll: async () => {
      await Promise.all([overviewQ.refresh(), historyQ.refresh(), settingsQ.refresh()])
    },
    setSettings: (s) => settingsQ.setData(s),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useMonitoring() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useMonitoring must be used inside MonitoringProvider')
  return v
}
