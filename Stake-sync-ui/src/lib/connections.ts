import { POST_PLATFORMS, type Provider, type VerificationSettings } from '../data/types'

/** Providers checked through an account the person connects. The rest use the phone, a photo or a wallet. */
export const CONNECTABLE: Provider[] = ['GitHub', 'LeetCode', 'Codeforces', 'WakaTime', 'Duolingo', 'Chess.com', 'Lichess', 'Post', 'YouTube', 'Twitch', 'Steam', 'Todoist']

/** Labels of the post platforms a challenge accepts (all of them unless the host narrowed it). */
export function postPlatformLabels(v?: VerificationSettings) {
  const on = v?.post?.platforms
  return POST_PLATFORMS.filter((p) => !on || on.includes(p.key)).map((p) => p.label)
}

/**
 * Whether a provider is ready for this person. `linked` holds connected account labels ("GitHub",
 * "X", ...). A post challenge needs any one of its platforms; phone and photo proof need nothing.
 */
export function isLinked(p: Provider, linked: string[], v?: VerificationSettings) {
  if (p === 'Post') return postPlatformLabels(v).some((l) => linked.includes(l))
  if (!CONNECTABLE.includes(p)) return true
  return linked.includes(p)
}
