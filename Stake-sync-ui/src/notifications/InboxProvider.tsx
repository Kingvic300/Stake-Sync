import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { notices } from '../data/mock'
import type { Notice } from '../data/types'
import { InboxContext } from './context'

let seq = 0

/** The bell's inbox: seeded from the API in production, and every in-app action adds to it. */
export function InboxProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Notice[]>(() => [...notices].sort((a, b) => b.at.localeCompare(a.at)))

  const add = useCallback((n: Omit<Notice, 'id' | 'at' | 'unread'>) => {
    seq += 1
    setItems((all) => [{ ...n, id: `local-${seq}`, at: new Date().toISOString(), unread: true }, ...all].slice(0, 50))
  }, [])
  const markAll = useCallback(() => setItems((all) => all.map((n) => ({ ...n, unread: false }))), [])
  const markOne = useCallback((id: string) => setItems((all) => all.map((n) => (n.id === id ? { ...n, unread: false } : n))), [])

  const value = useMemo(() => ({ items, unread: items.filter((n) => n.unread).length, add, markAll, markOne }), [items, add, markAll, markOne])
  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}
