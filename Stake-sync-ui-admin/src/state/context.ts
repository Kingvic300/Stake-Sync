import { createContext, useContext } from 'react'
import type {
  AdminDispute,
  AdminHealthResponse,
  AdminReport,
  Approval,
  AuditEntry,
  DisputeStatus,
  ProofReview,
  ProviderHealth,
  ProviderStatus,
  RiskFlag,
} from '../data/admin'
import type { Provider } from '../data/types'

export interface AdminStore {
  disputes: AdminDispute[]
  reviews: ProofReview[]
  risks: RiskFlag[]
  reports: AdminReport[]
  approvals: Approval[]
  audit: AuditEntry[]
  providers: ProviderHealth[]
  health: Record<string, ProviderStatus>
  outages: AdminHealthResponse['incidents']
  loading: boolean
  refresh: () => Promise<void>
  setDispute: (id: string, status: DisputeStatus, reason: string) => Promise<boolean>
  resolveReview: (id: string, approved: boolean, reason: string) => Promise<boolean>
  setRisk: (id: string, status: RiskFlag['status'], reason: string) => Promise<boolean>
  resolveReport: (id: string, action: string, reason: string) => Promise<boolean>
  decideApproval: (id: string, approve: boolean) => Promise<boolean>
  declareOutage: (o: { provider: Provider; from: string; to: string; reason: string }) => Promise<boolean>
  endOutage: (id: string, reason: string) => Promise<boolean>
}

export const AdminStoreContext = createContext<AdminStore | null>(null)

export function useAdmin() {
  const v = useContext(AdminStoreContext)
  if (!v) throw new Error('useAdmin must be used inside <AdminStoreProvider>')
  return v
}
