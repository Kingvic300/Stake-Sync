import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import type { Notice } from '../data/types'
import { api } from '../lib/api'
import { InboxContext } from './context'

let seq = 0
const newestFirst = (list: Notice[]) => [...list].sort((a, b) => b.at.localeCompare(a.at))

/**
 * The bell's inbox, loaded from GET /notifications and re-read every minute.
 * In-app actions add local entries too.
 */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { live } = useAuth()
  const [items, setItems] = useState<Notice[]>([])
  // Unread across everything the server holds. The list loads only the newest page, so counting that page undercounts.
  const [serverUnread, setServerUnread] = useState(0)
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

  const localUnread = items.filter((n) => n.unread && n.id.startsWith('local-')).length
  const value = useMemo(() => ({ items, unread: serverUnread + localUnread, add, markAll, markOne }), [items, serverUnread, localUnread, add, markAll, markOne])
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}
