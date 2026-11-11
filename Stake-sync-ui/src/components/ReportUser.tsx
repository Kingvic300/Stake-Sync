import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button } from './ui'

const REASONS = ['Harassment', 'Spam or scam', 'Encouraging cheating', 'Fake proof', 'Inappropriate', 'Other'] as const

/** Reporting a member (not one message): goes to the Stake-Sync moderators with an optional note. */
export function ReportUserSheet({ handle, name, onClose }: { handle: string; name: string; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null)
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!reason) return
    setBusy(true)
    try {
      await api('/reports', { method: 'POST', body: { kind: 'account', targetId: handle, reason, ...(detail.trim() ? { detail: detail.trim() } : {}) } })
      toast({ title: 'Report sent', body: `A moderator will look at @${handle}. They aren’t told who reported them.` })
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: 'Report not sent', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={`Report ${name}`}
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" disabled={!reason} busy={busy} onClick={() => void submit()}>
          Send report
        </Button>
      }
    >
      <p className="text-[15px] text-slate">To report one chat message, use the menu on the message instead: the whole conversation goes with it.</p>
      <fieldset className="mt-4 space-y-2">
        <legend className="text-sm font-semibold">What’s wrong?</legend>
        {REASONS.map((r) => (
          <label key={r} className={cx('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-inset', reason === r ? 'bg-cobalt-soft ring-cobalt' : 'ring-line')}>
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--color-cobalt)]" />
            {r}
          </label>
        ))}
      </fieldset>
      <label className="mt-4 block">
        <span className="text-sm font-semibold">What happened? (optional)</span>
        <textarea rows={3} maxLength={1000} value={detail} onChange={(e) => setDetail(e.target.value)} className={cx(inputClass, 'mt-2 resize-none')} />
      </label>
    </Sheet>
  )
}
