import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAdminAuth } from '../auth/context'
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
import { api, apiEnabled } from '../lib/api'
import { providerKey } from '../lib/providers'
import { AdminStoreContext } from './context'
import { useToast } from '../toast/context'

const CAN_REVIEW = ['Super admin', 'Moderator', 'Support']
const CAN_MODERATE = ['Super admin', 'Moderator']

export function AdminStoreProvider({ children }: { children: ReactNode }) {
  const { session } = useAdminAuth()
  const toast = useToast()
  const [disputes, setDisputes] = useState<AdminDispute[]>([])
  const [reviews, setReviews] = useState<ProofReview[]>([])
  const [risks, setRisks] = useState<RiskFlag[]>([])
  const [reports, setReports] = useState<AdminReport[]>([])
  const [approvals, setApprovals] = useState<Approval[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [providers, setProviders] = useState<ProviderHealth[]>([])
  const [outages, setOutages] = useState<AdminHealthResponse['incidents']>([])
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!apiEnabled || !session?.accessToken) return
    setLoading(true)
    const role = session.role
    const jobs: Promise<void>[] = [
      api<AdminDispute[]>('/admin/disputes').then(setDisputes).catch((e) => toast({ tone: 'error', title: 'Couldn’t load disputes', body: e instanceof Error ? e.message : 'Try again.' })),
      api<RiskFlag[]>('/admin/risk')
        .then(async (active) => setRisks([...active, ...(await api<RiskFlag[]>('/admin/risk?status=cleared'))]))
        .catch((e) => toast({ tone: 'error', title: 'Couldn’t load risk cases', body: e instanceof Error ? e.message : 'Try again.' })),
      api<Approval[]>('/admin/approvals').then(setApprovals).catch((e) => toast({ tone: 'error', title: 'Couldn’t load approvals', body: e instanceof Error ? e.message : 'Try again.' })),
      api<AdminHealthResponse>('/admin/health').then((r) => { setProviders(r.providers); setOutages(r.incidents) }).catch((e) => toast({ tone: 'error', title: 'Couldn’t load provider health', body: e instanceof Error ? e.message : 'Try again.' })),
      api<AuditEntry[]>('/admin/audit').then(setAudit).catch((e) => toast({ tone: 'error', title: 'Couldn’t load audit log', body: e instanceof Error ? e.message : 'Try again.' })),
    ]
    if (CAN_REVIEW.includes(role)) jobs.push(api<ProofReview[]>('/admin/reviews').then(setReviews).catch((e) => toast({ tone: 'error', title: 'Couldn’t load proof reviews', body: e instanceof Error ? e.message : 'Try again.' })))
    else setReviews([])
    if (CAN_MODERATE.includes(role)) jobs.push(api<AdminReport[]>('/admin/reports').then(setReports).catch((e) => toast({ tone: 'error', title: 'Couldn’t load reports', body: e instanceof Error ? e.message : 'Try again.' })))
    else setReports([])
    await Promise.all(jobs)
    setLoading(false)
  }, [session?.accessToken, session?.role, toast])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const perform = useCallback(async (request: () => Promise<unknown>) => {
    try {
      await request()
      return true
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save changes', body: e instanceof Error ? e.message : 'Try again.' })
      return false
    }
  }, [toast])

  const setDispute = useCallback(async (id: string, status: DisputeStatus, reason: string) => {
    const ok = await perform(async () => {
      if (status === 'In review') return api(`/admin/disputes/${id}/review`, { method: 'POST' })
      if (status === 'Waiting on user') return api(`/admin/disputes/${id}/request-evidence`, { method: 'POST', body: { message: reason } })
      return api(`/admin/disputes/${id}/decide`, { method: 'POST', body: { upheld: status === 'Approved', reason } })
    })
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const resolveReview = useCallback(async (id: string, approved: boolean, reason: string) => {
    const ok = await perform(() => api(`/admin/reviews/${id}`, { method: 'POST', body: { approve: approved, reason } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const setRisk = useCallback(async (id: string, status: RiskFlag['status'], reason: string) => {
    const ok = await perform(() => api(`/admin/risk/${id}`, { method: 'POST', body: { status: status.toLowerCase(), reason } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const resolveReport = useCallback(async (id: string, action: string, reason: string) => {
    const backendAction = action === 'Dismissed report' ? 'dismiss' : action === 'Muted user' ? 'mute' : 'remove'
    const ok = await perform(() => api(`/admin/reports/${id}`, { method: 'POST', body: { action: backendAction, reason } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const decideApproval = useCallback(async (id: string, approve: boolean) => {
    const ok = await perform(() => api(`/admin/approvals/${id}`, { method: 'POST', body: { approve } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const declareOutage = useCallback(async (o: { provider: Provider; from: string; to: string; reason: string }) => {
    const ok = await perform(() => api('/admin/outages', { method: 'POST', body: { ...o, provider: providerKey(o.provider) } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const endOutage = useCallback(async (id: string, reason: string) => {
    const ok = await perform(() => api(`/admin/outages/${id}/end`, { method: 'POST', body: { reason } }))
    if (ok) await refresh()
    return ok
  }, [perform, refresh])

  const health = useMemo(() => Object.fromEntries(providers.map((p) => [p.provider, p.status])) as Record<string, ProviderStatus>, [providers])
  const value = useMemo(() => ({
    disputes, reviews, risks, reports, approvals, audit, providers, health, outages, loading,
    refresh, setDispute, resolveReview, setRisk, resolveReport, decideApproval, declareOutage, endOutage,
  }), [disputes, reviews, risks, reports, approvals, audit, providers, health, outages, loading, refresh, setDispute, resolveReview, setRisk, resolveReport, decideApproval, declareOutage, endOutage])

  return <AdminStoreContext.Provider value={value}>{children}</AdminStoreContext.Provider>
}
