import { useApiData } from './useApiData'

export interface CreditRequestRow {
  id: string
  amount: number
  granted: number | null
  reason: string
  status: 'pending' | 'approved' | 'declined'
  note: string | null
  createdAt: string
  decidedAt: string | null
}

export interface CreditRequestsMine {
  amounts: number[]
  left: number
  requests: CreditRequestRow[]
}

/** The person's requests for more credits, and how many they can still make this month. */
export function useCreditRequests() {
  return useApiData<CreditRequestsMine>('/credits/requests')
}
