import { useOutletContext } from 'react-router'
import type { Challenge, Person } from '../../data/types'
import type { ApiOrg } from '../../lib/useMyOrgs'

/** GET /orgs/:slug/dashboard */
export interface Dashboard {
  org: ApiOrg
  stats: { active: number; onTrack: number; atRisk: number; out: number; dailyCompletion: number[] }
  challenges: Challenge[]
  atRisk: { person: Person; challengeId: string; strikesUsed: number; lastVerified: string | null }[]
}

export type OrgSheet = 'invite' | 'export'

/** What the org workspace shell hands to each section. */
export interface OrgWorkspace {
  d: Dashboard
  refresh: () => void
  /** Swap in a fresh org view after an edit, without reloading the dashboard. */
  setOrg: (org: ApiOrg) => void
  openSheet: (sheet: OrgSheet) => void
}

export const useOrgWorkspace = () => useOutletContext<OrgWorkspace>()
