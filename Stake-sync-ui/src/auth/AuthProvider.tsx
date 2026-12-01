import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, apiEnabled, bindSession } from '../lib/api'
import { network } from '../lib/network'
import { reportError } from '../lib/report'
import { AuthContext, type ApiUser, type AuthResult, type ProfileChanges, type Session, type WalletPath } from './context'

// The session holds the API tokens plus a copy of the profile so screens render at once.
// One session per network: each network has its own API and accounts.
const KEY = `stakesync.session.${network.id}`
const LEGACY = 'stakesync.session'

function load(): Session | null {
  try {
    // The main API used to be labelled devnet/mainnet and is Stellar now: keep people signed in.
    const get = (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k)
    const legacy = network.id === 'stellar' ? (get('stakesync.session.mainnet') ?? get('stakesync.session.devnet') ?? get(LEGACY)) : null
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY) ?? legacy
    const s = raw ? (JSON.parse(raw) as Session) : null
    // Sessions without tokens are from the old offline demo; they can't call the API.
    return s?.accessToken ? s : null
  } catch {
    return null
  }
}

function save(s: Session | null) {
  try {
    localStorage.removeItem(KEY)
    sessionStorage.removeItem(KEY)
    localStorage.removeItem(LEGACY)
    sessionStorage.removeItem(LEGACY)
    // "Keep me logged in" unticked: forget the session when the tab closes.
    if (s) (s.remember === false ? sessionStorage : localStorage).setItem(KEY, JSON.stringify(s))
  } catch {
    // storage blocked: session lasts for this tab only
  }
}

/** The profile fields of a session, from what the API says about this person. */
function fromUser(u: ApiUser, base: Partial<Session> = {}): Session {
  return {
    ...base,
    // A new email account picks its display name during onboarding.
    name: !u.onboarded && base.name === '' ? '' : u.name,
    username: u.handle,
    email: u.email ?? '',
    emailVerified: u.emailVerified,
    bio: u.bio ?? undefined,
    theme: u.profileTheme ?? 'ink',
    socials: { x: u.socials?.x ?? undefined, linkedin: u.socials?.linkedin ?? undefined, instagram: u.socials?.instagram ?? undefined },
    socialPromptAt: u.socialPromptAt ?? undefined,
    avatar: u.avatarUrl ?? undefined,
    onboarded: u.onboarded,
    walletPath: u.fundingPreference === 'wallet' ? 'connect' : u.fundingPreference === 'local' ? 'local' : base.walletPath,
    connected: u.connected.filter((c) => c.status !== 'revoked').map((c) => c.provider),
    needsReconnect: u.connected.filter((c) => c.status === 'needs_reconnect').map((c) => c.provider),
    wallets: u.wallets.filter((w) => w.verified).map((w) => w.address),
    embeddedWallets: u.wallets.filter((w) => w.verified && w.kind === 'embedded').map((w) => w.address),
  }
}

async function dataUrlFile(url: string) {
  const blob = await (await fetch(url)).blob()
  return new File([blob], 'avatar.jpg', { type: blob.type || 'image/jpeg' })
}

/**
 * A wallet app's in-app browser doesn't share storage with the browser someone signed in from, so the
 * link that opens it carries a one-time `handoff` code. Exchange it for a session before the app renders.
 */
export async function redeemHandoff() {
  const url = new URL(location.href)
  const code = url.searchParams.get('handoff')
  if (!code) return
  url.searchParams.delete('handoff')
  history.replaceState(history.state, '', url)
  // Redeem even with a saved session: the wallet's browser may still hold an older sign-in or another account.
  if (!apiEnabled) return
  try {
    const r = await api<AuthResult>('/auth/handoff/redeem', { method: 'POST', body: { token: code }, token: '' })
    save({ ...fromUser(r.user), accessToken: r.accessToken, refreshToken: r.refreshToken })
  } catch {
    // Expired or already used: they sign in as usual.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(load)

  const update = useCallback((s: Session | null) => {
    save(s)
    setSession(s)
  }, [])

  // API requests read the latest tokens from storage and refresh them in place. Bound during the
  // first render, before any child's effects run, so their first requests already carry the token.
  const updateRef = useRef(update)
  useEffect(() => {
    updateRef.current = update
  }, [update])
  useState(() =>
    bindSession({
      get: load,
      update: (tokens) => {
        const s = load()
        if (s) updateRef.current({ ...s, ...tokens })
      },
      expire: () => updateRef.current(null),
    }),
  )

  /** Merges the API's view of the profile into whatever session is current now. */
  const sync = useCallback(
    (u: ApiUser) => {
      const s = load()
      if (!s?.accessToken) return
      // Finished onboarding here but the server never heard: say so again instead of sending them back.
      if (s.onboarded && !u.onboarded) {
        update({ ...fromUser(u, s), onboarded: true })
        api<ApiUser>('/me', { method: 'PATCH', body: { onboarded: true } }).catch((e) => reportError(e, { where: 'resend onboarded' }))
        return
      }
      update(fromUser(u, s))
    },
    [update],
  )

  const refreshUser = useCallback(async () => {
    if (!apiEnabled || !load()?.accessToken) return
    sync(await api<ApiUser>('/me'))
  }, [sync])

  // Pick up changes made on another device since this session was saved.
  useEffect(() => {
    if (!apiEnabled || !load()?.accessToken) return
    api<ApiUser>('/me')
      .then(sync)
      .catch(() => {
        // Offline or signed out elsewhere: the saved copy stays until the next request decides.
      })
  }, [sync])

  const value = useMemo(() => {
    const live = apiEnabled && Boolean(session?.accessToken)

    async function updateProfile(changes: ProfileChanges) {
      if (!session) return
      const before = session
      update({ ...session, ...changes })
      if (!live) return
      try {
        const body: Record<string, string> = {}
        if (changes.name !== undefined && changes.name !== before.name) body.name = changes.name
        if (changes.username !== undefined && changes.username !== before.username) body.handle = changes.username
        if (changes.bio !== undefined && changes.bio !== (before.bio ?? '')) body.bio = changes.bio
        if (changes.theme !== undefined && changes.theme !== (before.theme ?? 'ink')) body.profileTheme = changes.theme
        if (Object.keys(body).length) sync(await api<ApiUser>('/me', { method: 'PATCH', body }))
        if (changes.avatar?.startsWith('data:')) {
          const form = new FormData()
          form.append('file', await dataUrlFile(changes.avatar))
          sync(await api<ApiUser>('/me/avatar', { method: 'POST', body: form }))
        }
        // Removed in the editor: delete it on the server too.
        if ('avatar' in changes && !changes.avatar && before.avatar) sync(await api<ApiUser>('/me/avatar', { method: 'DELETE' }))
      } catch (e) {
        // Put back what the server has, and let the screen say why.
        const s = load()
        if (s) update({ ...s, name: before.name, username: before.username, bio: before.bio, theme: before.theme, avatar: before.avatar })
        throw e
      }
    }

    return {
      session,
      live,
      applyAuth: (r: AuthResult, opts: { remember?: boolean; blankName?: boolean } = {}) =>
        update({
          ...fromUser(r.user, { name: opts.blankName ? '' : undefined }),
          remember: opts.remember,
          accessToken: r.accessToken,
          refreshToken: r.refreshToken,
        }),
      refreshUser,
      setProfile: (name: string, username: string) => session && update({ ...session, name, username }),
      updateProfile,
      completeOnboarding: (walletPath: WalletPath, interests?: string[]) => {
        if (!session) return
        update({ ...session, onboarded: true, walletPath })
        // "Onboarded" goes on its own so nothing else in the request can stop it from being saved;
        // if it still doesn't land, the next load resends it (see sync).
        api<ApiUser>('/me', { method: 'PATCH', body: { onboarded: true } })
          .then(sync)
          .catch((e) => reportError(e, { where: 'complete onboarding' }))
        api<ApiUser>('/me', { method: 'PATCH', body: { fundingPreference: walletPath === 'connect' ? 'wallet' : 'local', ...(interests?.length ? { interests } : {}) } }).catch((e) =>
          reportError(e, { where: 'save onboarding preferences' }),
        )
      },
      signOut: () => {
        // End the session on the server too, so a copied token stops working. Signing out never waits on it.
        api('/auth/logout', { method: 'POST' }).catch(() => {})
        update(null)
      },
    }
  }, [session, update, sync, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
