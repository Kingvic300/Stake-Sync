import type { Treasury } from '../data/treasury'
import { useAdminData } from './useAdminData'

/** The treasury summary from the API. */
export function useTreasury() {
  return useAdminData<Treasury>('/admin/treasury', 'the treasury')
}
