import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiEnabled } from './api'

export interface Page<T> {
  items: T[]
  /** Opaque cursor for the next page; null on the last page */
  next: string | null
}

/**
 * Loads an admin list one page at a time (`?cursor=…&limit=…`), so long histories never load in full.
 * Changing `path` (for example a filter in its query) starts again from the first page.
 */
export function usePaged<T>(path: string, limit = 25) {
  // Items remember which list they came from: after a filter or tab change, the old rows must
  // never render (even for one frame) under the new list's layout.
  const [state, setState] = useState<{ key: string; items: T[] } | null>(null)
  const [next, setNext] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [tick, setTick] = useState(0)
  const ctrl = useRef<AbortController | null>(null)

  const url = useCallback((cursor: string | null) => `${path}${path.includes('?') ? '&' : '?'}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, [path, limit])
  const key = `${path}|${limit}`
  const items = state && state.key === key ? state.items : null

  useEffect(() => {
    setState(null)
    setNext(null)
    setError('')
    if (!apiEnabled) return setError('The admin API isn’t configured.')
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    api<Page<T>>(url(null), { signal: c.signal })
      .then((p) => {
        setState({ key, items: p.items })
        setNext(p.next)
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'Couldn’t load this list.')
      })
    return () => c.abort()
  }, [url, key, tick])

  const loadMore = useCallback(() => {
    if (!next || loadingMore) return
    setLoadingMore(true)
    const c = ctrl.current
    api<Page<T>>(url(next), { signal: c?.signal })
      .then((p) => {
        setState((prev) => (prev && prev.key === key ? { key, items: [...prev.items, ...p.items] } : prev))
        setNext(p.next)
        setError('')
      })
      .catch((e) => {
        if (!c?.signal.aborted) setError(e instanceof Error ? e.message : 'Couldn’t load more.')
      })
      .finally(() => setLoadingMore(false))
  }, [next, loadingMore, url, key])

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  return { items, hasMore: Boolean(next) && items !== null, loadMore, loadingMore, error, refresh }
}
