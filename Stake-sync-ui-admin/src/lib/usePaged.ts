import { useCallback, useEffect, useRef, useState } from 'react'
import { api, apiEnabled } from './api'
import { useToast } from '../toast/context'

export interface Page<T> {
  items: T[]
  /** Opaque cursor for the next page; null on the last page */
  next: string | null
}

/** A page, or (from an API that hasn't been updated yet) a plain array: treated as one last page. */
const asPage = <T,>(r: Page<T> | T[]): Page<T> => (Array.isArray(r) ? { items: r, next: null } : { items: r?.items ?? [], next: r?.next ?? null })

/** The API's largest page. A quiet refresh re-reads at most this many rows. */
const MAX_PAGE = 100

/**
 * Loads an admin list one page at a time (`?cursor=…&limit=…`), so long lists never load in full.
 * Changing `path` (a filter or tab in its query) starts again from the first page; `null` loads nothing.
 * When `revision` changes (the console's periodic refresh, or after a decision) the rows already on
 * screen are re-read quietly, without skeletons and without losing pages the admin opened.
 */
export function usePaged<T>(path: string | null, opts: { limit?: number; revision?: number; notify?: boolean } = {}) {
  const limit = opts.limit ?? 25
  const toast = useToast()
  const notify = opts.notify ?? false
  // Items remember which list they came from: after a filter or tab change, the old rows must
  // never render (even for one frame) under the new list's layout.
  const [state, setState] = useState<{ key: string; items: T[]; next: string | null } | null>(null)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [tick, setTick] = useState(0)
  const ctrl = useRef<AbortController | null>(null)
  const loaded = useRef(0)

  const key = path ? `${path}|${limit}` : ''
  const current = state && state.key === key ? state : null
  const items = current?.items ?? null
  loaded.current = items?.length ?? 0

  const url = useCallback((n: number, cursor: string | null) => (path ? `${path}${path.includes('?') ? '&' : '?'}limit=${n}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}` : ''), [path])

  // First page whenever the list itself changes.
  useEffect(() => {
    setState(null)
    setError('')
    if (!path) return
    if (!apiEnabled) return setError('The admin API isn’t configured.')
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    api<Page<T> | T[]>(url(limit, null), { signal: c.signal })
      .then((r) => {
        const p = asPage(r)
        setState({ key, items: p.items, next: p.next })
      })
      .catch((e) => {
        if (c.signal.aborted) return
        setError(e instanceof Error ? e.message : 'Couldn’t load this list.')
        if (notify) toast({ tone: 'error', title: 'Couldn’t load data', body: e instanceof Error ? e.message : 'Try again.' })
      })
    return () => c.abort()
  }, [path, key, limit, url, tick, notify, toast])

  // Quiet refresh of what's on screen.
  const revision = opts.revision ?? 0
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    if (!path || !apiEnabled || !loaded.current) return
    const c = new AbortController()
    api<Page<T> | T[]>(url(Math.min(MAX_PAGE, Math.max(limit, loaded.current)), null), { signal: c.signal })
      .then((r) => {
        const p = asPage(r)
        setState((prev) => (prev && prev.key === key ? { key, items: p.items, next: p.next } : prev))
      })
      .catch(() => undefined)
    return () => c.abort()
    // Only the revision triggers this; path changes reload from the top above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision])

  const next = current?.next ?? null
  const loadMore = useCallback(() => {
    if (!next || loadingMore) return
    setLoadingMore(true)
    const c = ctrl.current
    api<Page<T> | T[]>(url(limit, next), { signal: c?.signal })
      .then((r) => {
        const p = asPage(r)
        setState((prev) => (prev && prev.key === key ? { key, items: [...prev.items, ...p.items], next: p.next } : prev))
        setError('')
      })
      .catch((e) => {
        if (!c?.signal.aborted) setError(e instanceof Error ? e.message : 'Couldn’t load more.')
      })
      .finally(() => setLoadingMore(false))
  }, [next, loadingMore, url, key, limit])

  /** Edit the loaded rows in place (for example drop one that was just decided). */
  const setItems = useCallback(
    (f: (items: T[]) => T[]) => setState((prev) => (prev && prev.key === key ? { ...prev, items: f(prev.items) } : prev)),
    [key],
  )

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  return { items, data: items, loading: Boolean(path) && items === null && !error, hasMore: Boolean(next), loadMore, loadingMore, error, refresh, setItems }
}

export type PagedList<T> = ReturnType<typeof usePaged<T>>
