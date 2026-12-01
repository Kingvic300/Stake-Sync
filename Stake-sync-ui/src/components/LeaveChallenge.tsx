import { useState } from 'react'
import type { Challenge } from '../data/types'
import { api, ApiError } from '../lib/api'
import { cr, crNum } from '../lib/format'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button } from './ui'

/**
 * Leaving early. Says exactly what's lost before anything happens: the whole stake goes to the
 * forfeit pool and the joining fee isn't returned. Checks stop the moment they confirm.
 */
export function LeaveChallengeSheet({ c, stake, onClose, onLeft }: { c: Challenge; stake: number; onClose: () => void; onLeft: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const loses = stake > 0
  // A 1-on-1 can't continue with one person: leaving ends it and the other person wins.
  const duel = c.format === 'duel'
  // After the start, a group credit challenge keeps its early-leave fee out of the forfeited stake.
  const leavePct = c.fees?.leavePercent ?? 0
  const [openedAt] = useState(() => Date.now())
  const leaveFee = loses && leavePct > 0 && c.format !== 'duel' && new Date(c.startsAt).getTime() <= openedAt ? Math.floor(stake * leavePct) / 100 : 0

  async function leave() {
    setBusy(true)
    try {
      await api(`/challenges/${encodeURIComponent(c.id)}/leave`, { method: 'POST' })
      toast(
        duel
          ? { title: `You forfeited ${c.title}`, body: 'The 1-on-1 has ended.' }
          : { title: `You left ${c.title}`, body: loses ? `Your ${crNum(stake, c.creditPool ?? 'welcome')}-credit stake was forfeited.` : 'Your checks have stopped.' },
      )
      onLeft()
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: e instanceof ApiError ? e.message : 'We couldn’t take you out of this challenge. Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={duel ? `Forfeit ${c.title}?` : `Leave ${c.title}?`}
      onClose={onClose}
      width={460}
      footer={
        <div className="grid gap-2">
          <Button className="w-full" variant="danger" busy={busy} onClick={() => void leave()}>
            {duel ? (loses ? `Forfeit and end the 1-on-1` : 'End the 1-on-1') : loses ? `Leave and forfeit ${cr(stake, c.creditPool ?? 'welcome')}` : 'Leave challenge'}
          </Button>
          <Button className="w-full" variant="secondary" onClick={onClose}>
            Stay in
          </Button>
        </div>
      }
    >
      <ul className="space-y-3 text-[15px]">
        {duel && (
          <li>
            <span className="font-semibold">The 1-on-1 ends right now.</span>{' '}
            {loses
              ? `The other person wins your ${crNum(stake, c.creditPool ?? 'welcome')}-credit stake, less Stake-Sync’s 20% fee. If nobody has accepted yet, your stake comes back instead.`
              : 'Nobody wins anything.'}
          </li>
        )}
        {!duel && loses && (
          <li>
            Your <span className="font-semibold">{crNum(stake, c.creditPool ?? 'welcome')}-credit stake</span> is forfeited, no matter how your days have gone so far.{' '}
            {leaveFee > 0
              ? `Stake-Sync keeps ${cr(leaveFee, c.creditPool ?? 'welcome')} of it (the ${leavePct}% early-leave fee) and the rest goes to the challenge’s forfeit pool. It costs you nothing beyond the stake. The joining fee isn’t returned.`
              : 'It goes to the challenge’s forfeit pool, and the joining fee isn’t returned.'}
          </li>
        )}
        <li>Your checks stop now. You’ll stay on the list, shown as not finished.</li>
        <li>You can’t rejoin this challenge, and this can’t be undone.</li>
      </ul>
    </Sheet>
  )
}
