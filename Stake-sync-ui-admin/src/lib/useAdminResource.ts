import { useCallback, useEffect, useState } from 'react'
import { api, apiEnabled } from './api'
import { useToast } from '../toast/context'

/** API-backed page data. An unset API produces the screen's real empty state. */
export function useAdminResource<T>(path: string, empty: T) {
  const toast = useToast()
  const [data, setData] = useState<T>(empty)
  const [loading, setLoading] = useState(apiEnabled)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!apiEnabled) {
      setData(empty)
      setLoading(false)
      return
    }
    const ctrl = new AbortController()
    setLoading(true)
    api<T>(path, { signal: ctrl.signal })
      .then(setData)
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setData(empty)
        toast({ tone: 'error', title: 'Couldn’t load this page', body: e instanceof Error ? e.message : 'Please try again.' })
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false))
    return () => ctrl.abort()
    // `empty` is a stable module-level fallback supplied by each page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick, toast])

  const refresh = useCallback(() => setTick((n) => n + 1), [])
  return { data, setData, loading, refresh }
}
