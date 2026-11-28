import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import type { Notice } from '../data/types'
import { api } from '../lib/api'
import { InboxContext } from './context'

let seq = 0
const newestFirst = (list: Notice[]) => [...list].sort((a, b) => b.at.localeCompare(a.at))
// Finishes already celebrated (or seen before the feature shipped) on this device.
const SEEN_KEY = 'ss-finishes-seen'
const readSeen = (): Set<string> | null => {
  try {
    const raw = localStorage.getItem(SEEN_KEY)
    return raw ? new Set<string>(JSON.parse(raw)) : null
  } catch {
    return null
  }
}
const writeSeen = (ids: Set<string>) => {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-200)))
  } catch {
    // Storage full or blocked: the pop-up may repeat once, which is harmless.
  }
}

/**
 * The bell's inbox, loaded from GET /notifications and re-read every minute.
 * In-app actions add local entries too.
 */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { live } = useAuth()
  const [items, setItems] = useState<Notice[]>([])
  // Unread across everything the server holds. The list loads only the newest page, so counting that page undercounts.
  const [serverUnread, setServerUnread] = useState(0)
  const [finish, setFinish] = useState<Notice | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items

  useEffect(() => {
    if (!live) return
    let alive = true
    const load = () =>
      api<{ items: Notice[]; unread: number }>('/notifications')
        .then((r) => {
          if (!alive) return
          setServerUnread(r.unread)
          // Celebrate a finish once. The first time on a device, existing notices are marked seen, not shown.
          const finishes = r.items.filter((n) => n.kind === 'completed' && n.rank)
          const seen = readSeen()
          // Keyed by id and by link: the "you finished" notice at the end and the settlement notice two days
          // later share a link, so one finish celebrates once.
          const keys = (n: Notice) => [n.id, ...(n.href ? [n.href] : [])]
          if (!seen) {
            writeSeen(new Set(finishes.flatMap(keys)))
          } else {
            const fresh = finishes.filter((n) => !keys(n).some((k) => seen.has(k)))
            if (fresh.length) {
              const next = newestFirst(fresh)[0]
              setFinish(next)
            }
            const all = finishes.flatMap(keys)
            if (all.some((k) => !seen.has(k))) writeSeen(new Set([...seen, ...all]))
          }
          // Keep local entries (toasts recorded this session) that the server doesn't know about.
          setItems((all) => newestFirst([...r.items, ...all.filter((n) => n.id.startsWith('local-'))]).slice(0, 50))
        })
        .catch(() => {
          // The bell just keeps what it has; nothing to interrupt the person with.
        })
    void load()
    const t = window.setInterval(load, 60_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [live])

  const add = useCallback((n: Omit<Notice, 'id' | 'at' | 'unread'>) => {
    seq += 1
    setItems((all) => [{ ...n, id: `local-${seq}`, at: new Date().toISOString(), unread: true }, ...all].slice(0, 50))
  }, [])
  const markAll = useCallback(() => {
    setItems((all) => all.map((n) => ({ ...n, unread: false })))
    setServerUnread(0)
    if (live) void api('/notifications/read-all', { method: 'POST' }).catch(() => {})
  }, [live])
  const markOne = useCallback(
    (id: string) => {
      const hit = itemsRef.current.find((n) => n.id === id)
      if (hit?.unread && !id.startsWith('local-')) setServerUnread((c) => Math.max(0, c - 1))
      setItems((all) => all.map((n) => (n.id === id ? { ...n, unread: false } : n)))
      if (live && !id.startsWith('local-')) void api('/notifications/read', { method: 'POST', body: { ids: [id] } }).catch(() => {})
    },
    [live],
  )

  const dismissFinish = useCallback(() => setFinish(null), [])
  const localUnread = items.filter((n) => n.unread && n.id.startsWith('local-')).length
  const value = useMemo(
    () => ({ items, unread: serverUnread + localUnread, add, markAll, markOne, finish, dismissFinish }),
    [items, serverUnread, localUnread, add, markAll, markOne, finish, dismissFinish],
  )
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}
