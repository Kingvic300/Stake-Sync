import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { participations, wallet } from '../data/mock'
import { api } from '../lib/api'
import { LedgerContext } from './ledger-context'

const round = (n: number) => Math.round(n * 100) / 100

interface WalletSummary {
  available: number
  locked: number
  claimable: number
  forfeited: number
  lifetimeRewards: number
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { live } = useAuth()
  // With the API, start empty rather than showing sample numbers as if they were real.
  const [s, set] = useState(() => ({
    available: live ? 0 : wallet.available,
    locked: live ? 0 : wallet.locked,
    claimable: live ? 0 : wallet.claimable,
    forfeited: live ? 0 : wallet.forfeited,
    lifetimeRewards: live ? 0 : wallet.lifetimeRewards,
    joined: participations.map((p) => p.challengeId),
  }))
  const [loadedFor, setLoadedFor] = useState<boolean | null>(null)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  // Real balances when signed in through the API. Joined challenges stay as they are until the
  // challenge screens use the API too.
  useEffect(() => {
    if (!live) return
    let alive = true
    api<WalletSummary>('/payments/wallet')
      .then((w) => {
        if (!alive) return
        set((v) => ({ ...v, available: w.available, locked: w.locked, claimable: w.claimable, forfeited: w.forfeited, lifetimeRewards: w.lifetimeRewards }))
        setLoadedFor(true)
      })
      .catch(() => {
        // Keep the last numbers; the wallet screen offers a retry.
      })
    return () => {
      alive = false
    }
  }, [live, tick])

  const value = useMemo(
    () => ({
      ...s,
      live,
      ready: !live || loadedFor === true,
      refresh,
      add: (usdc: number) => set((v) => ({ ...v, available: round(v.available + usdc) })),
      stake: (id: string, usdc: number) =>
        set((v) => ({ ...v, available: round(v.available - usdc), locked: round(v.locked + usdc), joined: [...v.joined, id] })),
      fund: (usdc: number) => set((v) => ({ ...v, available: round(v.available - usdc) })),
      claim: () => {
        const amount = s.claimable
        set((v) => ({ ...v, available: round(v.available + v.claimable), claimable: 0 }))
        return amount
      },
    }),
    [s, live, loadedFor, refresh],
  )

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}
