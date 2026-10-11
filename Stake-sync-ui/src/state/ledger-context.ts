import { createContext, useContext } from 'react'

/**
 * The person's money as the app shows it. With the API, the balances come from GET /payments/wallet
 * (their own wallet's USDC plus what's in escrow); in the demo they're placeholders.
 */
export interface Ledger {
  /** True when the numbers come from the API */
  live: boolean
  /** False until the first API read lands, so screens show a skeleton instead of a wrong number */
  ready: boolean
  /** Re-reads the balances, e.g. after money arrives or leaves */
  refresh: () => void
  available: number
  locked: number
  claimable: number
  forfeited: number
  lifetimeRewards: number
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
