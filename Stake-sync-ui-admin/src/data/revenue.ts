/** GET /admin/revenue. Each stream has its own unit: bought credits, welcome credits, or a card currency such as NGN. Units are never added together. */
export interface RevenueStream {
  key: string
  label: string
  /** 'bought' or 'welcome' (credits, 1 credit = $1), or an ISO currency (card sales through Paystack). */
  unit: string
  note: string
  allTime: number
  last30: number
  count?: number
}

export interface Revenue {
  totals: { unit: string; allTime: number; last30: number }[]
  streams: RevenueStream[]
  /** Last 12 months, oldest first. `values` is keyed by stream key. */
  monthly: { month: string; values: Record<string, number> }[]
  currencies: string[]
  recent: { at: string | null; kind: string; title: string; href: string | null; amount: number; unit: string }[]
}
