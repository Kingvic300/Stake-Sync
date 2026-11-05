import { useCallback, useEffect, useState } from 'react'
import { api, apiEnabled } from './api'

/** Loads one admin API resource, with an error and a refresh. */
export function useAdminData<T>(path: string, what: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!apiEnabled) {
      setData(null)
      setError('The admin API isn’t configured.')
      return
    }
    const ctrl = new AbortController()
    api<T>(path, { signal: ctrl.signal })
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e) => {
        if (ctrl.signal.aborted) return
        setError(e instanceof Error ? e.message : `Couldn’t load ${what}.`)
      })
    return () => ctrl.abort()
  }, [path, what, tick])

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, refresh }
}
