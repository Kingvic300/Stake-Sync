/** GET /admin/treasury. Money is in USD (USDC). */
export interface Liquidity {
  /** The platform's hot wallet: pays network fees and holds organization sponsor fees until challenges end. */
  platformWallet: { address: string; explorer: string; usdc: number | null; sol: number | null; native?: 'XLM' | 'SOL' } | null
  sponsorFeesHeld: { amount: number; count: number }
  /** Whether the hot wallet's USDC covers the sponsor fees it holds; null if the balance couldn't be read. */
  covered: boolean | null
  purchasesPending: number
  /** Card payments that didn't match their purchase and weren't credited. */
  purchasesNeedingCheck: number
}

export interface Treasury {
  cluster: string
  chain?: 'solana' | 'stellar'
  liquidity: Liquidity
  /** `native` is the chain's own coin balance; `coin` names it (XLM on Stellar). */
  wallet: { address: string; explorer: string; usdc: number | null; native?: number | null; coin?: 'XLM' | 'SOL' } | null
  /** The escrow program's own settings; null until it's deployed and set up. */
  program: { treasury: string; matches: boolean; admin: string; joinPercent: number; platformSharePercent: number; paused: boolean } | null
  fees: { joinPercent: number; platformSharePercent: number }
  totals: { allTime: number; last30: number; joinFees: number; forfeitShare: number; heldInEscrow: number; challenges: number }
  monthly: { month: string; joinFees: number; forfeitShare: number }[]
  recent: { id: string; title: string; settledAt: string | null; total: number; joinFees: number; forfeitShare: number; finishers: number }[]
}
