import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type CreatedOrg, type Session, type WalletPath } from './context'

// Placeholder session kept in localStorage until the backend auth module exists.
const KEY = 'stakesync.session'

function load(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

function save(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked: session lasts for this tab only
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(load)

  const update = useCallback((s: Session | null) => {
    save(s)
    setSession(s)
  }, [])

  const value = useMemo(
    () => ({
      session,
      signIn: (email: string) =>
        update({
          name: 'Ladipo Samuel',
          username: 'ladipo',
          email,
          bio: 'Backend engineer in Lagos. Writing Solana programs after hours.',
          onboarded: true,
          walletPath: 'connect',
        }),
      signUp: (email: string) => update({ name: '', email, onboarded: false }),
      setProfile: (name: string, username: string) => session && update({ ...session, name, username }),
      updateProfile: (changes: Partial<Session>) => session && update({ ...session, ...changes }),
      completeOnboarding: (walletPath: WalletPath) => session && update({ ...session, onboarded: true, walletPath }),
      joinOrg: (slug: string) =>
        session && update({ ...session, joinedOrgs: [...new Set([...(session.joinedOrgs ?? []), slug])] }),
      createOrg: (org: CreatedOrg) => session && update({ ...session, createdOrgs: [...(session.createdOrgs ?? []), org] }),
      signOut: () => update(null),
    }),
    [session, update],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
