import { Asset, Memo, Operation, TransactionBuilder, Account } from '@stellar/stellar-sdk'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { CREDITS_PER_USD, cr, crNum, creditsToUsd, cx, usdToCredits } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useLedger } from '../../state/ledger-context'
import { useToast } from '../../toast/context'
import { PASSPHRASE } from './kit'
import { useStellar } from './StellarWallet'
import { StellarPickerHost } from './WalletPicker'

/**
 * Buy credits with XLM. The person's wallet sends a path payment: XLM goes in, the Stellar DEX
 * converts it, and USDC lands in the treasury with their memo. So the treasury only ever receives
 * USDC (no price risk), and the usual Stellar deposit scan credits it, 1 USDC = 10 credits.
 */

const HORIZON = 'https://horizon.stellar.org'
const USDC_ISSUER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'
const USDC = new Asset('USDC', USDC_ISSUER)
/** Room for the price to move between the quote and the wallet approving it. Unused XLM stays in the wallet. */
const SLIPPAGE = 1.02
/** Limits in USDC (dollars). The box takes credits: 10 credits = 1 USDC. */
const MIN = 1
const MAX = 5000
const MIN_CREDITS = usdToCredits(MIN)
const MAX_CREDITS = usdToCredits(MAX)

interface Quote {
  /** USDC bought, in dollars */
  usd: number
  /** XLM the conversion costs right now */
  xlm: number
  path: Asset[]
}

interface HorizonAsset {
  asset_type: string
  asset_code?: string
  asset_issuer?: string
}

const toAsset = (a: HorizonAsset) => (a.asset_type === 'native' ? Asset.native() : new Asset(a.asset_code!, a.asset_issuer!))

/** The cheapest XLM → USDC route on the DEX for exactly `usd` USDC. */
async function quote(usd: number): Promise<Quote | null> {
  const q = new URLSearchParams({
    source_assets: 'native',
    destination_asset_type: 'credit_alphanum4',
    destination_asset_code: 'USDC',
    destination_asset_issuer: USDC_ISSUER,
    destination_amount: String(usd),
  })
  const r = await fetch(`${HORIZON}/paths/strict-receive?${q}`)
  if (!r.ok) throw new Error(String(r.status))
  const j = (await r.json()) as { _embedded: { records: { source_amount: string; path: HorizonAsset[] }[] } }
  const best = j._embedded.records.sort((a, b) => Number(a.source_amount) - Number(b.source_amount))[0]
  return best ? { usd, xlm: Number(best.source_amount), path: best.path.map(toAsset) } : null
}

/** XLM the account can spend: balance less its locked minimum and a little for the network fee. */
async function spendableXlm(address: string) {
  const r = await fetch(`${HORIZON}/accounts/${address}`)
  if (r.status === 404) return { sequence: null, spendable: 0 }
  if (!r.ok) throw new Error(String(r.status))
  const a = (await r.json()) as { sequence: string; subentry_count: number; num_sponsoring?: number; num_sponsored?: number; balances: { asset_type: string; balance: string; selling_liabilities?: string }[] }
  const native = a.balances.find((b) => b.asset_type === 'native')
  const reserve = (2 + a.subentry_count + (a.num_sponsoring ?? 0) - (a.num_sponsored ?? 0)) * 0.5
  const spendable = Number(native?.balance ?? 0) - Number(native?.selling_liabilities ?? 0) - reserve - 0.01
  return { sequence: a.sequence, spendable: Math.max(0, spendable) }
}

const toB64 = (b: Uint8Array) => btoa(Array.from(b, (c) => String.fromCharCode(c)).join(''))
const xlmText = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })

/** Horizon's result codes in plain words. */
function describeFailure(codes: { transaction?: string; operations?: string[] } | undefined) {
  const op = codes?.operations?.[0]
  if (op === 'op_over_source_max' || op === 'op_too_few_offers') return 'The XLM price moved before it went through. Nothing was sent. Get a new quote and try again.'
  if (op === 'op_underfunded') return 'Your wallet doesn’t have enough XLM for this. Nothing was sent.'
  if (codes?.transaction === 'tx_bad_seq') return 'That payment is out of date. Please try again.'
  if (codes?.transaction === 'tx_too_late') return 'That took too long to approve. Nothing was sent. Please try again.'
  return 'The Stellar network didn’t accept the payment. Nothing was sent. Please try again.'
}

function PayWithXlmInner({ address: treasury, memo }: { address: string; memo: string }) {
  const stellar = useStellar()
  const ledger = useLedger()
  const toast = useToast()
  const [credits, setCredits] = useState(10)
  const [q, setQ] = useState<Quote | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [wallet, setWallet] = useState<{ for: string; spendable: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const usd = creditsToUsd(credits)
  const ok = Number.isInteger(credits) && credits >= MIN_CREDITS && credits <= MAX_CREDITS

  // A fresh quote whenever the amount settles, and every 20 seconds while the sheet is open.
  useEffect(() => {
    if (!ok) return
    let alive = true
    const load = () =>
      quote(usd)
        .then((v) => alive && (setQ(v), setQuoteError(v ? null : 'There’s no XLM to USDC route for that amount right now. Try a smaller amount.')))
        .catch(() => alive && setQuoteError('Couldn’t get the XLM price. Check your connection.'))
    const t = setTimeout(load, 300)
    const every = setInterval(load, 20_000)
    return () => {
      alive = false
      clearTimeout(t)
      clearInterval(every)
    }
  }, [usd, ok])

  useEffect(() => {
    if (!stellar.address) return
    let alive = true
    const a = stellar.address
    spendableXlm(a)
      .then((w) => alive && setWallet({ for: a, spendable: w.spendable }))
      .catch(() => alive && setWallet(null))
    return () => {
      alive = false
    }
  }, [stellar.address])

  const current = q && q.usd === usd ? q : null
  // XLM per credit from the latest quote, to show what the minimum costs.
  const rate = q ? q.xlm / usdToCredits(q.usd) : null
  const maxXlm = current ? Math.ceil(current.xlm * SLIPPAGE * 1e7) / 1e7 : null
  const spendable = wallet && wallet.for === stellar.address ? wallet.spendable : null
  const short = maxXlm != null && spendable != null && spendable < maxXlm

  async function pay() {
    if (!stellar.address || !stellar.signer || !current || maxXlm == null) return
    setBusy(true)
    try {
      const w = await spendableXlm(stellar.address)
      if (!w.sequence) throw new ApiError('This wallet isn’t activated on Stellar yet. Send it some XLM first.', 'inactive', 0)
      const tx = new TransactionBuilder(new Account(stellar.address, w.sequence), { fee: '10000', networkPassphrase: PASSPHRASE })
        .addOperation(
          Operation.pathPaymentStrictReceive({
            sendAsset: Asset.native(),
            sendMax: maxXlm.toFixed(7),
            destination: treasury,
            destAsset: USDC,
            destAmount: String(current.usd),
            path: current.path,
          }),
        )
        .addMemo(Memo.id(memo))
        .setTimeout(180)
        .build()
      const signed = await stellar.signer(tx.toEnvelope().toXDR())
      const r = await fetch(`${HORIZON}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ tx: toB64(signed) }),
      })
      if (!r.ok) {
        const j = (await r.json().catch(() => null)) as { extras?: { result_codes?: { transaction?: string; operations?: string[] } } } | null
        throw new ApiError(describeFailure(j?.extras?.result_codes), 'rejected', 0)
      }
      // The deposit scan credits it; ask for a scan now instead of waiting for the next minute.
      const c = await api<{ credited: number }>('/credits/deposit/stellar/check', { method: 'POST' }).catch(() => ({ credited: 0 }))
      ledger.refresh()
      toast(
        c.credited > 0
          ? { title: `${cr(c.credited)} added` }
          : { title: 'Payment sent', body: `${cr(current.usd)} will show in your balance within a minute.` },
      )
      setWallet(null)
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t pay with XLM', body: e instanceof ApiError ? e.message : 'Nothing was sent. Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold">Credits to buy</span>
        <span className="mt-0.5 block text-sm text-slate">
          {CREDITS_PER_USD} credits = 1 USDC. The least you can buy is {cr(MIN)}{rate ? `, about ${xlmText(rate)} XLM right now` : ''}; the most is {crNum(MAX)}. Your XLM is converted to USDC on the way.
        </span>
        <span className="relative mt-2 block">
          <input
            inputMode="numeric"
            value={credits || ''}
            onChange={(e) => setCredits(Number(e.target.value.replace(/\D/g, '').slice(0, 5)) || 0)}
            aria-invalid={!ok}
            className={cx(inputClass, 'pr-20 font-display text-lg font-semibold tabular')}
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-slate">credits</span>
        </span>
      </label>

      <div className="mt-4 rounded-2xl p-4 text-[15px] ring-1 ring-line ring-inset">
        {!ok ? (
          <p className="text-slate">{credits < MIN_CREDITS ? `The least you can buy is ${cr(MIN)}${rate ? ` (about ${xlmText(rate)} XLM)` : ''}.` : `The most at once is ${crNum(MAX)} credits.`}</p>
        ) : quoteError ? (
          <p className="text-miss">{quoteError}</p>
        ) : !current ? (
          <p className="text-slate">Getting the XLM price…</p>
        ) : (
          <>
            <p>
              About <span className="font-semibold tabular">{xlmText(current.xlm)} XLM</span> right now
            </p>
            <p className="mt-1 text-sm text-slate">
              Your wallet approves up to {xlmText(maxXlm!)} XLM in case the price moves. Only what the conversion needs is taken.
            </p>
          </>
        )}
      </div>

      {stellar.address ? (
        <>
          {spendable != null && (
            <p className={cx('mt-3 text-sm', short ? 'text-miss' : 'text-slate')}>
              {short ? `Your wallet has about ${xlmText(spendable)} XLM to spend. Lower the amount or add XLM.` : `Your wallet has about ${xlmText(spendable)} XLM to spend.`}
            </p>
          )}
          <Button className="mt-5 w-full" busy={busy} disabled={!ok || !current || short} onClick={() => void pay()}>
            {current ? `Pay about ${xlmText(current.xlm)} XLM` : 'Pay with XLM'}
          </Button>
        </>
      ) : (
        <Button className="mt-5 w-full" busy={stellar.connecting} onClick={() => void stellar.connect()}>
          Connect your Stellar wallet
        </Button>
      )}
      <p className="mt-3 text-sm text-slate">Sending XLM straight from an exchange doesn’t work: exchanges send plain XLM, which isn’t credited. Use a wallet like LOBSTR, Freighter or xBull here.</p>
    </div>
  )
}

export default function PayWithXlm(props: { address: string; memo: string }) {
  return (
    <>
      <PayWithXlmInner {...props} />
      <StellarPickerHost />
    </>
  )
}
