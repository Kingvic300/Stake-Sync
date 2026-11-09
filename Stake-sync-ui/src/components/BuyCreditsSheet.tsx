import { Check, Coins, Copy, CreditCard, Landmark } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { ComingSoonTag } from './ComingSoonTag'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'

interface DepositInfo {
  bank: { enabled: boolean; pricePerCredit: number | null; account: { accountNumber: string; bankName: string | null; accountName: string | null } | null }
  usdc: { enabled: boolean; address: string | null }
  /** USDC on Stellar: everyone sends to one account, each with their own memo. */
  stellar?: { enabled: boolean; address: string | null; memo: string | null }
  /** Naira by bank transfer, turned into USDC by Linq. Registered = phone given; verified = NIN checked. */
  naira?: { enabled: boolean; registered: boolean; verified: boolean; min: number; max: number }
}
interface CardInfo {
  card: boolean
  currency?: string
  pricePerCredit?: number
  min?: number
  max?: number
}

type Way = 'bank' | 'naira' | 'usdc' | 'stellar' | 'card'

const naira = (n: number) => `₦${n.toLocaleString('en', { maximumFractionDigits: 2 })}`

/**
 * Buy credits by bank transfer (your own account number), USDC (your own deposit address) or card.
 * Bought credits can be withdrawn, along with anything you win with them.
 */
export function BuyCreditsSheet({ onClose }: { onClose: () => void }) {
  const deposit = useApiData<DepositInfo>('/credits/deposit')
  const card = useApiData<CardInfo>('/credits/purchase')
  const ways: [Way, string][] = [
    ...(deposit.data?.bank.enabled ? ([['bank', 'Bank transfer']] as [Way, string][]) : []),
    ...(deposit.data?.naira?.enabled ? ([['naira', 'Naira']] as [Way, string][]) : []),
    ...(deposit.data?.usdc.enabled ? ([['usdc', deposit.data.stellar?.enabled ? 'Solana' : 'USDC']] as [Way, string][]) : []),
    ...(deposit.data?.stellar?.enabled ? ([['stellar', 'Stellar']] as [Way, string][]) : []),
    ...(card.data?.card ? ([['card', 'Card']] as [Way, string][]) : []),
  ]
  const [picked, setPicked] = useState<Way | null>(null)
  const way = picked && ways.some(([k]) => k === picked) ? picked : (ways[0]?.[0] ?? null)
  // USDC shows as coming soon until either network takes it.
  const anyUsdc = Boolean(deposit.data?.usdc.enabled || deposit.data?.stellar?.enabled)
  const tabs: [Way, string, boolean][] = [...ways.map(([k, l]) => [k, l, false] as [Way, string, boolean]), ...(anyUsdc ? [] : ([['usdc', 'USDC', true]] as [Way, string, boolean][]))]
  // Wait for both, so a slow card answer doesn't add a tab after the sheet is drawn.
  const loading = (!deposit.data && !deposit.error) || (!card.data && !card.error)
  // Couldn't load (the toast says so): offer a retry, never "Coming soon" for what may be live.
  const failed = !way && Boolean(deposit.error || card.error)
  const retry = () => {
    if (deposit.error) deposit.refresh()
    if (card.error) card.refresh()
  }

  return (
    <Sheet title="Buy credits" onClose={onClose}>
      {loading ? (
        <div className="space-y-3">
          <Bone className="h-10 w-full" />
          <Bone className="h-28 w-full" />
        </div>
      ) : failed ? (
        <div>
          <p className="text-[15px]">We couldn’t load the ways to buy credits. Check your connection and try again.</p>
          <Button variant="secondary" className="mt-5 w-full" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : !way ? (
        <Soon />
      ) : (
        <>
          {tabs.length > 1 && (
            <div className={cx('grid gap-1 rounded-xl bg-ground p-1', tabs.length >= 5 ? 'grid-cols-5' : tabs.length === 4 ? 'grid-cols-4' : tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2')} role="tablist" aria-label="How to pay">
              {tabs.map(([k, l, soon]) => (
                <button
                  key={k}
                  role="tab"
                  type="button"
                  aria-selected={way === k}
                  aria-disabled={soon}
                  disabled={soon}
                  onClick={() => setPicked(k)}
                  className={cx('inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors', way === k ? 'bg-surface shadow-sm' : soon ? 'text-slate/70' : 'text-slate hover:text-ink')}
                >
                  {l}
                  {soon && <ComingSoonTag />}
                </button>
              ))}
            </div>
          )}
          <div className="mt-5">
            {way === 'bank' && deposit.data && <Bank info={deposit.data.bank} onChange={deposit.refresh} />}
            {way === 'naira' && deposit.data?.naira && <Naira info={deposit.data.naira} onChange={deposit.refresh} />}
            {way === 'usdc' && deposit.data && <Usdc address={deposit.data.usdc.address} onChange={deposit.refresh} />}
            {way === 'stellar' && deposit.data?.stellar && <Stellar info={deposit.data.stellar} onChange={deposit.refresh} />}
            {way === 'card' && card.data && <Card info={card.data} />}
          </div>
          <p className="mt-6 text-sm text-slate">Bought credits work in bought-credit challenges. You can withdraw them, and what you win with them, to your bank account.{anyUsdc ? '' : ' USDC is coming soon.'}</p>
        </>
      )}
    </Sheet>
  )
}

function Soon() {
  return (
    <>
      <span className="inline-flex text-sm font-semibold text-gold-ink">Coming soon</span>
      <p className="mt-4 text-[15px]">Soon you’ll be able to buy credits by bank transfer or by card, and later with USDC.</p>
      <ul className="mt-5 space-y-3 text-[15px]">
        <li className="flex items-center gap-3">
          <Landmark size={18} className="shrink-0 text-slate" /> Bank transfer in naira
        </li>
        <li className="flex items-center gap-3">
          <CreditCard size={18} className="shrink-0 text-slate" /> Card
        </li>
        <li className="flex items-center gap-3">
          <Coins size={18} className="shrink-0 text-slate" /> Until then, stake your free welcome credits
        </li>
      </ul>
    </>
  )
}

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="text-xs text-slate">{label}</div>
        <div className={cx('font-semibold break-all', mono ? 'font-mono text-[15px]' : 'text-lg tabular')}>{value}</div>
      </div>
      <button
        type="button"
        aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
        onClick={() => {
          void navigator.clipboard?.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        }}
        className="grid size-10 shrink-0 place-items-center rounded-xl text-slate ring-1 ring-line ring-inset hover:text-ink"
      >
        {copied ? <Check size={16} className="text-calm" strokeWidth={3} /> : <Copy size={16} />}
      </button>
    </div>
  )
}

function useCreate(path: string, onDone: () => void, what: string) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await api(path, { method: 'POST' })
      onDone()
    } catch (e) {
      toast({ tone: 'error', title: `Couldn’t get your ${what}`, body: e instanceof ApiError ? e.message : 'Please try again.' })
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

function Bank({ info, onChange }: { info: DepositInfo['bank']; onChange: () => void }) {
  const create = useCreate('/credits/deposit/bank', onChange, 'account number')
  const price = info.pricePerCredit ?? 0
  if (!info.account) {
    return (
      <div>
        <p className="text-[15px]">Get your own account number, then pay into it by bank transfer from any Nigerian bank. Credits are added when the money lands, usually within minutes.</p>
        <p className="mt-3 text-sm text-slate">{naira(price)} buys 1 credit ($1).</p>
        <Button className="mt-5 w-full" busy={create.busy} onClick={() => void create.run()}>
          Get my account number
        </Button>
      </div>
    )
  }
  return (
    <div>
      <p className="text-[15px]">Transfer any amount to this account. It’s yours only, so we know it’s you.</p>
      <div className="mt-3 divide-y divide-line rounded-2xl px-4 ring-1 ring-line ring-inset">
        <CopyRow label="Account number" value={info.account.accountNumber} />
        <div className="py-3">
          <div className="text-xs text-slate">Bank</div>
          <div className="font-semibold">{info.account.bankName ?? 'Rubies MFB'}</div>
        </div>
        {info.account.accountName && (
          <div className="py-3">
            <div className="text-xs text-slate">Account name</div>
            <div className="font-semibold">{info.account.accountName}</div>
          </div>
        )}
      </div>
      <p className="mt-3 text-sm text-slate">
        {naira(price)} = 1 credit. For example, {naira(price * 10)} adds 10 credits. You’ll get a notification when they’re in.
      </p>
    </div>
  )
}

function Usdc({ address, onChange }: { address: string | null; onChange: () => void }) {
  const create = useCreate('/credits/deposit/usdc', onChange, 'deposit address')
  const ledger = useLedger()
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  async function check() {
    setChecking(true)
    try {
      const r = await api<{ credited: number }>('/credits/deposit/usdc/check', { method: 'POST' })
      ledger.refresh()
      toast(r.credited > 0 ? { title: `$${r.credited.toFixed(2)} in credits added` } : { title: 'Nothing new yet', body: 'Transfers usually land within a minute. Check again shortly.' })
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t check', body: e instanceof ApiError ? e.message : 'Please try again.' })
    } finally {
      setChecking(false)
    }
  }
  if (!address) {
    return (
      <div>
        <p className="text-[15px]">Get your own deposit address, then send USDC to it from an exchange or wallet. 1 USDC buys 1 credit.</p>
        <Button className="mt-5 w-full" busy={create.busy} onClick={() => void create.run()}>
          Get my deposit address
        </Button>
      </div>
    )
  }
  return (
    <div>
      <div className="rounded-2xl px-4 ring-1 ring-line ring-inset">
        <CopyRow label="Your USDC deposit address" value={address} mono />
      </div>
      <ul className="mt-4 space-y-2 text-[15px]">
        <li>
          Send <strong>USDC</strong> on the <strong>Solana</strong> network only. Other coins or networks can’t be recovered.
        </li>
        <li>Check the first and last four characters after pasting. First time, send a small amount.</li>
        <li>1 USDC = 1 credit, added within a minute of arriving.</li>
      </ul>
      <Button variant="secondary" className="mt-5 w-full" busy={checking} onClick={() => void check()}>
        I’ve sent it
      </Button>
    </div>
  )
}

/**
 * USDC on Stellar. One address for everyone; the memo is what tells us the money is yours, so it
 * gets the same weight as the address.
 */
function Stellar({ info, onChange }: { info: NonNullable<DepositInfo['stellar']>; onChange: () => void }) {
  const create = useCreate('/credits/deposit/stellar', onChange, 'memo')
  const ledger = useLedger()
  const toast = useToast()
  const [checking, setChecking] = useState(false)
  async function check() {
    setChecking(true)
    try {
      const r = await api<{ credited: number }>('/credits/deposit/stellar/check', { method: 'POST' })
      ledger.refresh()
      toast(r.credited > 0 ? { title: `$${r.credited.toFixed(2)} in credits added` } : { title: 'Nothing new yet', body: 'Stellar transfers land in seconds. If you sent it with the memo, check again in a minute.' })
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t check', body: e instanceof ApiError ? e.message : 'Please try again.' })
    } finally {
      setChecking(false)
    }
  }
  if (!info.memo || !info.address) {
    return (
      <div>
        <p className="text-[15px]">Send USDC on the Stellar network from an exchange or a wallet like LOBSTR or Freighter. You’ll get your own memo number so we know it’s yours. 1 USDC buys 1 credit.</p>
        <Button className="mt-5 w-full" busy={create.busy} onClick={() => void create.run()}>
          Get my memo
        </Button>
      </div>
    )
  }
  return (
    <div>
      <div className="divide-y divide-line rounded-2xl px-4 ring-1 ring-line ring-inset">
        <CopyRow label="Stellar address" value={info.address} mono />
        <CopyRow label="Memo (required)" value={info.memo} mono />
      </div>
      <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
        <strong>Always include the memo {info.memo}.</strong> Exchanges may call it Memo, Memo ID or Tag. Without it we can’t tell the money is yours, and getting it back takes a manual refund.
      </p>
      <ul className="mt-4 space-y-2 text-[15px]">
        <li>
          Send <strong>USDC</strong> on the <strong>Stellar</strong> network only. XLM, other coins or other networks aren’t credited.
        </li>
        <li>First time, send a small amount.</li>
        <li>1 USDC = 1 credit, added within a minute of arriving.</li>
      </ul>
      <Button variant="secondary" className="mt-5 w-full" busy={checking} onClick={() => void check()}>
        I’ve sent it
      </Button>
    </div>
  )
}

interface NairaOrder {
  id: string
  accountNumber: string
  bankName: string
  accountName: string
  amountNgn: number
  fee: number
  credits: number
  rate: number
  expiresAt: string
  state: 'open' | 'paid' | 'failed' | 'credited' | 'abandoned'
}

/**
 * Naira by bank transfer, converted to USDC by Linq and credited 1:1. Three steps, each once:
 * phone, NIN (verified by the provider, never stored by us), then an order with its own account
 * number and a deadline. The order survives a refresh, since people leave for their bank app.
 */
function Naira({ info, onChange }: { info: NonNullable<DepositInfo['naira']>; onChange: () => void }) {
  if (!info.registered) return <NairaPhone onDone={onChange} />
  if (!info.verified) return <NairaNin onDone={onChange} />
  return <NairaBuy info={info} />
}

function useSubmit() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<void>, what: string) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast({ tone: 'error', title: what, body: e instanceof ApiError ? e.message : 'Please try again.' })
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

function NairaPhone({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState('')
  const submit = useSubmit()
  const ok = /^(\+?234|0)[789][01]\d{8}$/.test(phone.replace(/[\s-]/g, ''))
  return (
    <div>
      <p className="text-[15px]">Pay in naira from any Nigerian bank. Our payment partner turns it into USDC and you get 1 credit per dollar.</p>
      <p className="mt-3 text-sm text-slate">First, a one-time setup: your phone number, then your NIN.</p>
      <label className="mt-5 block">
        <span className="text-sm font-semibold">Phone number</span>
        <input inputMode="tel" autoComplete="tel" placeholder="08031234567" value={phone} onChange={(e) => setPhone(e.target.value)} className={cx(inputClass, 'mt-2 tabular')} />
      </label>
      <Button
        className="mt-5 w-full"
        busy={submit.busy}
        disabled={!ok}
        onClick={() =>
          void submit.run(async () => {
            await api('/credits/deposit/naira/customer', { method: 'POST', body: { phone } })
            onDone()
          }, 'Couldn’t save your number')
        }
      >
        Continue
      </Button>
    </div>
  )
}

function NairaNin({ onDone }: { onDone: () => void }) {
  const toast = useToast()
  const [nin, setNin] = useState('')
  const submit = useSubmit()
  return (
    <div>
      <p className="text-[15px]">Verify your identity with your NIN. You only do this once.</p>
      <p className="mt-3 text-sm text-slate">Your NIN goes straight to our licensed payment partner for the check. Stake Sync never stores it.</p>
      <label className="mt-5 block">
        <span className="text-sm font-semibold">NIN</span>
        <input inputMode="numeric" autoComplete="off" maxLength={11} placeholder="11 digits" value={nin} onChange={(e) => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))} className={cx(inputClass, 'mt-2 font-mono tabular')} />
      </label>
      <p className="mt-2 text-sm text-slate">Use your own NIN. Each NIN can only be verified for one account, ever.</p>
      <Button
        className="mt-5 w-full"
        busy={submit.busy}
        disabled={nin.length !== 11}
        onClick={() =>
          void submit.run(async () => {
            const r = await api<{ verified: boolean }>('/credits/deposit/naira/kyc', { method: 'POST', body: { nin } })
            if (r.verified) {
              toast({ title: 'You’re verified' })
              onDone()
            } else toast({ tone: 'error', title: 'Not verified yet', body: 'Check the number and try again.' })
          }, 'Couldn’t verify your NIN')
        }
      >
        Verify NIN
      </Button>
    </div>
  )
}

function NairaBuy({ info }: { info: NonNullable<DepositInfo['naira']> }) {
  const active = useApiData<{ order: NairaOrder | null }>('/credits/deposit/naira/orders/active')
  const [order, setOrder] = useState<NairaOrder | null>(null)
  const current = order ?? active.data?.order ?? null
  if (!active.data && !active.error) return <Bone className="h-40 w-full" />
  if (current) return <NairaPay order={current} onUpdate={setOrder} onReset={() => { setOrder(null); active.setData(() => ({ order: null })) }} />
  return <NairaAmount info={info} onOrder={setOrder} />
}

function NairaAmount({ info, onOrder }: { info: NonNullable<DepositInfo['naira']>; onOrder: (o: NairaOrder) => void }) {
  const quote = useApiData<{ ngnPerCredit: number }>('/credits/deposit/naira/quote')
  const [credits, setCredits] = useState(10)
  const submit = useSubmit()
  const ok = Number.isInteger(credits) && credits >= info.min && credits <= info.max
  const rate = quote.data?.ngnPerCredit ?? 0
  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold">Credits to buy</span>
        <span className="mt-0.5 block text-sm text-slate">
          Between {info.min} and {info.max}. 1 credit = $1.
        </span>
        <input inputMode="numeric" value={credits || ''} onChange={(e) => setCredits(Number(e.target.value.replace(/\D/g, '')) || 0)} className={cx(inputClass, 'mt-2 font-display text-lg font-semibold tabular')} />
      </label>
      <p className="mt-3 text-sm text-slate">{rate ? <>About {naira(credits * rate)} at {naira(rate)} per credit. The exact amount is fixed when you continue.</> : quote.error ? 'Couldn’t load today’s rate.' : 'Loading today’s rate…'}</p>
      <Button
        className="mt-5 w-full"
        busy={submit.busy}
        disabled={!ok}
        onClick={() =>
          void submit.run(async () => {
            onOrder(await api<NairaOrder>('/credits/deposit/naira/orders', { method: 'POST', body: { credits } }))
          }, 'Couldn’t start the payment')
        }
      >
        Get account to pay
      </Button>
    </div>
  )
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(t)
  }, [ms])
  return now
}

function NairaPay({ order, onUpdate, onReset }: { order: NairaOrder; onUpdate: (o: NairaOrder) => void; onReset: () => void }) {
  const ledger = useLedger()
  // A ref, so the poll below isn't restarted by every render (the countdown renders each second).
  const refreshLedger = useRef(ledger.refresh)
  useEffect(() => {
    refreshLedger.current = ledger.refresh
  }, [ledger.refresh])
  const submit = useSubmit()
  const now = useNow(1000)
  const left = Math.max(0, Math.floor((new Date(order.expiresAt).getTime() - now) / 1000))
  const expired = order.state === 'open' && left === 0
  const finished = order.state === 'credited' || order.state === 'failed' || order.state === 'abandoned'

  // Poll while it's in flight: every 15s, so credits show up without reopening the sheet.
  useEffect(() => {
    if (finished) return
    let stop = false
    const tick = async () => {
      try {
        const o = await api<NairaOrder>(`/credits/deposit/naira/orders/${encodeURIComponent(order.id)}`)
        if (stop) return
        if (o.state === 'credited') refreshLedger.current()
        onUpdate(o)
      } catch {
        // Next tick tries again.
      }
    }
    const t = window.setInterval(() => void tick(), 15_000)
    return () => {
      stop = true
      window.clearInterval(t)
    }
  }, [order.id, finished, onUpdate])

  const startOver = () =>
    void submit.run(async () => {
      if (order.state === 'open') await api(`/credits/deposit/naira/orders/${encodeURIComponent(order.id)}`, { method: 'DELETE' })
      onReset()
    }, 'Couldn’t start over')

  if (order.state === 'credited') {
    return (
      <div>
        <p className="text-lg font-semibold">${order.credits.toFixed(2)} in credits added</p>
        <p className="mt-2 text-[15px] text-slate">Your naira arrived and your credits are ready.</p>
        <Button className="mt-5 w-full" onClick={onReset}>
          Buy more
        </Button>
      </div>
    )
  }
  if (order.state === 'paid') {
    return (
      <div>
        <p className="text-lg font-semibold">Payment received</p>
        <p className="mt-2 text-[15px] text-slate">We’re adding your {order.credits} credits now. This usually takes a minute or two, and you’ll get a notification.</p>
      </div>
    )
  }
  if (order.state === 'failed' || order.state === 'abandoned' || expired) {
    return (
      <div>
        <p className="text-lg font-semibold">This payment window has closed</p>
        <p className="mt-2 text-[15px] text-slate">
          <strong>Don’t send money to that account any more.</strong> If you already paid, it’s refunded to you by our payment partner, or email stakesync2@gmail.com with the time and amount.
        </p>
        <Button className="mt-5 w-full" busy={submit.busy} onClick={startOver}>
          Start again
        </Button>
      </div>
    )
  }
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div>
      <p className="text-[15px]">
        Send <strong>exactly {naira(order.amountNgn)}</strong> in one transfer to this account before the timer runs out.
      </p>
      <div className="mt-3 divide-y divide-line rounded-2xl px-4 ring-1 ring-line ring-inset">
        <CopyRow label="Amount" value={String(order.amountNgn)} />
        <CopyRow label="Account number" value={order.accountNumber} />
        <div className="py-3">
          <div className="text-xs text-slate">Bank</div>
          <div className="font-semibold">{order.bankName}</div>
        </div>
        {order.accountName && (
          <div className="py-3">
            <div className="text-xs text-slate">Account name</div>
            <div className="font-semibold">{order.accountName}</div>
          </div>
        )}
      </div>
      <p className={cx('mt-4 rounded-2xl p-4 text-[15px]', left < 300 ? 'bg-gold-soft text-gold-ink' : 'bg-ground')}>
        Time left: <strong className="tabular">{mm}:{ss}</strong>. After that this account stops accepting payment.
      </p>
      <ul className="mt-4 space-y-2 text-[15px]">
        <li>You’ll get {order.credits} credits. Send less and you get fewer.</li>
        <li>This page updates on its own. You can close it and come back.</li>
      </ul>
      <Button variant="secondary" className="mt-5 w-full" busy={submit.busy} onClick={startOver}>
        Cancel and start over
      </Button>
    </div>
  )
}

function Card({ info }: { info: CardInfo }) {
  const toast = useToast()
  const [credits, setCredits] = useState(10)
  const [busy, setBusy] = useState(false)
  const min = info.min ?? 1
  const max = info.max ?? 500
  const ok = Number.isInteger(credits) && credits >= min && credits <= max
  const total = credits * (info.pricePerCredit ?? 0)
  async function pay() {
    if (!ok) return
    setBusy(true)
    try {
      const r = await api<{ authorizationUrl: string }>('/credits/purchase', { method: 'POST', body: { credits } })
      window.location.assign(r.authorizationUrl)
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t open the payment page', body: e instanceof ApiError ? e.message : 'Please try again.' })
      setBusy(false)
    }
  }
  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold">Credits to buy</span>
        <span className="mt-0.5 block text-sm text-slate">
          Between {min} and {max}. 1 credit = $1.
        </span>
        <input inputMode="numeric" value={credits || ''} onChange={(e) => setCredits(Number(e.target.value.replace(/\D/g, '')) || 0)} className={cx(inputClass, 'mt-2 font-display text-lg font-semibold tabular')} />
      </label>
      <Button className="mt-5 w-full" busy={busy} disabled={!ok} onClick={() => void pay()}>
        Pay {info.currency === 'USD' ? `$${total.toFixed(2)}` : naira(total)}
      </Button>
      <p className="mt-3 text-sm text-slate">You’ll pay on Paystack’s secure page, then come straight back here.</p>
    </div>
  )
}
