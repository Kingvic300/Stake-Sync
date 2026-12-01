import { useEffect, useMemo } from 'react'
import { prefetchReading } from '../lib/books'
import { useApiData } from '../lib/useApiData'
import type { Challenge, Participation } from './types'

/** Progress as the API sends it: the app's Participation plus settlement details. */
export type MyParticipation = Participation & { status?: string; completed?: boolean; claimable?: number; claimed?: boolean; stakeRemaining?: number; penaltySoFar?: number }

export interface MineItem {
  c: Challenge & { endsAt?: string }
  p: MyParticipation
}

export interface PastItem {
  id: string
  title: string
  result: 'Completed' | 'Not completed' | 'Out of strikes' | 'Cancelled' | 'Settling'
  when: string
  /** Gain (reward) or loss (forfeit) in dollars */
  earned: number
  /** Settling, and you'd already made it: a credit stake is back, winnings follow. */
  madeIt?: boolean
  credits?: boolean
}

const month = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

/** The challenges the signed-in person is in (GET /me/challenges), split into running and finished. */
export function useMine() {
  const src = useApiData<{ challenge: MineItem['c']; participation: MyParticipation }[]>('/me/challenges')
  const split = useMemo(() => {
    if (!src.data) return null
    const active: MineItem[] = []
    const finished: PastItem[] = []
    for (const { challenge: c, participation: p } of src.data) {
      // Past its last day counts as ended, even while results settle (dispute window still open).
      const pastEnd = c.status === 'settling' || (c.status === 'live' && !!c.endsAt && Date.now() >= Date.parse(c.endsAt))
      if (pastEnd && p.status === 'active') {
        const madeIt = c.mode === 'count' ? (p.count ?? 0) >= (c.targetCount ?? Infinity) : p.days.filter((d) => d.state === 'verified').length >= (c.requiredDays ?? c.durationDays)
        finished.push({ id: c.id, title: c.title, result: 'Settling', when: month(c.endsAt ?? c.startsAt), earned: 0, madeIt, credits: c.currency === 'credits' })
      } else if (c.status === 'ended' || p.status === 'completed' || p.status === 'failed' || p.status === 'refunded') {
        const completed = Boolean(p.completed)
        finished.push({
          id: c.id,
          title: c.title,
          // Struck out of a no-stake challenge that is still running.
          result: completed ? 'Completed' : p.status === 'refunded' ? 'Cancelled' : p.status === 'failed' && c.status !== 'ended' ? 'Out of strikes' : 'Not completed',
          when: month(c.endsAt ?? c.startsAt),
          earned: p.status === 'refunded' ? 0 : Math.round((completed ? (p.claimable ?? p.stake) - p.stake : -(p.stake - (p.stakeRemaining ?? 0))) * 100) / 100,
        })
      } else {
        active.push({ c, p })
      }
    }
    return { active, finished }
  }, [src.data])
  // Reading challenges: load today's pages in the background, so the book opens straight away.
  useEffect(() => {
    for (const { c, p } of split?.active ?? []) if (c.status === 'live' && p.status === 'active' && c.providers.includes('Reading')) prefetchReading(c.id)
  }, [split])
  return { ...src, mine: split }
}
