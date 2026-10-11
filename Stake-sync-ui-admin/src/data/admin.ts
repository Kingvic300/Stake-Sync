import type { Person, Provider } from './types'

export type AdminRole = 'Super admin' | 'Moderator' | 'Risk analyst' | 'Support' | 'Finance (view only)'
export type DisputeStatus = 'New' | 'In review' | 'Waiting on user' | 'Approved' | 'Failure confirmed'
export type ProviderStatus = 'operational' | 'degraded' | 'outage'

export interface AdminDispute {
  id: string
  code?: string
  user: Person
  challenge: string
  challengeId?: string
  provider: Provider
  day: number
  opened: string
  due: string
  status: DisputeStatus
  priority: 'High' | 'Normal'
  reason: string
  locked: number
  evidence: string[]
  events: { at: string; source: string; text: string }[]
}

export interface ProofReview {
  id: string
  user: Person
  challenge: string
  kind: 'photo' | 'camera'
  submitted: string
  note?: string
  reps?: number
  flags: string[]
  status: string
  hasFile: boolean
}

export interface RiskFlag {
  id: string
  user: Person
  userId: string
  score: number
  status: 'Open' | 'Watching' | 'Restricted' | 'Cleared'
  signals: string[]
  linked: Person[]
  value: number
  raised: string
}

export interface AdminReport {
  id: string
  kind: string
  targetId: string
  author: Person
  challenge: string | null
  body: string
  reason: string
  reporters: number
  at: string
}

export interface Approval {
  id: string
  action: string
  target: string
  reason: string
  requestedBy: string
  requestedById: string
  at: string
}

export interface ProviderHealth {
  provider: string
  status: ProviderStatus
  success: number
  latency: number
  calls: number
  retrying: number
  incident: { id: string; since: string; reason: string } | null
}

export interface AdminUser {
  id: string
  person: Person
  email: string
  joined: string
  level: 'Basic' | 'Verified user' | 'Enhanced'
  active: number
  completed: number
  staked: number
  risk: number
  status: 'Active' | 'Restricted' | 'Suspended'
  statusReason: string | null
  accounts: string[]
}

export interface AdminChallenge {
  id: string
  title: string
  host: string
  status: 'Open' | 'Live' | 'Settling' | 'Ended' | 'Paused'
  participants: number
  escrow: number
  sponsor: number
  verifyRate: number
  disputes: number
  flagged?: string
  providers: Provider[]
  address: string
  vault: string | null
}

export interface AdminOrg {
  name: string
  slug: string
  kind: string
  members: number
  challenges: number
  sponsored: number
  plan: 'Community' | 'Organization' | 'Sponsored campaign'
  verification: 'Verified' | 'Pending' | 'Rejected'
  applied: string
  hue: number
}

export interface AuditEntry {
  id: string
  at: string
  actor: string
  action: string
  target: string
  reason: string
}

export interface AdminOverview {
  activeChallenges: number
  participants: number
  escrow: number
  sponsorPools: number
  verifyRate: number
  falseFailures: number
  openDisputes: number
  medianDisputeHours: number
  openRiskCases: number
  verificationFailures: number
  flaggedChallenges: number
  weekly: number[]
}

export interface AdminHealthResponse {
  providers: ProviderHealth[]
  incidents: { id: string; provider: string; status: ProviderStatus; startsAt: string; endsAt: string | null; reason: string; protectedCount: number }[]
}

export interface TeamMember {
  id: string
  person: Person
  email: string
  role: AdminRole
  twoFactor: boolean
  lastActive: string | null
}

export interface AdminSettings {
  structures: { key: string; name: string; freeStrikes: number; penalties: number[]; note: string }[]
  fees: { joinBps: number; forfeitBps: number }
  banner: string | null
  limits: Record<string, number>
}

export const permissions: { action: string; roles: AdminRole[] }[] = [
  { action: 'Decide disputes', roles: ['Super admin', 'Moderator'] },
  { action: 'Review photo and camera proof', roles: ['Super admin', 'Moderator', 'Support'] },
  { action: 'Restrict an account', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Declare a provider outage', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Pause or resume challenge joining', roles: ['Super admin', 'Moderator'] },
  { action: 'Approve organizations', roles: ['Super admin', 'Support'] },
  { action: 'View escrow and transactions', roles: ['Super admin', 'Risk analyst', 'Finance (view only)'] },
  { action: 'View server and error logs', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Move escrowed funds', roles: [] },
  { action: 'Manage team and roles', roles: ['Super admin'] },
]
