import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Polls an async loader at a fixed interval. Keeps the last good data while a
 * refresh is in flight and exposes the latest error. Pauses while the tab is hidden.
 */
export function usePolling<T>(loader: () => Promise<T>, intervalMs: number, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const refresh = useCallback(async () => {
    try {
      const d = await loaderRef.current()
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let timer: number | undefined
    let cancelled = false
    const tick = async () => {
      if (!document.hidden) await refresh()
      if (!cancelled) timer = window.setTimeout(tick, intervalMs)
    }
    tick()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, refresh, ...deps])

  return { data, error, loading, refresh, setData }
}

/** Re-renders every `ms` so relative timestamps ("5s ago") stay fresh. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}
