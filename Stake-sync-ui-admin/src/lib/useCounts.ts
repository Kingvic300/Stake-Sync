import { useAdminApi } from './useAdminApi'

/** Platform-wide totals from the API. The list endpoints are capped, so headers use these instead. */
export interface PlatformCounts {
  users: { total: number; active: number; restricted: number; suspended: number; newThisWeek: number }
  challenges: { total: number; open: number; live: number; settling: number; ended: number; cancelled: number; paused: number }
}

export function useCounts() {
  return useAdminApi<PlatformCounts>('/admin/counts')
}
