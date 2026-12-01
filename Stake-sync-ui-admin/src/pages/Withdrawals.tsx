import { Copy } from 'lucide-react'
import { useState } from 'react'
import { useAdminAuth } from '../auth/context'
import { PAYOUT_ROLES } from '../auth/roles'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Avatar, Button, PageHeader, Tag } from '../components/ui'
import type { Person } from '../data/types'
import { api } from '../lib/api'
import { cx, cr, plural } from '../lib/format'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useAdminApi } from '../lib/useAdminApi'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Status = 'requested' | 'approved' | 'sending' | 'paid' | 'rejected' | 'cancelled' | 'reversed'
type Tab = 'open' | 'paid' | 'rejected' | 'cancelled' | 'reversed'

interface WithdrawalRow {
  id: string
  userId: string
  createdAt: string
  status: Status
  currency: 'NGN' | 'USDC'
  credits: number
  /** Withdrawal fee in credits, part of `credits` */
  fee?: number
  rate: number
  amount: string
  to: string
  destination: { bankCode?: string | null; bankName?: string | null; accountNumber?: string | null; accountName?: string | null; address?: string | null; memo?: string | null }
  note: string | null
  reference: string | null
  paidAt: string | null
  user: (Person & { email: string | null; status: string }) | null
  cashableNow: number
  accountAgeHours: number | null
  nameVerified: boolean
  approvedBy: string[]
  approverIds: string[]
  approvalsNeeded: number
  decidedBy: string | null
}

type FxProblem = 'feed_stale' | 'below_market' | 'above_market' | null

interface Config {
  rates: { ngnPerCreditSell: number | null; ngnPerCreditBuy?: number | null }
  limits: { minUsd: number; dailyMaxUsd: number; dualApprovalUsd: number; cooldownHours: number; feeBps: number; feeMinUsd: number }
  /** Paystack Transfers switched on: approved naira withdrawals can be sent from here. */
  paystackTransfers?: boolean
  /** Market USD/NGN. Naira buying pauses if the buy rate is too far under it, naira payouts if the payout rate is too far over. */
  fx?: { market: number | null; lastRate: number | null; fetchedAt: string | null; stale: boolean; marginPct: number; buyProblem: FxProblem; sellProblem: FxProblem }
}

/** Why naira buying or payouts are paused, or null. */
function fxWarning(fx: Config['fx']) {
  if (!fx) return null
  if (fx.stale) return 'No fresh USD/NGN rate for 24 hours: naira buying and payouts are paused until the feed is back.'
  const parts = [
    fx.buyProblem === 'below_market' && `the buy rate is more than ${fx.marginPct}% under market, so naira buying is paused`,
    fx.sellProblem === 'above_market' && `the payout rate is more than ${fx.marginPct}% over market, so naira payouts are paused`,
  ].filter(Boolean)
  return parts.length ? `Update the rates: ${parts.join('; ')}.` : null
}

const tabs: [Tab, string][] = [
  ['open', 'To do'],
  ['paid', 'Paid'],
  ['rejected', 'Rejected'],
  ['cancelled', 'Cancelled'],
  ['reversed', 'Came back'],
]

/**
 * Members cashing out bought credits. Money moves by hand: approve, send it from the bank or the
 * treasury wallet, then mark it paid with the reference. The credits already left their balance.
 */
export function Withdrawals() {
  const { session } = useAdminAuth()
  const canPay = Boolean(session && PAYOUT_ROLES.includes(session.role))
  const [tab, setTab] = useState<Tab>('open')
  const page = usePaged<WithdrawalRow>(`/admin/withdrawals?status=${tab}`, { limit: 50, notify: true })
  const { data: rows, loading, refresh } = page
  const { data: config, refresh: refreshConfig } = useAdminApi<Config>('/admin/withdrawals/settings')
  const [action, setAction] = useState<{ row: WithdrawalRow; kind: 'paid' | 'reject' } | null>(null)
  const [editing, setEditing] = useState(false)
  const [approving, setApproving] = useState<string | null>(null)
  const [sending, setSending] = useState<string | null>(null)
  const toast = useToast()

  async function approve(r: WithdrawalRow) {
    setApproving(r.id)
    try {
      const res = await api<{ status: string; approvals: number; approvalsNeeded: number }>(`/admin/withdrawals/${r.id}/approve`, { method: 'POST' })
      toast({ title: res.status === 'approved' ? 'Approved. Send the money, then mark it paid.' : `Approval ${res.approvals} of ${res.approvalsNeeded}. Another admin has to approve too.` })
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t approve', body: e instanceof Error ? e.message : 'Try again.' })
    } finally {
      setApproving(null)
    }
  }

  async function send(r: WithdrawalRow) {
    setSending(r.id)
    try {
      const res = await api<{ status: string }>(`/admin/withdrawals/${r.id}/send`, { method: 'POST' })
      toast({ title: res.status === 'paid' ? `${r.amount} sent` : res.status === 'sending' ? `Sending ${r.amount}` : 'Paystack couldn’t send it', body: res.status === 'sending' ? 'It’s marked paid as soon as Paystack confirms.' : undefined })
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t send it', body: e instanceof Error ? e.message : 'Try again.' })
      refresh()
    } finally {
      setSending(null)
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Withdrawals"
        intro="Members cashing out bought credits. Check the person and the account, approve, send the money from the bank or the treasury wallet, then mark it paid with the reference. Rejecting puts the credits back."
        actions={
          canPay && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Rate and limits
            </Button>
          )
        }
      />

      {config && fxWarning(config.fx) && <p className="mb-3 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">{fxWarning(config.fx)}</p>}
      {config && (
        <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4 xl:grid-cols-7">
          {[
            ['Naira per credit', config.rates.ngnPerCreditSell ? `₦${config.rates.ngnPerCreditSell.toLocaleString('en')} out${config.rates.ngnPerCreditBuy ? `, ₦${config.rates.ngnPerCreditBuy.toLocaleString('en')} in` : ''}` : 'Not set: naira closed'],
            ['Market, per $', config.fx?.market ? `₦${config.fx.market.toLocaleString('en', { maximumFractionDigits: 2 })}` : config.fx?.lastRate ? `₦${config.fx.lastRate.toLocaleString('en', { maximumFractionDigits: 2 })} (stale)` : 'Unknown'],
            ['Fee', `${config.limits.feeBps / 100}%, at least ${cr(config.limits.feeMinUsd)}`],
            ['Smallest', cr(config.limits.minUsd)],
            ['Per person a day', cr(config.limits.dailyMaxUsd)],
            ['Two admins from', cr(config.limits.dualApprovalUsd)],
            ['New details wait', plural(config.limits.cooldownHours, 'hour')],
          ].map(([k, v]) => (
            <div key={k} className="bg-surface p-3">
              <dt className="text-xs text-slate">{k}</dt>
              <dd className={cx('font-semibold tabular', !config.rates.ngnPerCreditSell && k === 'Naira per credit' && 'text-miss')}>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Withdrawal status">
        {tabs.map(([k, l]) => (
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
          <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">{tab === 'open' ? 'Nothing to pay. Requests appear here when a member withdraws from their Wallet.' : 'None yet.'}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const mine = r.userId === session?.id
              const iApproved = Boolean(session && r.approverIds.includes(session.id))
              return (
                <li key={r.id} className="rounded-3xl bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      {r.user && <Avatar person={r.user} size={40} />}
                      <div className="min-w-0">
                        <div className="font-semibold">{r.user?.name ?? 'Deleted account'}</div>
                        <div className="truncate text-sm text-slate">{r.user ? `@${r.user.handle}${r.user.email ? `, ${r.user.email}` : ''}` : ''}</div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-display text-2xl font-bold tabular">{r.amount}</div>
                      <div className="text-sm text-slate">
                        {cr(r.credits)}
                        {r.fee ? ` less ${cr(r.fee)} fee` : ''}
                        {r.currency === 'NGN' ? ` at ₦${r.rate.toLocaleString('en')}` : ''}, asked {timeAgo(r.createdAt)}
                      </div>
                    </div>
                  </div>

                  <Destination row={r} />

                  <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
                    {[
                      ['Withdrawable now', cr(r.cashableNow)],
                      ['Account added', r.accountAgeHours === null ? '–' : r.accountAgeHours < 48 ? `${plural(r.accountAgeHours, 'hour')} ago` : `${Math.floor(r.accountAgeHours / 24)} days ago`],
                      ['Name checked by bank', r.currency === 'USDC' ? 'Not needed' : r.nameVerified ? 'Yes' : 'No: check it'],
                      ['Approvals', `${r.approvedBy.length} of ${r.approvalsNeeded}${r.approvedBy.length ? ` (${r.approvedBy.join(', ')})` : ''}`],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-surface p-3">
                        <dt className="text-xs text-slate">{k}</dt>
                        <dd className={cx('font-semibold tabular', v.startsWith('No:') && 'text-gold-ink')}>{v}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-2">
                      <Tag tone={r.status === 'approved' || r.status === 'sending' ? 'cobalt' : r.status === 'paid' ? 'ink' : r.status === 'requested' ? 'gold' : 'plain'}>{statusLabel[r.status]}</Tag>
                      {r.user && r.user.status !== 'active' && <Tag tone="gold">{r.user.status === 'restricted' ? 'Restricted' : 'Suspended'}</Tag>}
                    </span>
                    {canPay && (r.status === 'requested' || r.status === 'approved') ? (
                      <div className="flex gap-2">
                        <Button variant="secondary" onClick={() => setAction({ row: r, kind: 'reject' })}>
                          Reject
                        </Button>
                        {r.status === 'requested' ? (
                          <Button busy={approving === r.id} disabled={mine || iApproved} onClick={() => void approve(r)} title={mine ? 'Another admin has to approve your own withdrawal.' : iApproved ? 'You already approved this.' : undefined}>
                            {iApproved ? 'Waiting for a second admin' : 'Approve'}
                          </Button>
                        ) : config?.paystackTransfers && r.currency === 'NGN' ? (
                          <>
                            <Button variant="secondary" onClick={() => setAction({ row: r, kind: 'paid' })}>
                              Paid by hand
                            </Button>
                            <Button busy={sending === r.id} onClick={() => void send(r)}>
                              Send with Paystack
                            </Button>
                          </>
                        ) : (
                          <Button onClick={() => setAction({ row: r, kind: 'paid' })}>Mark paid</Button>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-slate">
                        {r.status === 'sending' && `Sending through Paystack. Reference ${r.reference}`}
                        {r.status === 'paid' && `Paid${r.paidAt ? ` ${timeAgo(r.paidAt)}` : ''}${r.decidedBy ? ` by ${r.decidedBy}` : ''}. Reference ${r.reference}`}
                        {r.status === 'rejected' && `Rejected${r.decidedBy ? ` by ${r.decidedBy}` : ''}. “${r.note}”`}
                        {r.status === 'cancelled' && (r.note?.startsWith('Cancelled: payment') ? r.note : 'Cancelled by the member')}
                        {r.status === 'reversed' && 'The bank sent the transfer back after it was paid. The credits went back to the member.'}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
            <li className="list-none"><LoadMore list={page} /></li>
          </ul>
        )}
      </div>

      {action && (
        <ActionSheet
          row={action.row}
          kind={action.kind}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            refresh()
          }}
        />
      )}
      {editing && config && (
        <ConfigSheet
          config={config}
          onClose={() => setEditing(false)}
          onDone={() => {
            setEditing(false)
            refreshConfig()
          }}
        />
      )}
    </div>
  )
}

const statusLabel: Record<Status, string> = { requested: 'Waiting for approval', approved: 'Approved, send it', sending: 'Sending', paid: 'Paid', rejected: 'Rejected', cancelled: 'Cancelled', reversed: 'Came back' }

function Destination({ row }: { row: WithdrawalRow }) {
  const toast = useToast()
  const d = row.destination
  const copy = (text: string, what: string) => {
    void navigator.clipboard.writeText(text).then(() => toast({ title: `${what} copied` }))
  }
  const fields: [string, string, boolean][] =
    row.currency === 'NGN'
      ? [
          ['Bank', `${d.bankName} (${d.bankCode})`, false],
          ['Account number', d.accountNumber ?? '', true],
          ['Name on account', d.accountName ?? '', false],
        ]
      : [['USDC address, Stellar network (send from the treasury)', d.address ?? '', true], ...(d.memo ? ([['Memo (must be included)', d.memo, true]] as [string, string, boolean][]) : [])]
  return (
    <div className="mt-4 grid gap-2 rounded-2xl bg-ground p-4 sm:grid-cols-3">
      {fields.map(([k, v, copyable]) => (
        <div key={k} className={cx('min-w-0', row.currency === 'USDC' && 'sm:col-span-3')}>
          <div className="text-xs text-slate">{k}</div>
          <div className="flex items-center gap-1.5">
            <span className="truncate font-mono text-[15px] font-semibold">{v}</span>
            {copyable && (
              <button type="button" aria-label={`Copy ${k.toLowerCase()}`} onClick={() => copy(v, k)} className="grid size-8 shrink-0 place-items-center rounded-lg text-slate hover:bg-surface hover:text-ink">
                <Copy className="size-4" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

function ActionSheet({ row, kind, onClose, onDone }: { row: WithdrawalRow; kind: 'paid' | 'reject'; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const paid = kind === 'paid'
  const ok = text.trim().length >= (paid ? 6 : 3)

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      await api(`/admin/withdrawals/${row.id}/${paid ? 'paid' : 'reject'}`, { method: 'POST', body: paid ? { reference: text.trim() } : { note: text.trim() } })
      toast({ title: paid ? `Marked ${row.amount} paid` : 'Withdrawal rejected, credits returned', body: row.user ? `@${row.user.handle}` : undefined })
      onDone()
    } catch (e) {
      toast({ tone: 'error', title: paid ? 'Couldn’t mark it paid' : 'Couldn’t reject it', body: e instanceof Error ? e.message : 'Try again.' })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={paid ? `Mark ${row.amount} paid` : `Reject ${row.user ? `${row.user.name}’s` : 'this'} withdrawal`}
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          {paid ? 'Mark paid' : 'Reject and return credits'}
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-[15px]">{paid ? `Only after the money left. Send ${row.amount} to ${row.to}, then paste the reference here.` : `${cr(row.credits)} return to their balance, and they see your note.`}</p>
        <label className="block">
          <span className="text-sm font-semibold">{paid ? (row.currency === 'NGN' ? 'Bank transfer reference' : 'Stellar transaction hash') : 'Note to the member'}</span>
          {paid ? (
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={100} className={cx(inputClass, 'mt-2 font-mono')} autoComplete="off" />
          ) : (
            <textarea rows={3} maxLength={280} value={text} onChange={(e) => setText(e.target.value)} className={cx(inputClass, 'mt-2 resize-none')} />
          )}
        </label>
        {paid && <p className="text-sm text-slate">Each reference can close one withdrawal only. The member gets a notification with it.</p>}
      </div>
    </Sheet>
  )
}

function ConfigSheet({ config, onClose, onDone }: { config: Config; onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const [rate, setRate] = useState(config.rates.ngnPerCreditSell ? String(config.rates.ngnPerCreditSell) : '')
  const [buy, setBuy] = useState(config.rates.ngnPerCreditBuy ? String(config.rates.ngnPerCreditBuy) : '')
  const [limits, setLimits] = useState(config.limits)
  const fx = config.fx
  const range = fx?.market ? { floor: Math.ceil(fx.market * (1 - fx.marginPct / 100)), ceiling: Math.floor(fx.market * (1 + fx.marginPct / 100)) } : null
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const rateNum = Number(rate)
  const buyNum = Number(buy)
  const buyChanged = buy !== '' && buyNum !== (config.rates.ngnPerCreditBuy ?? null)
  const rateChanged = (rate !== '' && rateNum !== config.rates.ngnPerCreditSell) || buyChanged
  const limitsChanged = (Object.keys(limits) as (keyof Config['limits'])[]).some((k) => limits[k] !== config.limits[k])
  const outOfRange = Boolean(range && ((rate !== '' && rateNum > range.ceiling) || (buy !== '' && buyNum < range.floor)))
  const ok = reason.trim().length >= 3 && (rateChanged || limitsChanged) && (!rateChanged || rateNum >= 1) && (!buy || buyNum >= rateNum) && !outOfRange

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      if (rateChanged) await api('/admin/withdrawals/settings/rates', { method: 'PUT', body: { ngnPerCreditSell: rateNum, ...(buy ? { ngnPerCreditBuy: buyNum } : {}), reason: reason.trim() } })
      if (limitsChanged) await api('/admin/withdrawals/settings/limits', { method: 'PUT', body: { ...limits, reason: reason.trim() } })
      toast({ title: 'Saved. New requests use it; ones already made keep their rate.' })
      onDone()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save', body: e instanceof Error ? e.message : 'Try again.' })
      setBusy(false)
    }
  }

  const num = (k: keyof Config['limits'], label: string, hint: string) => (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <span className="mt-0.5 block text-sm text-slate">{hint}</span>
      <input type="number" inputMode="numeric" min={0} value={limits[k]} onChange={(e) => setLimits({ ...limits, [k]: Math.max(0, Math.floor(Number(e.target.value))) })} className={cx(inputClass, 'mt-2 tabular')} />
    </label>
  )

  return (
    <Sheet
      title="Rate and limits"
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          Save
        </Button>
      }
    >
      <div className="space-y-5">
        <p className="rounded-2xl bg-ground p-4 text-sm">
          {range && fx?.market ? (
            <>
              Market rate: <span className="font-semibold tabular">₦{fx.market.toLocaleString('en', { maximumFractionDigits: 2 })}</span> per dollar. Keep the payout rate at most{' '}
              <span className="font-semibold tabular">₦{range.ceiling.toLocaleString('en')}</span> and the buy rate at least <span className="font-semibold tabular">₦{range.floor.toLocaleString('en')}</span> ({fx.marginPct}% either side), or naira payouts or buying pause.
            </>
          ) : (
            'No fresh market rate right now. Rates still save, but naira buying and payouts stay paused until the USD/NGN feed is back.'
          )}
        </p>
        <label className="block">
          <span className="text-sm font-semibold">Naira paid per credit</span>
          <span className="mt-0.5 block text-sm text-slate">Keep it below what a credit costs to buy, so the gap covers converting USDC to naira. USDC is always 10 credits = 1 USDC.</span>
          <input type="number" inputMode="decimal" min={1} step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="e.g. 1500" className={cx(inputClass, 'mt-2 tabular')} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Naira a credit costs by bank transfer</span>
          <span className="mt-0.5 block text-sm text-slate">Must be at least the payout rate. Leave empty to use CREDIT_PRICE from the server settings.</span>
          <input type="number" inputMode="decimal" min={1} step="0.01" value={buy} onChange={(e) => setBuy(e.target.value)} placeholder="e.g. 1600" aria-invalid={Boolean(buy) && buyNum < rateNum} className={cx(inputClass, 'mt-2 tabular')} />
        </label>
        {num('minUsd', 'Smallest withdrawal, in credits', 'In credits.')}
        {num('dailyMaxUsd', 'Most per person in 24 hours, in credits', 'Counts everything not rejected or cancelled.')}
        {num('dualApprovalUsd', 'Two admins from, $', 'At or above this, a second admin has to approve.')}
        {num('cooldownHours', 'New payout details wait, hours', 'Protects people whose account was taken over.')}
        {num('feeBps', 'Withdrawal fee, basis points', '150 = 1.5%. Taken from the amount withdrawn.')}
        <label className="block">
          <span className="text-sm font-semibold">Smallest withdrawal fee, in credits</span>
          <span className="mt-0.5 block text-sm text-slate">The fee is never less than this, e.g. 0.50.</span>
          <input type="number" inputMode="decimal" min={0} step="0.01" value={limits.feeMinUsd} onChange={(e) => setLimits({ ...limits, feeMinUsd: Math.max(0, Math.round(Number(e.target.value) * 100) / 100) })} className={cx(inputClass, 'mt-2 tabular')} />
        </label>
        <label className="block">
          <span className="text-sm font-semibold">Reason</span>
          <span className="mt-0.5 block text-sm text-slate">Kept in the audit log.</span>
          <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} className={cx(inputClass, 'mt-2')} />
        </label>
      </div>
    </Sheet>
  )
}
