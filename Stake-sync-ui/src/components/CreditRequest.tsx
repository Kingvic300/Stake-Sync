import { Check, Clock } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cr, crNum, cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import type { CreditRequestsMine as Mine } from '../lib/creditRequests'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button, Field } from './ui'

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/** One line about the latest request: waiting, or what happened in the last two weeks. */
export function CreditRequestStatus({ mine, dark }: { mine: Mine | null; dark?: boolean }) {
  const last = mine?.requests[0]
  if (!last) return null
  const recent = Date.now() - new Date(last.decidedAt ?? last.createdAt).getTime() < 14 * 86_400_000
  if (last.status !== 'pending' && !recent) return null
  const muted = dark ? 'text-white/70' : 'text-slate'
  return (
    <p role="status" className={cx('mt-4 flex items-start gap-2 text-sm', muted)}>
      {last.status === 'pending' ? <Clock size={16} className="mt-0.5 shrink-0" aria-hidden /> : <Check size={16} className="mt-0.5 shrink-0" aria-hidden />}
      <span>
        {last.status === 'pending' && `You asked for ${cr(last.amount)} on ${day(last.createdAt)}. We’ll let you know when it’s decided.`}
        {last.status === 'approved' && `${cr(last.granted ?? last.amount)} added on ${day(last.decidedAt!)}.${last.note && last.granted !== last.amount ? ` ${last.note}` : ''}`}
        {last.status === 'declined' && `Your request for ${cr(last.amount)} wasn’t approved${last.note ? `: ${last.note}` : '.'}`}
      </span>
    </p>
  )
}

/** Ask for more credits: an amount and a sentence on what they're for. An admin decides. */
export function CreditRequestSheet({ mine, onClose, onSent }: { mine: Mine | null; onClose: () => void; onSent: () => void }) {
  const toast = useToast()
  const amounts = mine?.amounts ?? [25, 50, 100]
  const [amount, setAmount] = useState(amounts[1] ?? amounts[0])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = mine?.requests.find((r) => r.status === 'pending')
  const outOfTries = mine !== null && mine.left === 0
  const tooShort = reason.trim().length < 10

  async function send() {
    if (tooShort || busy) return
    setBusy(true)
    try {
      await api('/credits/requests', { method: 'POST', body: { amount, reason: reason.trim() } })
      toast({ title: 'Request sent', body: `We’ll let you know when your request for ${cr(amount)} is decided.`, inbox: false })
      onSent()
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: e instanceof ApiError ? e.message : 'We couldn’t send that. Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  const blocked = Boolean(pending) || outOfTries
  return (
    <Sheet
      title="Ask for credits"
      onClose={onClose}
      width={480}
      footer={
        blocked ? (
          <Button className="w-full" variant="secondary" onClick={onClose}>
            Close
          </Button>
        ) : (
          <Button className="w-full" busy={busy} disabled={tooShort} onClick={() => void send()}>
            Send request
          </Button>
        )
      }
    >
      {pending ? (
        <p className="text-[15px]">
          You asked for {cr(pending.amount)} on {day(pending.createdAt)}. An admin will look at it soon, and you can ask again once it’s decided.
        </p>
      ) : outOfTries ? (
        <p className="text-[15px]">You’ve asked three times in the last 30 days. You can ask again once your oldest request is more than 30 days old.</p>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <p className="text-[15px] text-slate">Running low? Ask for more credits to stake on credit challenges. A person reads each request, usually within a day.</p>
          <fieldset>
            <legend className="text-sm font-semibold">How many credits</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {amounts.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={amount === a}
                  onClick={() => setAmount(a)}
                  className={cx('h-12 rounded-xl font-display text-lg font-bold tabular ring-1 ring-inset', amount === a ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-line hover:ring-slate')}
                >
                  {crNum(a)}
                </button>
              ))}
            </div>
          </fieldset>
          <Field label="What they’re for" hint="A sentence is enough, like the challenge you want to join.">
            <textarea rows={3} maxLength={280} value={reason} onChange={(e) => setReason(e.target.value)} className={cx(inputClass, 'resize-none')} />
          </Field>
          {mine && <p className="text-sm text-slate">You can ask {mine.left === 1 ? 'once more' : `${mine.left} more times`} in the next 30 days.</p>}
        </form>
      )}
    </Sheet>
  )
}
