import type { Session, Socials } from '../auth/context'

export type SocialNetwork = keyof Socials

export const SOCIAL_NETWORKS: SocialNetwork[] = ['x', 'linkedin', 'instagram']

interface Rule {
  label: string
  placeholder: string
  hosts: RegExp
  path: RegExp
  valid: RegExp
  hint: string
  url: (handle: string) => string
}

// Mirrors the API's checks (users/socials.ts) so mistakes show before saving.
export const SOCIAL_RULES: Record<SocialNetwork, Rule> = {
  x: {
    label: 'X',
    placeholder: '@yourhandle',
    hosts: /^(www\.|mobile\.)?(x|twitter)\.com$/i,
    path: /^\/([^/?#]+)/,
    valid: /^[A-Za-z0-9_]{1,15}$/,
    hint: 'Up to 15 letters, numbers or underscores',
    url: (h) => `https://x.com/${encodeURIComponent(h)}`,
  },
  linkedin: {
    label: 'LinkedIn',
    placeholder: 'linkedin.com/in/yourname',
    hosts: /^([a-z]{2,3}\.)?(www\.)?linkedin\.com$/i,
    path: /^\/in\/([^/?#]+)/,
    valid: /^[\p{L}\p{N}_-]{3,100}$/u,
    hint: 'Paste your profile link or the part after linkedin.com/in/',
    url: (h) => `https://www.linkedin.com/in/${encodeURIComponent(h)}`,
  },
  instagram: {
    label: 'Instagram',
    placeholder: '@yourhandle',
    hosts: /^(www\.)?instagram\.com$/i,
    path: /^\/([^/?#]+)/,
    valid: /^[A-Za-z0-9._]{1,30}$/,
    hint: 'Up to 30 letters, numbers, dots or underscores',
    url: (h) => `https://instagram.com/${encodeURIComponent(h)}`,
  },
}

/** A handle, @handle or profile link, as the bare handle. '' when empty, null when it isn't a valid handle. */
export function parseHandle(network: SocialNetwork, input: string): string | null {
  const rule = SOCIAL_RULES[network]
  let v = input.trim()
  if (!v) return ''
  const link = /^(https?:\/\/)?([^/\s]+\.[a-z]{2,})(\/.*)?$/i.exec(v)
  if (link && rule.hosts.test(link[2])) {
    const m = rule.path.exec(link[3] ?? '')
    if (!m) return null
    try {
      v = decodeURIComponent(m[1])
    } catch {
      v = m[1]
    }
  }
  v = v.replace(/^@/, '')
  return rule.valid.test(v) ? v : null
}

export function filledCount(s: Socials | undefined) {
  return SOCIAL_NETWORKS.filter((n) => s?.[n]).length
}

// None filled: every 3 days. One: every 5. Two: every 7. All three: never.
const WAIT_DAYS = [3, 5, 7] as const
const DAY = 24 * 60 * 60 * 1000

const localKey = (username: string) => `stakesync.socialPromptAt.${username}`

/** Remembered on this device too, so a failed save doesn't bring the prompt straight back. */
export function rememberPromptSeen(username: string | undefined) {
  if (!username) return
  try {
    localStorage.setItem(localKey(username), new Date().toISOString())
  } catch {
    // storage blocked: the server's copy still paces it
  }
}

function lastSeen(session: Session): number {
  let local = 0
  try {
    local = Date.parse(localStorage.getItem(localKey(session.username ?? '')) ?? '') || 0
  } catch {
    // storage blocked
  }
  const server = Date.parse(session.socialPromptAt ?? '') || 0
  return Math.max(local, server)
}

/** Whether the "add your socials" prompt should show now. */
export function socialPromptDue(session: Session | null, now = Date.now()) {
  if (!session?.onboarded || !session.username) return false
  const filled = filledCount(session.socials)
  if (filled >= WAIT_DAYS.length) return false
  const seen = lastSeen(session)
  return !seen || now - seen >= WAIT_DAYS[filled] * DAY
}
