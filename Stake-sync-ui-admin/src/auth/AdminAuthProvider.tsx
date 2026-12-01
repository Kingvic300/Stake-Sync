import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, apiEnabled, bindSession } from '../lib/api'
import { AdminAuthContext, type AdminSession } from './context'

// Kept in localStorage, so the sign-in survives closing the tab and is shared by every admin tab.
// The server ends it after 30 days without use. Signing out in one tab signs out all of them.
const KEY = 'stakesync.admin'

function parse(raw: string | null): AdminSession | null {
  if (!raw || !apiEnabled) return null
  try {
    const session = JSON.parse(raw) as AdminSession
    return typeof session.accessToken === 'string' && session.accessToken.length > 0 ? session : null
  } catch {
    return null
  }
}

function load(): AdminSession | null {
  try {
    const stored = parse(localStorage.getItem(KEY))
    if (stored) return stored
    // A sign-in from before sessions were shared between tabs.
    const old = parse(sessionStorage.getItem(KEY))
    if (old) localStorage.setItem(KEY, JSON.stringify(old))
    return old
  } catch {
    return null
  }
}

function save(session: AdminSession | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session))
    else localStorage.removeItem(KEY)
    sessionStorage.removeItem(KEY)
  } catch {
    // storage blocked: this tab only
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(load)
  const current = useRef(session)
  useLayoutEffect(() => {
    current.current = session
    bindSession({
      get: () => current.current,
      // What another tab may have saved since (a newer token after its refresh).
      stored: load,
      update: (t) => {
        // Saved at once, before the refresh lock is released, so other tabs never reuse an old token.
        const next = current.current ? { ...current.current, ...t } : null
        current.current = next
        save(next)
        setSession(next)
      },
      expire: () => {
        save(null)
        setSession(null)
      },
    })
  }, [session])

  useEffect(() => save(session), [session])

  // Another tab signed in, refreshed or signed out.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY) return
      const next = parse(e.newValue)
      current.current = next
      setSession(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(
    () => ({
      session,
      signIn: (s: AdminSession) => {
        if (!apiEnabled || !s.accessToken) return
        save(s)
        setSession(s)
      },
      signOut: () => {
        // End the session on the server too, so the token stops working everywhere.
        if (apiEnabled && session?.accessToken) void api('/auth/logout', { method: 'POST' }).catch(() => undefined)
        save(null)
        setSession(null)
      },
    }),
    [session],
  )
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>
}
