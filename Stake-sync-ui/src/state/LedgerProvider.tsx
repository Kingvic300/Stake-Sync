import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { api } from '../lib/api'
import { LedgerContext } from './ledger-context'

const round = (n: number) => Math.round(n * 100) / 100

interface WalletSummary {
  /** null when the API couldn't read the main wallet from the chain */
  available: number | null
  locked: number
  claimable: number
  forfeited: number
  lifetimeRewards: number
  wallets: { address: string; usdc: number | null; chain?: 'solana' | 'stellar'; native?: { coin: string; amount: number | null } | null }[]
  native?: { coin: string; amount: number | null } | null
  mainWalletOtherChain?: boolean
  credits: { balance: number; bought?: number; welcome?: number; locked: number; cashable?: number; held?: number; heldUntil?: string | null; rewardsBought?: number; rewardsWelcome?: number }
  realMoney?: boolean
}

export function LedgerProvider({ children }: { children: ReactNode }) {
  const { live } = useAuth()
  const [s, set] = useState({ available: 0, locked: 0, claimable: 0, forfeited: 0, lifetimeRewards: 0, credits: 0, creditsBought: 0, creditsWelcome: 0, cashable: 0, held: 0, heldUntil: null as string | null, creditsLocked: 0, rewardsBought: 0, rewardsWelcome: 0, realMoney: false })
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [walletBalances, setWalletBalances] = useState<Record<string, number | null>>({})
  const [chainInfo, setChainInfo] = useState<{
    walletNative: Record<string, { coin: string; amount: number | null } | null>
    walletChains: Record<string, 'solana' | 'stellar'>
    native: { coin: string; amount: number | null } | null
    mainWalletOtherChain: boolean
  }>({ walletNative: {}, walletChains: {}, native: null, mainWalletOtherChain: false })
  const [tick, setTick] = useState(0)
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  // Balances from the API once signed in.
  useEffect(() => {
    if (!live) return
    let alive = true
    api<WalletSummary>('/payments/wallet')
      .then((w) => {
        if (!alive) return
        set((v) => ({
          available: w.available ?? v.available,
          locked: w.locked,
          claimable: w.claimable,
          forfeited: w.forfeited,
          lifetimeRewards: w.lifetimeRewards,
          credits: w.credits.balance,
          creditsBought: w.credits.bought ?? 0,
          creditsWelcome: w.credits.welcome ?? w.credits.balance,
          cashable: w.credits.cashable ?? 0,
          held: w.credits.held ?? 0,
          heldUntil: w.credits.heldUntil ?? null,
          creditsLocked: w.credits.locked,
          rewardsBought: w.credits.rewardsBought ?? 0,
          rewardsWelcome: w.credits.rewardsWelcome ?? 0,
          realMoney: w.realMoney ?? false,
        }))
        setWalletBalances(Object.fromEntries(w.wallets.map((x) => [x.address, x.usdc])))
        setChainInfo({
          walletNative: Object.fromEntries(w.wallets.map((x) => [x.address, x.native ?? null])),
          walletChains: Object.fromEntries(w.wallets.filter((x) => x.chain).map((x) => [x.address, x.chain!])),
          native: w.native ?? null,
          mainWalletOtherChain: w.mainWalletOtherChain ?? false,
        })
        setFailed(Boolean(w.realMoney) && w.available === null)
        setLoaded(true)
      })
      .catch(() => {
        // Keep the last numbers; the wallet screen offers a retry.
        if (alive) setFailed(true)
      })
    return () => {
      alive = false
    }
  }, [live, tick])

  const value = useMemo(
    () => ({
      ...s,
      ready: loaded,
      failed,
      walletBalances,
      ...chainInfo,
      refresh,
      add: (usdc: number) => set((v) => ({ ...v, available: round(v.available + usdc) })),
      fund: (usdc: number) => set((v) => ({ ...v, available: round(v.available - usdc) })),
      spendCredits: (amount: number, pool: 'welcome' | 'bought' = 'welcome') =>
        set((v) => ({
          ...v,
          credits: round(v.credits - amount),
          creditsLocked: round(v.creditsLocked + amount),
          ...(pool === 'bought' ? { creditsBought: round(v.creditsBought - amount), cashable: round(Math.max(0, v.cashable - amount)) } : { creditsWelcome: round(v.creditsWelcome - amount) }),
        })),
    }),
    [s, loaded, failed, walletBalances, chainInfo, refresh],
  )

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}
