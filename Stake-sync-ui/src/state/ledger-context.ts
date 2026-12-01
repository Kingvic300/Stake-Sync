import { createContext, useContext } from 'react'

/**
 * The person's money as the app shows it, from GET /payments/wallet
 * (their own wallet's USDC plus what's in escrow).
 */
export interface Ledger {
  /** False until the first read lands, so screens show a skeleton instead of a wrong number */
  ready: boolean
  /** The last read failed (API or chain unreachable), so `available` may be out of date */
  failed: boolean
  /** USDC in each linked wallet by address; null when that wallet couldn't be read */
  walletBalances: Record<string, number | null>
  /** Each linked wallet's own coin (XLM on Stellar); null when unread or on another chain */
  walletNative: Record<string, { coin: string; amount: number | null } | null>
  /** Each linked wallet's chain; wallets from an older chain (Solana) hold nothing usable here */
  walletChains: Record<string, 'solana' | 'stellar'>
  /** The main wallet's own coin balance (XLM on Stellar), or null */
  native: { coin: string; amount: number | null } | null
  /** The main wallet is on another chain (an old Solana wallet): a wallet on this chain is needed to stake */
  mainWalletOtherChain: boolean
  /** Re-reads the balances, e.g. after money arrives or leaves */
  refresh: () => void
  /** USDC in the main wallet: what stakes and transfers can use */
  available: number
  locked: number
  claimable: number
  forfeited: number
  lifetimeRewards: number
  /** All credits: welcome plus bought */
  credits: number
  /** Bought credits, plus winnings from bought-credit challenges. These can be withdrawn. */
  creditsBought: number
  /** Welcome credits: play money for welcome-credit challenges. Never withdrawn. */
  creditsWelcome: number
  /** What can be withdrawn right now */
  cashable: number
  /** Bought credits still waiting out the hold after a card or bank payment, and when the last frees up */
  held: number
  heldUntil: string | null
  /** Lifetime winnings from bought-credit challenges (withdrawable) */
  rewardsBought: number
  /** Lifetime winnings from welcome-credit challenges (play money) */
  rewardsWelcome: number
  /** Credits staked in challenges that haven't ended */
  creditsLocked: number
  /**
   * False until mainnet: credits are the only balance, no wallet is read, and buying credits,
   * adding USDC and real-money stakes show as coming soon.
   */
  realMoney: boolean
  add: (usdc: number) => void
  fund: (usdc: number) => void
  /** Optimistically takes credits for a stake, from the challenge's kind of credits */
  spendCredits: (amount: number, pool?: 'welcome' | 'bought') => void
}

export const LedgerContext = createContext<Ledger | null>(null)

export function useLedger() {
  const v = useContext(LedgerContext)
  if (!v) throw new Error('useLedger must be used inside <LedgerProvider>')
  return v
}
