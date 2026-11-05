import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { useApiData } from '../lib/useApiData'
import { refreshMyOrgs } from '../lib/useMyOrgs'
import type { Person } from '../data/types'
import { useToast } from '../toast/context'
import { RetryPanel } from './RetryPanel'
import { Sheet } from './Sheet'
import { PanelSkeleton } from './Skeleton'
import { Avatar, Button } from './ui'

interface Request {
  id: string
  message: string | null
  at: string
  person: Person
}

/** A short note with the request, for a challenge host or an organization. */
export function AskSheet({ title, intro, path, onClose, onSent }: { title: string; intro: string; path: string; onClose: () => void; onSent: () => void }) {
  const toast = useToast()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function send() {
    setBusy(true)
    try {
      await api(path, { method: 'POST', body: message.trim() ? { message: message.trim() } : {} })
      toast({ title: 'Request sent', body: 'You’ll get a notification when they decide.', inbox: false })
      refreshMyOrgs()
      onSent()
    } catch (err) {
      toast({ tone: 'error', title: 'Request not sent', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={title}
      onClose={onClose}
      width={460}
      footer={
        <Button className="w-full" busy={busy} onClick={() => void send()}>
          Send request
        </Button>
      }
    >
      <p className="text-[15px] text-slate">{intro}</p>
      <label className="mt-4 block">
        <span className="text-sm font-semibold">
          A note <span className="font-normal text-slate">(optional)</span>
        </span>
        <textarea
          id="ask-note"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={280}
          rows={3}
          placeholder="Who you are, or how you know them"
          className="mt-1.5 w-full resize-none rounded-2xl bg-ground px-4 py-3 text-base outline-none focus:ring-2 focus:ring-cobalt/40 sm:text-[15px]"
        />
      </label>
    </Sheet>
  )
}

/**
 * People asking to get in, for a challenge's host or an organization's owners and admins.
 * Accepting a challenge request lets them open it and join; accepting an org request makes them a member.
 */
export function RequestsPanel({ path, kind, onDecided }: { path: string; kind: 'challenge' | 'org'; onDecided?: () => void }) {
  const toast = useToast()
  const src = useApiData<Request[]>(path)
  const [busy, setBusy] = useState<string | null>(null)
  async function decide(r: Request, approve: boolean) {
    setBusy(r.id)
    try {
      await api(`/requests/${r.id}/decide`, { method: 'POST', body: { approve } })
      src.setData((all) => all?.filter((x) => x.id !== r.id) ?? null)
      toast({
        title: approve ? `${r.person.name} accepted` : 'Request declined',
        body: approve ? (kind === 'challenge' ? 'They can join now. We’ve let them know.' : 'They’re a member now.') : 'We’ve let them know.',
        inbox: false,
      })
      onDecided?.()
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t save that', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(null)
    }
  }
  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <PanelSkeleton rows={2} />
  if (!src.data.length)
    return (
      <p className="rounded-3xl bg-surface p-6 text-center text-[15px] text-slate ring-1 ring-line/70">
        No requests right now. People who ask to join show up here, and you get a notification for each one.
      </p>
    )
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70">
      {src.data.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-6">
          <Avatar person={r.person} size={40} />
          <div className="min-w-0 flex-1">
            <span className="block font-semibold">{r.person.name}</span>
            <span className="block text-sm text-slate">
              @{r.person.handle} · asked {new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
            {r.message && <p className={cx('mt-1.5 rounded-xl bg-ground px-3 py-2 text-[15px]')}>“{r.message}”</p>}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button size="sm" busy={busy === r.id} disabled={Boolean(busy)} onClick={() => void decide(r, true)}>
              <Check size={15} /> Accept
            </Button>
            <Button size="sm" variant="secondary" disabled={Boolean(busy)} onClick={() => void decide(r, false)}>
              <X size={15} /> Decline
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}
