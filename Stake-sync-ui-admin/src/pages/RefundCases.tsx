import { Copy } from 'lucide-react'
import { useState } from 'react'
import { useAdminAuth } from '../auth/context'
import { PAYOUT_ROLES } from '../auth/roles'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Avatar, Button, PageHeader, Tag } from '../components/ui'
import type { Person } from '../data/types'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Tab = 'open' | 'resolved'
type Resolution = 'refunded' | 'credited' | 'dismissed'

interface RefundCaseRow {
  id: string
  createdAt: string
  provider: string
  externalId: string
  amount: string
  asset: string
  sender: string | null
  memo: string | null
  reason: string
  status: 'open' | 'resolved'
  resolution: Resolution | null
  note: string | null
  reference: string | null
  resolvedAt: string | null
  resolvedBy: string | null
  user: (Person & { email: string | null }) | null
}

const PROVIDERS: Record<string, string> = {
  stellar: 'Stellar',
  paystack: 'Paystack',
  rubies: 'Rubies',
  solana: 'Solana',
  base: 'Base',
  bsc: 'BNB Chain',
  ethereum: 'Ethereum',
  arbitrum: 'Arbitrum',
  polygon: 'Polygon',
}

const RESOLUTIONS: Record<Resolution, string> = { refunded: 'Refunded', credited: 'Credited to the member', dismissed: 'Dismissed' }

/**
 * Money that reached a company account but couldn't be turned into credits automatically: the wrong
 * coin, a missing or unknown memo, under the minimum, or a bank transfer with no price set. Refund it
 * to the sender, credit it to the member as bought credits, or dismiss it, with a note for the audit log.
 */
export function RefundCases() {
  const { session } = useAdminAuth()
  const canResolve = Boolean(session && PAYOUT_ROLES.includes(session.role))
  const [tab, setTab] = useState<Tab>('open')
  const page = usePaged<RefundCaseRow>(`/admin/refund-cases?status=${tab}`, { limit: 50, notify: true })
  const { data: rows, loading, refresh } = page
  const [resolving, setResolving] = useState<{ row: RefundCaseRow; resolution: Resolution } | null>(null)
  const toast = useToast()
  const copy = (text: string, what: string) => void navigator.clipboard.writeText(text).then(() => toast({ title: `${what} copied` }))

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Refunds"
        intro="Money that arrived but couldn’t be credited automatically. Send it back to the sender, credit the member by hand, or dismiss it. Every decision goes in the audit log."
      />
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Refund status">
        {(
          [
            ['open', 'To do'],
            ['resolved', 'Done'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', tab === k ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
          >
            {l}
            {k === 'open' && rows && tab === 'open' && <span className="ml-1.5 tabular opacity-70">{rows.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {loading ? (
          <PanelSkeleton rows={4} />
        ) : !rows?.length ? (
          <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">{tab === 'open' ? 'Nothing to refund. Deposits that can’t be credited automatically appear here.' : 'None yet.'}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-3xl bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {r.user && <Avatar person={r.user} size={40} />}
                    <div className="min-w-0">
                      <div className="font-semibold">{r.user?.name ?? 'No matching member'}</div>
                      <div className="truncate text-sm text-slate">{r.user ? `@${r.user.handle}${r.user.email ? `, ${r.user.email}` : ''}` : 'Refund it to the sender.'}</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-bold tabular">
                      {Number(r.amount).toLocaleString('en', { maximumFractionDigits: 7 })} {r.asset}
                    </div>
                    <div className="text-sm text-slate">
                      {PROVIDERS[r.provider] ?? r.provider}, {timeAgo(r.createdAt)}
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-[15px]">{r.reason}</p>

                <div className="mt-4 grid gap-2 rounded-2xl bg-ground p-4 sm:grid-cols-3">
                  {(
                    [
                      ['Sender', r.sender],
                      ['Memo or tag', r.memo],
                      ['Transaction', r.externalId],
                    ] as [string, string | null][]
                  ).map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <div className="text-xs text-slate">{k}</div>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-mono text-[15px] font-semibold">{v ?? '–'}</span>
                        {v && (
                          <button type="button" aria-label={`Copy ${k.toLowerCase()}`} onClick={() => copy(v, k)} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate hover:bg-surface hover:text-ink">
                            <Copy className="size-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  {r.status === 'open' ? <Tag tone="gold">Waiting</Tag> : <Tag tone="ink">{RESOLUTIONS[r.resolution ?? 'dismissed']}</Tag>}
                  {r.status === 'open' ? (
                    canResolve && (
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" onClick={() => setResolving({ row: r, resolution: 'dismissed' })}>
                          Dismiss
                        </Button>
                        {r.user && (
                          <Button variant="secondary" onClick={() => setResolving({ row: r, resolution: 'credited' })}>
                            Credit the member
                          </Button>
                        )}
                        <Button onClick={() => setResolving({ row: r, resolution: 'refunded' })}>Mark refunded</Button>
                      </div>
                    )
                  ) : (
                    <p className="text-sm text-slate">
                      {RESOLUTIONS[r.resolution ?? 'dismissed']}
                      {r.resolvedBy ? ` by ${r.resolvedBy}` : ''}
                      {r.resolvedAt ? ` ${timeAgo(r.resolvedAt)}` : ''}. “{r.note}”{r.reference ? ` Reference ${r.reference}` : ''}
                    </p>
                  )}
                </div>
              </li>
            ))}
            <li className="list-none"><LoadMore list={page} /></li>
          </ul>
        )}
      </div>

      {resolving && (
        <ResolveSheet
          row={resolving.row}
          resolution={resolving.resolution}
          onClose={() => setResolving(null)}
          onDone={() => {
            setResolving(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

function ResolveSheet({ row, resolution, onClose, onDone }: { row: RefundCaseRow; resolution: Resolution; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [note, setNote] = useState('')
  const [reference, setReference] = useState('')
  // A USDC deposit is 1:1; anything else the admin converts.
  const [credits, setCredits] = useState(row.asset === 'USDC' ? String(Math.floor(Number(row.amount) * 100) / 100) : '')
  const creditNum = Number(credits)
  const [busy, setBusy] = useState(false)
  const refunded = resolution === 'refunded'
  const credited = resolution === 'credited'
  const ok = note.trim().length >= 3 && (!refunded || reference.trim().length >= 6) && (!credited || (creditNum > 0 && /^\d+(\.\d{1,2})?$/.test(credits)))

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/refund-cases/${row.id}`, { method: 'POST', body: { resolution, note: note.trim(), ...(refunded ? { reference: reference.trim() } : {}), ...(credited ? { credits: creditNum } : {}) } })
      toast({ title: `${RESOLUTIONS[resolution]}: ${row.amount} ${row.asset}` })
      onDone()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save', body: e instanceof Error ? e.message : 'Try again.' })
      setBusy(false)
    }
  }

  const intro = refunded
    ? `Only after the money left. Send ${row.amount} ${row.asset} back to ${row.sender ?? 'the sender'}${row.memo ? ' (check whether their exchange needs a memo)' : ''}, then paste the reference.`
    : credited
      ? `Adds bought credits to ${row.user ? `@${row.user.handle}` : 'the member'} for this deposit, once. Bank deposits still wait 7 days before they can be withdrawn.`
      : 'Close it without a refund, for example a test payment from the team.'

  return (
    <Sheet
      title={RESOLUTIONS[resolution]}
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          Save
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-[15px]">{intro}</p>
        {credited && (
          <label className="block">
            <span className="text-sm font-semibold">Credits to add</span>
            <span className="mt-0.5 block text-sm text-slate">{row.asset === 'USDC' ? '1 USDC = 10 credits.' : `Convert ${row.amount} ${row.asset} at today’s rate.`}</span>
            <input type="number" inputMode="decimal" min={0.01} step="0.01" value={credits} onChange={(e) => setCredits(e.target.value)} className={cx(inputClass, 'mt-2 tabular')} />
          </label>
        )}
        {refunded && (
          <label className="block">
            <span className="text-sm font-semibold">Refund transaction hash or bank reference</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={140} className={cx(inputClass, 'mt-2 font-mono')} autoComplete="off" />
          </label>
        )}
        <label className="block">
          <span className="text-sm font-semibold">Note</span>
          <span className="mt-0.5 block text-sm text-slate">Kept in the audit log.</span>
          <textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={cx(inputClass, 'mt-2 resize-none')} />
        </label>
      </div>
    </Sheet>
  )
}
