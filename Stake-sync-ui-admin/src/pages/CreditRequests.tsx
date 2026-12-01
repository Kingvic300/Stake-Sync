import { useState } from 'react'
import { useAdminAuth } from '../auth/context'
import { CREDIT_ROLES } from '../auth/roles'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Avatar, Button, PageHeader, Tag } from '../components/ui'
import type { Person } from '../data/types'
import { api } from '../lib/api'
import { cx, cr } from '../lib/format'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Status = 'pending' | 'approved' | 'declined'

interface CreditRequestRow {
  id: string
  amount: number
  granted: number | null
  reason: string
  status: Status
  note: string | null
  createdAt: string
  decidedAt: string | null
  user: (Person & { email: string | null; joined: string; status: string }) | null
  balance: number
  risk: number
  granted90d: number
  requestsTotal: number
  decidedBy: string | null
}

const tabs: [Status, string][] = [
  ['pending', 'Waiting'],
  ['approved', 'Approved'],
  ['declined', 'Declined'],
]

/** Members asking for more credits. Approving adds them to the person's balance at once. */
export function CreditRequests() {
  const { session } = useAdminAuth()
  const canDecide = Boolean(session && CREDIT_ROLES.includes(session.role))
  const [status, setStatus] = useState<Status>('pending')
  const page = usePaged<CreditRequestRow>(`/admin/credit-requests?status=${status}`, { limit: 50, notify: true })
  const { data: rows, loading, refresh } = page
  const [deciding, setDeciding] = useState<{ row: CreditRequestRow; approve: boolean } | null>(null)

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Credit requests"
        intro="Members asking for free credits. Look at their balance, how long they’ve been here and their risk before deciding. The person sees your note."
      />
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Request status">
        {tabs.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={status === k}
            onClick={() => setStatus(k)}
            className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', status === k ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
          >
            {l}
            {k === 'pending' && rows && status === 'pending' && <span className="ml-1.5 tabular opacity-70">{rows.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {loading ? (
          <PanelSkeleton rows={4} />
        ) : !rows?.length ? (
          <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">
            {status === 'pending' ? 'Nothing waiting. Requests appear here when a member taps “Ask for credits” in their Wallet.' : 'None yet.'}
          </p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-3xl bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {r.user && <Avatar person={r.user} size={40} />}
                    <div className="min-w-0">
                      <div className="font-semibold">{r.user?.name ?? 'Deleted account'}</div>
                      <div className="truncate text-sm text-slate">
                        {r.user ? `@${r.user.handle}${r.user.email ? `, ${r.user.email}` : ''}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-bold tabular">{cr(r.amount)}</div>
                    <div className="text-sm text-slate">asked {timeAgo(r.createdAt)}</div>
                  </div>
                </div>

                <p className="mt-4 text-[15px]">“{r.reason}”</p>

                <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
                  {[
                    ['Balance now', cr(r.balance)],
                    ['Granted, last 90 days', cr(r.granted90d)],
                    ['Requests so far', String(r.requestsTotal)],
                    ['Member since', r.user ? new Date(r.user.joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '–'],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-surface p-3">
                      <dt className="text-xs text-slate">{k}</dt>
                      <dd className="font-semibold tabular">{v}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className={cx('inline-flex items-center gap-1.5 text-sm font-semibold tabular', r.risk >= 80 ? 'text-miss' : r.risk >= 50 ? 'text-gold-ink' : 'text-calm')}>
                    <span className={cx('size-2 rounded-full', r.risk >= 80 ? 'bg-miss' : r.risk >= 50 ? 'bg-gold' : 'bg-calm')} /> Risk {r.risk}
                    {r.user && r.user.status !== 'active' && <Tag tone="gold">{r.user.status === 'restricted' ? 'Restricted' : 'Suspended'}</Tag>}
                  </span>
                  {r.status === 'pending' ? (
                    canDecide && (
                      <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => setDeciding({ row: r, approve: false })}>
                          Decline
                        </Button>
                        <Button onClick={() => setDeciding({ row: r, approve: true })}>Approve</Button>
                      </div>
                    )
                  ) : (
                    <p className="text-sm text-slate">
                      {r.status === 'approved' ? `Granted ${cr(r.granted ?? r.amount)}` : 'Declined'}
                      {r.decidedBy ? ` by ${r.decidedBy}` : ''}
                      {r.decidedAt ? `, ${timeAgo(r.decidedAt)}` : ''}
                      {r.note ? `. “${r.note}”` : ''}
                    </p>
                  )}
                </div>
              </li>
            ))}
            <li className="list-none"><LoadMore list={page} /></li>
          </ul>
        )}
      </div>

      {deciding && <DecideSheet row={deciding.row} approve={deciding.approve} onClose={() => setDeciding(null)} onDone={refresh} />}
    </div>
  )
}

function DecideSheet({ row, approve, onClose, onDone }: { row: CreditRequestRow; approve: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [amount, setAmount] = useState(row.amount)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const options = [25, 50, 100].filter((a) => a <= row.amount)
  const ok = note.trim().length >= 3
  const name = row.user?.name.split(' ')[0] ?? 'They'

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/credit-requests/${row.id}`, { method: 'POST', body: { approve, note: note.trim(), ...(approve && amount !== row.amount ? { amount } : {}) } })
      toast({ title: approve ? `Granted ${cr(amount)}` : 'Request declined', body: row.user ? `@${row.user.handle}` : undefined })
      onDone()
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: approve ? 'Couldn’t grant credits' : 'Couldn’t decline the request', body: e instanceof Error ? e.message : 'Try again.' })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={approve ? `Grant credits to ${row.user?.name ?? 'this member'}` : `Decline ${row.user ? `${row.user.name}’s` : 'this'} request`}
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          {approve ? `Grant ${cr(amount)}` : 'Decline request'}
        </Button>
      }
    >
      <div className="space-y-5">
        {approve && (
          <fieldset>
            <legend className="text-sm font-semibold">Amount</legend>
            <p className="mt-0.5 text-sm text-slate">They asked for {cr(row.amount)}. You can grant less.</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {options.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={amount === a}
                  onClick={() => setAmount(a)}
                  className={cx('h-11 rounded-xl font-semibold tabular ring-1 ring-inset', amount === a ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-line hover:ring-slate')}
                >
                  {cr(a)}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <label className="block">
          <span className="text-sm font-semibold">Note to {name}</span>
          <span className="mt-0.5 block text-sm text-slate">{approve ? 'Shown with the credits, and kept in the audit log.' : 'Tell them why, so they know what to do next. Kept in the audit log.'}</span>
          <textarea rows={3} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputClass, 'mt-2 resize-none')} />
        </label>
        <p className="text-sm text-slate">{approve ? 'The credits go into their balance straight away and they get a notification.' : 'They get a notification with your note and can ask again later.'}</p>
      </div>
    </Sheet>
  )
}
