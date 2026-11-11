/** GET /admin/revenue. Each stream has its own unit: credits, or a card currency such as NGN. Units are never added together. */
export interface RevenueStream {
  key: string
  label: string
  /** 'credits', or an ISO currency (card sales through Paystack). */
  unit: string
  note: string
  allTime: number
  last30: number
  count?: number
}

export interface Revenue {
  totals: { unit: string; allTime: number; last30: number }[]
  streams: RevenueStream[]
  /** Last 12 months, oldest first. `card` is keyed by currency. */
  monthly: { month: string; creditJoin: number; creditForfeit: number; creditDuel?: number; creditSponsor?: number; withdrawalFee?: number; creditLeave?: number; creditFreeze?: number; card: Record<string, number> }[]
  currencies: string[]
  recent: { at: string | null; kind: string; title: string; href: string | null; amount: number; unit: string }[]
}
