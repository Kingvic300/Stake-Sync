/** GET /admin/revenue. Each stream has its own unit: bought credits, welcome credits, or a card currency such as NGN. Units are never added together. */
export interface RevenueStream {
  key: string
  label: string
  /** 'bought' or 'welcome' (credits, 1 credit = $0.10), or an ISO currency (card sales through Paystack). */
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
}

type Member = { name: string; handle: string } | null
type ChallengeRef = { title: string; slug: string; href: string } | null

/** GET /admin/revenue/activity: one row of "Latest", with what the details sheet shows. */
export interface RevenueActivity {
  id: string
  at: string
  kind: string
  title: string
  href: string | null
  amount: number
  unit: string
  details:
    | { source: 'join'; member: Member; challenge: ChallengeRef; stake: number | null; participantStatus: string | null; ref: string | null }
    | { source: 'settle'; challenge: ChallengeRef; settledAt: string | null; participants: number | null; completed: number | null; staked: number | null }
    | { source: 'withdrawal'; member: Member; currency: string | null; credits: number | null; fee: number | null; payout: number | null; rate: string | null; to: string | null; payoutRef: string | null; requested: string | null; paidAt: string | null }
    | { source: 'purchase'; member: Member; credits: number | null; charged: number | null; paid: number | null; currency: string | null; reference: string | null; started: string | null; paidAt: string | null }
}
