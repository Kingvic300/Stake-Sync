import { Check, Coins, Copy, CreditCard, Landmark } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cr, cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import type { TopupChain } from '../wallet/topup/chains'
import { VeilPay, type VeilInfo } from '../wallet/veil/VeilPay'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { ComingSoonTag } from './ComingSoonTag'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'
import { keepWaiting } from '../lib/lazyPage'

interface DepositInfo {
  bank: { enabled: boolean; pricePerCredit: number | null; account: { accountNumber: string; bankName: string | null; accountName: string | null } | null }
  usdc: { enabled: boolean; address: string | null }
  /** USDC on Stellar: everyone sends to one account, each with their own memo. */
  stellar?: { enabled: boolean; address: string | null; memo: string | null }
  /** Other chains: the person's wallet swaps to USDC and sends it to the company wallet there, tagged. */
  wallets?: { chains: TopupChain[]; tag: string | null }
}
interface CardInfo {
  card: boolean
  currency?: string
  pricePerCredit?: number
  min?: number
  max?: number
}

type Way = 'bank' | 'usdc' | 'stellar' | 'xlm' | 'chains' | 'card' | 'veil'

// Loads the Stellar SDK and wallet kit only when someone picks XLM.
const PayWithXlm = lazy(() => keepWaiting(import('../wallet/stellar/PayWithXlm')))
const PayFromEvm = lazy(() => keepWaiting(import('../wallet/topup/PayFromEvm')))
const PayFromSolana = lazy(() => keepWaiting(import('../wallet/topup/PayFromSolana')))

const naira = (n: number) => `₦${n.toLocaleString('en', { maximumFractionDigits: 2 })}`

/**
 * Buy credits by bank transfer (your own account number), USDC (your own deposit address) or card.
 * Bought credits can be withdrawn, along with anything you win with them.
 */
export function BuyCreditsSheet({ onClose, start }: { onClose: () => void; start?: 'naira' | 'usdc' }) {
  const deposit = useApiData<DepositInfo>('/credits/deposit')
  const card = useApiData<CardInfo>('/credits/purchase')
  const veil = useApiData<VeilInfo>('/credits/deposit/veil')
  const ways: [Way, string][] = [
    ...(deposit.data?.bank.enabled ? ([['bank', 'Bank transfer']] as [Way, string][]) : []),
    ...(deposit.data?.usdc.enabled ? ([['usdc', deposit.data.stellar?.enabled ? 'Solana' : 'USDC']] as [Way, string][]) : []),
    ...(deposit.data?.stellar?.enabled ? ([['stellar', 'Stellar'], ['xlm', 'XLM']] as [Way, string][]) : []),
    ...(deposit.data?.wallets?.chains.length ? ([['chains', 'Other chains']] as [Way, string][]) : []),
    ...(veil.data?.enabled ? ([['veil', 'Veil']] as [Way, string][]) : []),
    ...(card.data?.card ? ([['card', 'Card']] as [Way, string][]) : []),
  ]
  const [picked, setPicked] = useState<Way | null>(null)
  // Opened from "Pay in naira" or "Send USDC": the first matching way, until the person picks a tab.
  const preferred = start === 'naira' ? (['card', 'bank'] as Way[]) : start === 'usdc' ? (['stellar', 'usdc', 'chains'] as Way[]) : []
  const startWay = preferred.find((k) => ways.some(([w]) => w === k)) ?? null
  const way = picked && ways.some(([k]) => k === picked) ? picked : (startWay ?? ways[0]?.[0] ?? null)
  // USDC shows as coming soon until either network takes it.
  const anyUsdc = Boolean(deposit.data?.usdc.enabled || deposit.data?.stellar?.enabled)
  const tabs: [Way, string, boolean][] = [...ways.map(([k, l]) => [k, l, false] as [Way, string, boolean]), ...(anyUsdc ? [] : ([['usdc', 'USDC', true]] as [Way, string, boolean][]))]
  // Wait for both, so a slow card answer doesn't add a tab after the sheet is drawn.
  const loading = (!deposit.data && !deposit.error) || (!card.data && !card.error) || (!veil.data && !veil.error)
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
            <div className={cx('grid gap-1 rounded-xl bg-ground p-1', tabs.length >= 4 ? 'grid-cols-4' : tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2')} role="tablist" aria-label="How to pay">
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
            {way === 'usdc' && deposit.data && <Usdc address={deposit.data.usdc.address} onChange={deposit.refresh} />}
            {way === 'stellar' && deposit.data?.stellar && <Stellar info={deposit.data.stellar} onChange={deposit.refresh} />}
            {way === 'xlm' && deposit.data?.stellar && <Xlm info={deposit.data.stellar} onChange={deposit.refresh} />}
            {way === 'chains' && deposit.data?.wallets && <OtherChains info={deposit.data.wallets} onChange={deposit.refresh} />}
            {way === 'card' && card.data && <Card info={card.data} />}
            {way === 'veil' && veil.data?.enabled && veil.data.address && veil.data.minUsdc && veil.data.maxUsdc && <VeilPay info={{ address: veil.data.address, minUsdc: veil.data.minUsdc, maxUsdc: veil.data.maxUsdc }} />}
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
        <p className="mt-3 text-sm text-slate">{naira(price)} buys 1 credit ($1). Credits bought by bank transfer can be staked at once and withdrawn after 7 days.</p>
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
        {naira(price)} = 1 credit. For example, {naira(price * 10)} adds 10 credits. You’ll get a notification when they’re in. You can stake them at once; withdrawing them opens after 7 days.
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
      toast(r.credited > 0 ? { title: `${cr(r.credited)} added` } : { title: 'Nothing new yet', body: 'Transfers usually land within a minute. Check again shortly.' })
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
      toast(r.credited > 0 ? { title: `${cr(r.credited)} added` } : { title: 'Nothing new yet', body: 'Stellar transfers land in seconds. If you sent it with the memo, check again in a minute.' })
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
          Send <strong>USDC</strong> on the <strong>Stellar</strong> network only. Other coins or networks aren’t credited. Have XLM? Use the XLM tab instead.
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

/**
 * XLM from the person's own Stellar wallet. It's converted to USDC on the way in, so the treasury
 * only ever holds USDC. Needs their memo, like any Stellar deposit.
 */
function Xlm({ info, onChange }: { info: NonNullable<DepositInfo['stellar']>; onChange: () => void }) {
  const create = useCreate('/credits/deposit/stellar', onChange, 'memo')
  if (!info.memo || !info.address) {
    return (
      <div>
        <p className="text-[15px]">Pay with XLM from a Stellar wallet like LOBSTR, Freighter or xBull. It’s converted to USDC as it’s sent, so 1 credit costs 1 USDC worth of XLM. First we set up your memo, so we know the payment is yours.</p>
        <Button className="mt-5 w-full" busy={create.busy} onClick={() => void create.run()}>
          Set up XLM payments
        </Button>
      </div>
    )
  }
  return (
    <Suspense fallback={<Bone className="h-56 w-full" />}>
      <PayWithXlm address={info.address} memo={info.memo} />
    </Suspense>
  )
}

/**
 * USDC from a wallet on Solana, Base, BNB Chain, Ethereum, Arbitrum or Polygon. Other coins there
 * are swapped to USDC in the person's wallet first, so Stake-Sync only ever receives USDC.
 */
function OtherChains({ info, onChange }: { info: NonNullable<DepositInfo['wallets']>; onChange: () => void }) {
  const create = useCreate('/credits/deposit/wallet', onChange, 'tag')
  const [picked, setPicked] = useState(info.chains[0]?.id)
  const chain = info.chains.find((c) => c.id === picked) ?? info.chains[0]
  if (!info.tag) {
    return (
      <div>
        <p className="text-[15px]">
          Pay from your own wallet on {info.chains.map((c) => c.name).join(', ')}. Pay in USDC, or in that network’s coin and it’s swapped to USDC on the way. 1 USDC = 1 credit.
        </p>
        <Button className="mt-5 w-full" busy={create.busy} onClick={() => void create.run()}>
          Set up wallet payments
        </Button>
      </div>
    )
  }
  return (
    <div>
      <fieldset>
        <legend className="text-sm font-semibold">Network</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {info.chains.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === chain.id}
              onClick={() => setPicked(c.id)}
              className={cx('h-10 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', c.id === chain.id ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-slate')}
            >
              {c.name}
            </button>
          ))}
        </div>
      </fieldset>
      {chain.kind === 'evm' && (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          Use a regular wallet such as MetaMask, Trust or Rabby. Payments from smart wallets (Coinbase Smart Wallet, Safe) can’t be matched to your account and need a manual refund.
        </p>
      )}
      <div className="mt-5">
        <Suspense fallback={<Bone className="h-64 w-full" />}>
          {chain.kind === 'solana' ? <PayFromSolana key={chain.id} chain={chain} tag={info.tag} /> : <PayFromEvm key={chain.id} chain={chain} tag={info.tag} />}
        </Suspense>
      </div>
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
      <p className="mt-3 text-sm text-slate">You’ll pay on Paystack’s secure page, then come straight back here. Credits bought by card can be staked at once and withdrawn after 14 days.</p>
    </div>
  )
}
