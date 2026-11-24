/** Money for one payout currency: what moved, how many credits it was, and how many times. */
export interface Flow {
  /** Naira for NGN, dollars for USDC. */
  amount: number
  credits: number
  count: number
}

export interface StellarWallet {
  address: string
  explorer: string
  usdc: number | null
  native?: number | null
  coin?: 'XLM' | 'SOL'
}

/** GET /admin/treasury. The money behind bought credits. Credits are 1 credit = $0.10. */
export interface Treasury {
  network: string
  /** Receives Stellar USDC for credits and pays USDC withdrawals. `native` is XLM for reserves and fees. */
  wallet: StellarWallet | null
  /** The platform's own Stellar account: signs automatically and pays network fees. */
  platformWallet: StellarWallet | null
  /** Naira in the Paystack account, which pays naira withdrawals. Null when it couldn't be read. */
  naira: { paystack: number | null }
  /** Bought credits the company owes members: in their balances, plus staked in running challenges. */
  owed: { total: number; inBalances: number; inChallenges: number }
  received: { ngn: Flow; usdc: Flow }
  withdrawn: { ngn: Flow; usdc: Flow }
  /** Withdrawals requested, approved or sending, not paid yet. */
  waiting: { ngn: Flow; usdc: Flow }
  checks: { purchasesPending: number; purchasesNeedingCheck: number; usdcCoversWaiting: boolean | null; ngnCoversWaiting: boolean | null }
  recent: { at: string; kind: string; detail: string; direction: 'in' | 'out'; amount: number; currency: string; credits: number }[]
}
