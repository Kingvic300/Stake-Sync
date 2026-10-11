import { challengeByInvite, orgByInvite } from '../data/mock'

/** Resolves a challenge or organization invite code to its invite page, or null. */
export function inviteTarget(raw: string) {
  const code = raw.trim()
  if (!code) return null
  const c = challengeByInvite(code)
  if (c && c.status !== 'ended') return `/i/${code.toUpperCase()}`
  const o = orgByInvite(code)
  if (o) return `/join/${o.inviteCode}`
  return null
}
