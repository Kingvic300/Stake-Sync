import { createContext, useContext } from 'react'
import type { DisputeStatus, ProviderStatus, RiskFlag } from '../data/admin'
import type { Provider } from '../data/types'

export interface Approval {
  id: string
  action: string
  target: string
  reason: string
  requestedBy: string
  requestedById: string
  /** Whether this admin's role may be the second approver. */
  canApprove?: boolean
  at: string
}

export interface Outage {
  id: string
  provider: Provider
  from: string
  to: string
  protected: number
  status: ProviderStatus
}

export interface ProviderHealth {
  provider: Provider
  status: ProviderStatus
  success: number
  latency: number
  calls: number
  retrying: number
  incident: { id: string; since: string; reason: string } | null
}

/** GET /admin/queue-counts: every queue's size, for nav badges and the overview. */
export interface QueueCounts {
  disputes: number
  disputesWaiting: number
  disputeNextDue: string | null
  disputeNextPriority: 'High' | 'Normal' | null
  reviews: number
  reviewsFlagged: number
  risk: number
  riskHigh: number
  riskCritical: number
  reports: number
  approvals: number
  creditRequests: number
  creditRequested: number
  creditOldest: string | null
  appeals: number
  withdrawals: number
  refunds: number
}

export interface AdminStore {
  loading: boolean
  /** Queue sizes; null until the first load */
  queues: QueueCounts | null
  /** Bumps on every refresh (each minute, on focus, after a decision): paged lists re-read quietly */
  revision: number
  outages: Outage[]
  providers: ProviderHealth[]
  health: Record<string, ProviderStatus>
  refresh: () => void
  setDispute: (id: string, status: DisputeStatus, reason: string) => Promise<void>
  resolveReview: (id: string, approved: boolean, reason: string) => Promise<void>
  setRisk: (id: string, status: Extract<RiskFlag['status'], 'Watching' | 'Cleared'>, reason: string) => Promise<void>
  resolveReport: (id: string, action: string, reason: string) => Promise<void>
  decideApproval: (id: string, approve: boolean) => Promise<void>
  declareOutage: (provider: Provider, from: string, to: string, reason: string) => Promise<number>
}

/** One open report, grouped by what was reported. */
export interface AdminReport {
  id: string
  kind?: 'message' | 'account' | 'challenge'
  targetId?: string
  author: { name: string; handle: string; hue: number }
  challenge: string | null
  body: string
  reason: string
  reporters: number
  at: string
}

export const AdminStoreContext = createContext<AdminStore | null>(null)

export function useAdmin() {
  const v = useContext(AdminStoreContext)
  if (!v) throw new Error('useAdmin must be used inside <AdminStoreProvider>')
  return v
}
