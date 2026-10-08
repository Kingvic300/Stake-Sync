import { createContext, useContext } from 'react'

/** The person's money as the app shows it. Placeholder until the payments API exists. */
export interface Ledger {
  available: number
  locked: number
  claimable: number
  forfeited: number
  joined: string[]
  add: (usdc: number) => void
  stake: (challengeId: string, usdc: number) => void
  fund: (usdc: number) => void
  claim: () => number
}

export const LedgerContext = createContext<Ledger | null>(null)

export function useLedger() {
  const v = useContext(LedgerContext)
  if (!v) throw new Error('useLedger must be used inside <LedgerProvider>')
  return v
}
