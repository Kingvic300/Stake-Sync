import { useMemo, useState, type ReactNode } from 'react'
import { participations, wallet } from '../data/mock'
import { LedgerContext } from './ledger-context'

const round = (n: number) => Math.round(n * 100) / 100

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState({
    available: wallet.available,
    locked: wallet.locked,
    claimable: wallet.claimable,
    forfeited: wallet.forfeited,
    joined: participations.map((p) => p.challengeId),
  })

  const value = useMemo(
    () => ({
      ...s,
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
    [s],
  )

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>
}
