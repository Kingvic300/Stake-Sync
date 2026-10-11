import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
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
  const [s, set] = useState({ available: 0, locked: 0, claimable: 0, forfeited: 0, lifetimeRewards: 0 })
  const [loaded, setLoaded] = useState(false)
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  // Balances from the API once signed in.
  useEffect(() => {
    if (!live) return
    let alive = true
    api<WalletSummary>('/payments/wallet')
      .then((w) => {
        if (!alive) return
        set({ available: w.available, locked: w.locked, claimable: w.claimable, forfeited: w.forfeited, lifetimeRewards: w.lifetimeRewards })
        setLoaded(true)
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
      ready: loaded,
      refresh,
      add: (usdc: number) => set((v) => ({ ...v, available: round(v.available + usdc) })),
      fund: (usdc: number) => set((v) => ({ ...v, available: round(v.available - usdc) })),
    }),
    [s, loaded, refresh],
  )

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}
