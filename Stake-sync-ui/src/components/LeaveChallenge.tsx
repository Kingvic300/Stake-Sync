import { useState } from 'react'
import type { Challenge } from '../data/types'
import { api, ApiError } from '../lib/api'
import { usd } from '../lib/format'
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
  const unit = c.currency === 'credits' ? ' in credits' : ''
  const loses = stake > 0

  async function leave() {
    setBusy(true)
    try {
      await api(`/challenges/${encodeURIComponent(c.id)}/leave`, { method: 'POST' })
      toast({ title: `You left ${c.title}`, body: loses ? `Your ${usd(stake)} stake${unit} was forfeited.` : 'Your checks have stopped.' })
      onLeft()
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: e instanceof ApiError ? e.message : 'We couldn’t take you out of this challenge. Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`Leave ${c.title}?`}
      onClose={onClose}
      width={460}
      footer={
        <div className="grid gap-2">
          <Button className="w-full" variant="danger" busy={busy} onClick={() => void leave()}>
            {loses ? `Leave and forfeit ${usd(stake)}${unit}` : 'Leave challenge'}
          </Button>
          <Button className="w-full" variant="secondary" onClick={onClose}>
            Stay in
          </Button>
        </div>
      }
    >
      <ul className="space-y-3 text-[15px]">
        {loses && (
          <li>
            Your <span className="font-semibold">{usd(stake)} stake{unit}</span> is forfeited, however your days have gone so far. It goes to the challenge’s forfeit pool, and the joining fee isn’t returned.
          </li>
        )}
        <li>Your checks stop now. You’ll stay on the list, shown as not finished.</li>
        <li>You can’t rejoin this challenge, and this can’t be undone.</li>
      </ul>
    </Sheet>
  )
}
