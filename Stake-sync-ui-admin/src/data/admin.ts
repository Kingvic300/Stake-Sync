import type { Person, Provider } from './types'

export type AdminRole = 'Super admin' | 'Moderator' | 'Risk analyst' | 'Support' | 'Finance (view only)'

export const permissions: { action: string; roles: AdminRole[] }[] = [
  { action: 'Decide disputes', roles: ['Super admin', 'Moderator'] },
  { action: 'Review photo and camera proof', roles: ['Super admin', 'Moderator', 'Support'] },
  { action: 'Restrict an account', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Declare a provider outage', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Unlist or pause a challenge', roles: ['Super admin', 'Moderator'] },
  { action: 'Approve organizations', roles: ['Super admin', 'Support'] },
  { action: 'View escrow and transactions', roles: ['Super admin', 'Risk analyst', 'Finance (view only)'] },
  { action: 'View server and error logs', roles: ['Super admin', 'Risk analyst'] },
  { action: 'Move escrowed funds', roles: [] },
  { action: 'Manage team and roles', roles: ['Super admin'] },
]

export type ProviderStatus = 'operational' | 'degraded' | 'outage'
export type DisputeStatus = 'New' | 'In review' | 'Waiting on user' | 'Approved' | 'Failure confirmed'

export interface AdminDispute {
  id: string
  user: Person
  challenge: string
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
  hue: number
  hasFile: boolean
  /** Photo challenges: a photo or a short video */
  media?: 'photo' | 'video' | null
  /** Camera sets with their recording attached */
  hasClip?: boolean
  /** Flagged, and the challenge host didn't decide in time: ours to decide */
  escalated?: boolean
  /** Flagged proofs are rejected at this time if nobody confirms them */
  rejectAt?: string | null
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

export interface AdminUser {
  id: string
  person: Person
  email: string | null
  joined: string
  level: 'Basic' | 'Verified user' | 'Enhanced'
  active: number
  completed: number
  staked: number
  risk: number
  status: 'Active' | 'Restricted' | 'Suspended'
  statusReason?: string | null
  accounts: Provider[]
  /** Each connected account with its username on that provider. */
  connections?: { provider: string; username: string }[]
  /** Social handles saved on the profile (bare handle, no @). Null when not given. */
  socials?: { x: string | null; linkedin: string | null; instagram: string | null }
}

export interface AdminParticipant {
  handle: string
  name: string
  email: string | null
  joined: string | null
  accountStatus: 'Active' | 'Restricted' | 'Suspended' | null
  statusReason: string | null
  risk: number | null
  level: 'Basic' | 'Verified user' | 'Enhanced' | null
  status: string
  rank: number | null
  previousRank: number | null
  verified: number
  missed: number
  excused: number
  progress: number
  completed: boolean | null
  settled: boolean
  stake: number
  joinFee: number
  penalty: number
  claimable: number
  claimed: boolean
  leaveFee: number
  leftAt: string | null
  freezeUsed: boolean
  freezeFrom: number | null
  wallet: string | null
  walletKind: string | null
  acceptedAt: string
  activatedAt: string | null
  connections: { provider: string; username: string }[]
  socials?: { x: string | null; linkedin: string | null; instagram: string | null }
  days: { period: number; state: string; provider: string; detail: string; units: number; attempts: number; decidedAt: string | null; nextAttemptAt: string | null; evidence: Record<string, unknown> }[]
}

export interface AdminChallenge {
  id: string
  title: string
  host: string
  status: 'Open' | 'Live' | 'Settling' | 'Ended' | 'Paused'
  participants: number
  /** Held right now: credits for credit challenges, USDC otherwise. */
  escrow: number
  currency?: string
  /** Credit challenges only: bought (cashable) or welcome credits. */
  creditPool?: 'bought' | 'welcome'
  sponsor: number
  verifyRate: number
  disputes: number
  flagged?: string
  providers: Provider[]
  address: string
  vault?: string | null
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
