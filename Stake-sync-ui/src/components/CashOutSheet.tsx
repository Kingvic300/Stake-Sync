import { Landmark, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx, cr, creditsToUsd, CREDITS_PER_USD, plural } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { veilClient, veilErrorText } from '../wallet/veil/veilClient'
import { ComingSoonTag } from './ComingSoonTag'
import { Select } from './Select'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'

type Currency = 'NGN' | 'USDC'

interface PayoutAccount {
  id: string
  currency: Currency
  label: string
  accountName: string | null
  nameVerified: boolean
  /** Set while new details are still cooling off */
  opensAt: string | null
}
interface WithdrawalItem {
  id: string
  createdAt: string
  status: 'requested' | 'approved' | 'sending' | 'paid' | 'rejected' | 'cancelled' | 'reversed'
  currency: Currency
  credits: number
  /** Withdrawal fee, in credits, part of `credits` */
  fee?: number
  amount: string
  to: string
  note: string | null
  reference: string | null
}
interface Overview {
  cashable: number
  /** Bought credits still on hold after a recent card or bank payment, and when the last of them frees up */
  held?: number
  heldUntil?: string | null
  hold?: { cardDays: number; bankDays: number }
  /** Withdrawal fee: bps of the amount (150 = 1.5%), at least minUsd */
  fee?: { bps: number; minUsd: number }
  rates: { NGN: number | null; USDC: number }
  /** Payout types open right now (USDC is off until it's switched on) */
  currencies?: Currency[]
  limits: { minUsd: number; dailyMaxUsd: number; cooldownHours: number }
  accounts: PayoutAccount[]
  withdrawals: WithdrawalItem[]
}

const statusText: Record<WithdrawalItem['status'], string> = {
  requested: 'Waiting for review',
  approved: 'Approved, being sent',
  sending: 'Being sent to your bank',
  paid: 'Sent',
  rejected: 'Not sent, credits returned',
  cancelled: 'Cancelled',
  reversed: 'Came back from the bank, credits returned',
}

/** The fee on a withdrawal of `value` credits, as the server works it out: a share, at least the minimum, never more than the amount. */
function feeFor(value: number, fee: Overview['fee']) {
  if (!fee || value <= 0) return 0
  return Math.min(value, Math.max(Math.floor(value * fee.bps) / 10_000, fee.minUsd))
}

const holdText = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const opensText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * Withdraw bought credits (and what was won with them) to a Nigerian bank account in naira, or as
 * USDC. The credits leave the balance as soon as you ask; the team checks and sends it, and it can
 * be cancelled until then.
 */
export function CashOutSheet({ onClose }: { onClose: () => void }) {
  const data = useApiData<Overview>('/withdrawals')
  const ledger = useLedger()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const d = data.data

  if (!d) {
    return (
      <Sheet title="Withdraw" onClose={onClose}>
        <div className="space-y-3">
          <Bone className="h-16 w-full" />
          <Bone className="h-12 w-full" />
          <Bone className="h-12 w-full" />
        </div>
      </Sheet>
    )
  }

  if (adding || !d.accounts.length) {
    return (
      <AddAccount
        cooldownHours={d.limits.cooldownHours}
        usdc={(d.currencies ?? ['NGN']).includes('USDC')}
        onClose={d.accounts.length ? () => setAdding(false) : onClose}
        onAdded={(id) => {
          setAdding(false)
          setAccountId(id)
          data.refresh()
        }}
      />
    )
  }

  const account = d.accounts.find((a) => a.id === accountId) ?? d.accounts[0]
  // The box is in credits; everything below works in dollars, which is what the server keeps.
  const value = creditsToUsd(Number(amount))
  const rate = account.currency === 'NGN' ? d.rates.NGN : 1
  const fee = feeFor(value, d.fee)
  const net = value - fee
  const receive = rate && net > 0 ? (account.currency === 'NGN' ? `₦${(Math.floor(net * rate * 100) / 100).toLocaleString('en', { minimumFractionDigits: 2 })}` : `${(Math.floor(net * 100) / 100).toFixed(2)} USDC`) : null
  const feeNote = d.fee && d.fee.bps > 0 ? `${d.fee.bps / 100}% fee, at least ${cr(d.fee.minUsd)}` : null
  const held = d.held ?? 0
  const problem = account.opensAt
    ? `New payout details are held for ${plural(d.limits.cooldownHours, 'hour')} to keep your money safe. This one opens ${opensText(account.opensAt)}.`
    : account.currency === 'NGN' && !d.rates.NGN
      ? 'Naira withdrawals are being set up. Choose a USDC address, or try again later.'
      : value > d.cashable
        ? `You can withdraw up to ${cr(d.cashable)}.${held > 0 && d.heldUntil ? ` ${cr(held)} you bought recently is on hold until ${holdText(d.heldUntil)}.` : ''}`
        : value > 0 && value < d.limits.minUsd
          ? `The smallest withdrawal is ${cr(d.limits.minUsd)}.`
          : null
  const ok = value >= d.limits.minUsd && !problem && /^\d+(\.\d{1,2})?$/.test(amount)

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      await api('/withdrawals', { method: 'POST', body: { accountId: account.id, amount: value } })
      toast({ title: 'Withdrawal requested', body: `${receive} to ${account.label}. It’s sent within 2–3 working days, and we’ll let you know when it goes.` })
      setAmount('')
      ledger.refresh()
      data.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t request the withdrawal', body: e instanceof ApiError ? e.message : 'Nothing was taken. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function cancel(w: WithdrawalItem) {
    // Optimistic: shows as cancelled straight away, and goes back if the server says no.
    data.setData((prev) => (prev ? { ...prev, cashable: prev.cashable + w.credits, withdrawals: prev.withdrawals.map((x) => (x.id === w.id ? { ...x, status: 'cancelled' } : x)) } : prev))
    try {
      await api(`/withdrawals/${w.id}/cancel`, { method: 'POST' })
      toast({ title: 'Withdrawal cancelled', body: `${cr(w.credits)} is back in your credits.` })
      ledger.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t cancel', body: e instanceof ApiError ? e.message : 'Please try again.' })
    }
    data.refresh()
  }

  async function remove(a: PayoutAccount) {
    try {
      await api(`/withdrawals/accounts/${a.id}`, { method: 'DELETE' })
      if (accountId === a.id) setAccountId(null)
      data.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t remove it', body: e instanceof ApiError ? e.message : 'Please try again.' })
    }
  }

  async function cashOutWithVeil() {
    const veil = veilClient()
    if (!veil) {
      toast({ tone: 'error', title: 'Veil didn’t load', body: 'Check your connection, then try again.' })
      return
    }
    try {
      await veil.cashOut()
    } catch (e) {
      toast({ tone: 'error', title: 'Cash out didn’t finish', body: veilErrorText(e), inbox: false })
    }
  }

  return (
    <Sheet
      title="Withdraw"
      onClose={onClose}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          {receive ? `Withdraw ${receive}` : 'Withdraw'}
        </Button>
      }
    >
      <div className="rounded-2xl bg-ground p-4">
        <div className="text-sm text-slate">You can withdraw</div>
        <div className="font-display text-3xl font-bold tabular">{cr(d.cashable)}</div>
        <Button variant="secondary" className="mt-3 w-full" onClick={() => void cashOutWithVeil()}>
          Cash out with Veil
        </Button>
        <div className="text-sm text-slate">Bought credits and what you won with them. Welcome credits stay in the app.</div>
        {held > 0 && d.heldUntil && (
          <p className="mt-2 text-sm">
            <span className="font-semibold">{cr(held)} on hold until {holdText(d.heldUntil)}.</span>{' '}
            <span className="text-slate">
              Credits bought by card wait {d.hold?.cardDays ?? 14} days and by bank transfer {d.hold?.bankDays ?? 7} days before they can be withdrawn, in case the payment is reversed. You can stake them meanwhile.
            </span>
          </p>
        )}
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Send to</legend>
        <ul className="mt-2 space-y-2">
          {d.accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={account.id === a.id}
                onClick={() => setAccountId(a.id)}
                className={cx('flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset', account.id === a.id ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-line hover:ring-slate')}
              >
                {a.currency === 'NGN' ? <Landmark size={18} className="shrink-0 text-slate" /> : <WalletIcon size={18} className="shrink-0 text-slate" />}
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.label}</span>
                  <span className="block truncate text-sm text-slate">
                    {a.currency === 'NGN' ? `${a.accountName ?? ''}${a.nameVerified ? ', checked with the bank' : ''}` : 'USDC on Stellar'}
                    {a.opensAt ? `. Opens ${opensText(a.opensAt)}` : ''}
                  </span>
                </span>
              </button>
              <button type="button" aria-label={`Remove ${a.label}`} onClick={() => void remove(a)} className="grid size-10 shrink-0 place-items-center rounded-xl text-slate hover:bg-ground hover:text-miss">
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
        {d.accounts.length < 3 && (
          <button type="button" onClick={() => setAdding(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt">
            <Plus size={16} /> Add a bank account or USDC address
          </button>
        )}
      </fieldset>

      <label className="mt-5 block">
        <span className="text-sm font-semibold">Credits to withdraw</span>
        <span className="mt-0.5 block text-sm text-slate">
          {account.currency === 'NGN' ? (d.rates.NGN ? `1 credit = ₦${(d.rates.NGN / CREDITS_PER_USD).toLocaleString('en', { maximumFractionDigits: 2 })}.` : '') : `${CREDITS_PER_USD} credits = 1 USDC.`} Up to {cr(d.limits.dailyMaxUsd)} a day.{feeNote ? ` ${feeNote}.` : ''}
        </span>
        <div className="relative mt-2">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="0.00"
            aria-invalid={Boolean(problem && value > 0)}
            className={cx(inputClass, 'pr-20 font-display text-lg font-semibold tabular', problem && value > 0 && 'ring-miss')}
          />
          <button type="button" onClick={() => setAmount(String(Math.min(d.cashable, d.limits.dailyMaxUsd)))} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg px-2 py-1 text-sm font-semibold text-cobalt hover:bg-ground">
            Max
          </button>
        </div>
      </label>
      {problem ? (
        <p className="mt-2 text-sm text-miss">{problem}</p>
      ) : (
        receive && (
          <p className="mt-2 text-sm text-slate">
            You get {receive}
            {fee > 0 ? ` after the ${cr(fee)} fee` : ''}. This is a request: the team checks it and sends it within 2–3 working days. You can cancel until it’s approved.
          </p>
        )
      )}

      {d.withdrawals.length > 0 && (
        <section className="mt-7">
          <h3 className="text-sm font-semibold">Recent withdrawals</h3>
          <ul className="mt-2 divide-y divide-line">
            {d.withdrawals.slice(0, 6).map((w) => (
              <li key={w.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="font-semibold tabular">
                    {w.amount} <span className="font-normal text-slate">to {w.to}</span>
                  </div>
                  <div className={cx('text-sm', w.status === 'rejected' || w.status === 'reversed' ? 'text-miss' : 'text-slate')}>
                    {statusText[w.status]}
                    {w.status === 'rejected' && w.note ? `: ${w.note}` : ''}
                    {w.status === 'paid' && w.reference ? `. Reference ${w.reference}` : ''}
                  </div>
                </div>
                {w.status === 'requested' && (
                  <Button variant="secondary" size="sm" onClick={() => void cancel(w)}>
                    Cancel
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  )
}

function AddAccount({ cooldownHours, usdc, onClose, onAdded }: { cooldownHours: number; usdc: boolean; onClose: () => void; onAdded: (id: string) => void }) {
  const toast = useToast()
  const banks = useApiData<{ code: string; name: string }[]>('/credits/banks')
  const [currency, setCurrency] = useState<Currency>('NGN')
  const [bankCode, setBankCode] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountName, setAccountName] = useState('')
  const [address, setAddress] = useState('')
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)
  const bank = banks.data?.find((b) => b.code === bankCode)
  const ok = currency === 'NGN' ? Boolean(bank) && /^\d{10}$/.test(accountNumber) && accountName.trim().length >= 3 : /^[GC][A-Z2-7]{55}$/.test(address.trim())

  async function save() {
    if (!ok) return
    setBusy(true)
    try {
      const body = currency === 'NGN' ? { currency, bankCode, bankName: bank!.name, accountNumber, accountName: accountName.trim() } : { currency, address: address.trim(), ...(memo.trim() ? { memo: memo.trim() } : {}) }
      const a = await api<PayoutAccount>('/withdrawals/accounts', { method: 'POST', body })
      toast({ title: 'Payout details saved', body: `You can withdraw to them in ${plural(cooldownHours, 'hour')}. That wait keeps your money safe if someone gets into your account.` })
      onAdded(a.id)
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save those details', body: e instanceof ApiError ? e.message : 'Please try again.' })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Where should we send it?"
      onClose={onClose}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void save()}>
          Save
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-ground p-1" role="tablist" aria-label="Payout type">
        {(
          [
            ['NGN', 'Bank account (naira)'],
            ['USDC', 'USDC (Stellar)'],
          ] as const
        ).map(([k, l]) => {
          const soon = k === 'USDC' && !usdc
          return (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={currency === k}
              aria-disabled={soon}
              disabled={soon}
              onClick={() => setCurrency(k)}
              className={cx('inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors', currency === k ? 'bg-surface shadow-sm' : soon ? 'text-slate/70' : 'text-slate hover:text-ink')}
            >
              {l}
              {soon && <ComingSoonTag />}
            </button>
          )
        })}
      </div>

      {currency === 'NGN' || !usdc ? (
        <div className="mt-5 space-y-4">
          <label className="block">
            <span className="text-sm font-semibold">Bank</span>
            <div className="mt-2">
              {banks.data ? <Select value={bankCode} onChange={setBankCode} options={banks.data.map((b) => ({ value: b.code, label: b.name }))} label="Bank" placeholder="Choose your bank" /> : <Bone className="h-12 w-full" />}
            </div>
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Account number</span>
            <input inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))} className={cx(inputClass, 'mt-2 tabular')} autoComplete="off" />
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Name on the account</span>
            <span className="mt-0.5 block text-sm text-slate">Withdrawals go only to accounts in your own name.</span>
            <input value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={120} className={cx(inputClass, 'mt-2')} autoComplete="name" />
          </label>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm font-semibold">USDC address on Stellar</span>
            <span className="mt-0.5 block text-sm text-slate">From your exchange (choose USDC, Stellar network) or a wallet like LOBSTR, starting with G. Or your Veil wallet, starting with C.</span>
            <input value={address} onChange={(e) => setAddress(e.target.value.trim().toUpperCase())} maxLength={56} className={cx(inputClass, 'mt-2 font-mono')} autoComplete="off" spellCheck={false} />
            {address.trim().startsWith('C') && (
              <span className="mt-2 block text-sm text-slate">Sending to a Veil wallet. Keep a backup of your passkey in Veil: if you lose it without one, Veil can’t move this money.</span>
            )}
          </label>
          <label className="block">
            <span className="text-sm font-semibold">Memo (if your exchange shows one)</span>
            <span className="mt-0.5 block text-sm text-slate">Exchanges may call it Memo or Tag. Without it, an exchange can’t tell the money is yours.</span>
            <input value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={28} className={cx(inputClass, 'mt-2 font-mono')} autoComplete="off" spellCheck={false} />
          </label>
          <p className="text-sm text-slate">Only Stellar USDC addresses work, and your wallet needs USDC added (a trustline). Sending to another network loses the money.</p>
        </div>
      )}
      <p className="mt-5 text-sm text-slate">New details wait {plural(cooldownHours, 'hour')} before money can go to them, and we’ll let you know they were added. Withdrawals are requests: the team checks and sends each one within 2–3 working days.</p>
    </Sheet>
  )
}
