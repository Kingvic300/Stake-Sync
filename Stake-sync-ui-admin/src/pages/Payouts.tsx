import { useEffect, useState } from 'react'
import { PanelSkeleton } from '../components/Skeleton'
import { Button, Field, PageHeader } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'

type Status = 'prepared' | 'sending' | 'paid' | 'expired'

interface PayoutRow {
  id: string
  status: Status
  to: string
  amount: string
  note: string
  stellarHash: string | null
  expiresAt: string
  paidAt: string | null
  createdAt: string
}

interface Prepared extends PayoutRow {
  from: string
  xdr: string
}

const STATUS_LABEL: Record<Status, string> = { prepared: 'Waiting for signatures', sending: 'Sending', paid: 'Paid', expired: 'Expired' }

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

/**
 * Owner payouts: prepare an unsigned USDC payment from the treasury, sign it outside the app with the
 * treasury signers, then paste the signed copy here to submit it.
 */
export function Payouts() {
  const toast = useToast()
  const [rows, setRows] = useState<PayoutRow[] | null>(null)
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [prepared, setPrepared] = useState<Prepared | null>(null)
  const [signed, setSigned] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const load = () =>
    api<PayoutRow[]>('/admin/payouts')
      .then(setRows)
      .catch(() => setRows([]))

  useEffect(() => {
    void load()
    // Loaded once on open; refreshed after each action below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Please try again.')

  async function prepare() {
    setPreparing(true)
    try {
      const out = await api<Prepared>('/admin/payouts', { method: 'POST', body: { to: to.trim(), amount: amount.trim(), note: note.trim() } })
      setPrepared(out)
      setSigned('')
      toast({ tone: 'info', title: 'Payout prepared', body: 'Sign it with the treasury signers, then paste the signed copy below.', inbox: false })
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t prepare the payout', body: errorText(e), inbox: false })
    } finally {
      setPreparing(false)
    }
  }

  async function submit() {
    if (!prepared) return
    setSubmitting(true)
    try {
      const out = await api<PayoutRow>(`/admin/payouts/${prepared.id}/submit`, { method: 'POST', body: { signedXdr: signed.trim() } })
      toast({ tone: 'success', title: 'Payout sent', body: `${out.amount} USDC to ${short(out.to)}.`, inbox: false })
      setPrepared(null)
      setSigned('')
      setTo('')
      setAmount('')
      setNote('')
      void load()
    } catch (e) {
      toast({ tone: 'error', title: 'Stellar didn’t take it', body: errorText(e), inbox: false })
    } finally {
      setSubmitting(false)
    }
  }

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text)
    toast({ tone: 'info', title: 'Copied', inbox: false })
  }

  return (
    <div>
      <PageHeader title="Owner payouts" intro="Send USDC from the treasury to a wallet you own. The app builds the transaction; the treasury signers sign it outside the app; then it's submitted here." />

      <section className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl bg-surface p-6 shadow-(--shadow-card)">
          <h2 className="text-lg font-semibold">1. Prepare</h2>
          <div className="mt-4 grid gap-4">
            <Field label="Destination wallet" hint="A Stellar address starting with G. It needs a USDC trustline.">
              <input className={inputClass} value={to} onChange={(e) => setTo(e.target.value)} placeholder="G…" spellCheck={false} />
            </Field>
            <Field label="Amount (USDC)" hint="Up to 7 decimal places.">
              <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="125.50" />
            </Field>
            <Field label="Note" hint="Shown in the audit log.">
              <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Owner payout, Nov" />
            </Field>
            <div>
              <Button onClick={prepare} busy={preparing} disabled={!to.trim() || !amount.trim()}>
                Prepare payout
              </Button>
            </div>
          </div>

          {prepared && (
            <div className="mt-6 grid gap-3 rounded-2xl bg-ground p-4">
              <div className="text-sm">
                <span className="font-semibold">{prepared.amount} USDC</span> from <span className="font-mono">{short(prepared.from)}</span> to{' '}
                <span className="font-mono">{short(prepared.to)}</span>
              </div>
              <div className="text-sm text-slate">Expires {timeAgo(prepared.expiresAt)}. Sign it, then paste the signed copy below before it expires.</div>
              <textarea readOnly rows={4} value={prepared.xdr} className={`${inputClass} font-mono text-xs`} aria-label="Unsigned transaction" />
              <div>
                <Button variant="ghost" onClick={() => copy(prepared.xdr)}>
                  Copy unsigned transaction
                </Button>
              </div>
              <Field label="2. Signed transaction" hint="Paste the signed transaction text from your signers.">
                <textarea rows={4} value={signed} onChange={(e) => setSigned(e.target.value)} className={`${inputClass} font-mono text-xs`} placeholder="AAAA…" spellCheck={false} />
              </Field>
              <div className="flex gap-3">
                <Button onClick={submit} busy={submitting} disabled={!signed.trim()}>
                  Submit to Stellar
                </Button>
                <Button variant="ghost" onClick={() => setPrepared(null)}>
                  Discard
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-surface p-6 shadow-(--shadow-card)">
          <h2 className="text-lg font-semibold">Recent payouts</h2>
          {rows === null ? (
            <PanelSkeleton />
          ) : rows.length === 0 ? (
            <p className="mt-4 text-sm text-slate">No payouts yet.</p>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {rows.map((r) => (
                <li key={r.id} className="grid gap-1 py-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold">{r.amount} USDC</span>
                    <span className="text-slate">{STATUS_LABEL[r.status]}</span>
                  </div>
                  <div className="font-mono text-xs text-slate">{short(r.to)}</div>
                  <div className="text-xs text-slate">
                    {r.note || 'No note'} · {timeAgo(r.createdAt)}
                    {r.stellarHash && <span className="font-mono"> · {short(r.stellarHash)}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  )
}
