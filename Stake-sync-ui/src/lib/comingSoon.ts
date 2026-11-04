import type { Provider } from '../data/types'
import { apiEnabled } from './api'
import { useApiData } from './useApiData'

/** Checks that need an API key on the server. Until the key is set they show as coming soon. */
const KEYED: Partial<Record<Provider, 'steam' | 'twitch'>> = { Steam: 'steam', Twitch: 'twitch' }

/**
 * Returns a test for "this provider can't be used yet". The server says which keyed checks are
 * switched on; until it answers (or with no API) they count as coming soon, so nobody picks one
 * and then hits an error.
 */
export function useComingSoon() {
  const on = useApiData<{ steam: boolean; twitch: boolean }>(apiEnabled ? '/verification/providers' : null).data
  return (p: Provider) => {
    const key = KEYED[p]
    return key ? !on?.[key] : false
  }
}
