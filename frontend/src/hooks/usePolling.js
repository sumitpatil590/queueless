import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { realtime } from '../realtime'

/**
 * Loads data on mount and keeps it fresh.
 *  - Real-time: when the WebSocket is connected the server pushes "changed" pings and we re-fetch instantly.
 *  - Fallback: plain polling (default every 3s). While the socket is healthy polling slows to a 20s safety net.
 * Pauses while the tab is hidden. `reload()` can be called after any action to refresh instantly.
 */
export function usePolling(fetcher, { interval = 3000, enabled = true, live = true, deps = [] } = {}) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const alive = useRef(true)
  const socketUp = useSyncExternalStore(realtime.subscribeStatus, realtime.getStatus)
  const effectiveInterval = live && socketUp ? Math.max(interval, 20000) : interval

  const reload = useCallback(async () => {
    try {
      const result = await fetcherRef.current()
      if (!alive.current) return
      setData(result)
      setError(null)
    } catch (e) {
      if (alive.current) setError(e)
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    alive.current = true
    if (!enabled) return undefined
    setLoading(true)
    reload()
    const tick = () => { if (document.visibilityState === 'visible') reload() }
    const id = setInterval(tick, effectiveInterval)
    document.addEventListener('visibilitychange', tick)

    let debounce = null
    const off = live
      ? realtime.subscribe(() => {
          clearTimeout(debounce)
          debounce = setTimeout(tick, 120) // collapse bursts of events into one refresh
        })
      : () => {}

    return () => {
      alive.current = false
      clearInterval(id)
      clearTimeout(debounce)
      off()
      document.removeEventListener('visibilitychange', tick)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, effectiveInterval, live, reload, ...deps])

  return { data, error, loading, reload, setData }
}
