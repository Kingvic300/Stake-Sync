import type { PostPlatform, Provider } from '../data/types'
import { apiEnabled } from './api'
import { useApiData } from './useApiData'

interface Switches {
  steam: boolean
  twitch: boolean
  health?: boolean
  tiktok?: boolean
}

/**
 * Checks that can't run yet: Steam and Twitch need API keys on the server, Health needs the mobile
 * app. The server says which are switched on; until it answers (or with no API) they count as
 * coming soon, so nobody picks one and then hits an error.
 */
const SWITCHED: Partial<Record<Provider, keyof Switches>> = { Steam: 'steam', Twitch: 'twitch', Health: 'health' }

function useSwitches() {
  return useApiData<Switches>(apiEnabled ? '/verification/providers' : null).data
}

export function useComingSoon() {
  const on = useSwitches()
  return (p: Provider) => {
    const key = SWITCHED[p]
    return key ? !on?.[key] : false
  }
}

/** Same for post platforms: TikTok's embed data no longer says who posted, so it's off for now. */
export function usePostComingSoon() {
  const on = useSwitches()
  return (p: PostPlatform) => (p === 'tiktok' ? !on?.tiktok : false)
}
