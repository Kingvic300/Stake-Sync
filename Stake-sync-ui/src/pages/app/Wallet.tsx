import { ArrowDownLeft, ArrowUpRight, Ban, Check, ChevronRight, Coins, HandCoins, Landmark, Lock, Plus, Repeat2, Trophy, Wallet as WalletIcon } from 'lucide-react'
import { LinkedWallets } from '../../wallet/LinkedWallets'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context'
import { AddMoneySheet } from '../../components/AddMoneySheet'
import { BuyCreditsSheet } from '../../components/BuyCreditsSheet'
import { CreditPill } from '../../components/CreditKind'
import type { Challenge, Participation } from '../../data/types'
import { CREDIT_KINDS } from '../../lib/creditKinds'
import { CashOutSheet } from '../../components/CashOutSheet'
import { CreditRequestSheet, CreditRequestStatus } from '../../components/CreditRequest'
import { useCreditRequests } from '../../lib/creditRequests'
import { Sheet } from '../../components/Sheet'
import { Bone, WalletSkeleton } from '../../components/Skeleton'
import { Button, Field, PageHeader } from '../../components/ui'
import { useMine } from '../../data/useMine'
import { useApiData } from '../../lib/useApiData'
import { signAndSubmit, type SignBytes } from '../../wallet/sendUsdc'
import { cx, cr, crNum, usd } from '../../lib/format'
import { FEES } from '../../lib/fees'
import { prefersMotion } from '../../lib/gsap'
import { inputBase } from '../../lib/styles'
import { useLedger } from '../../state/ledger-context'
import { api, ApiError } from '../../lib/api'
import { embeddedWalletsEnabled } from '../../lib/payments'
import { useToast } from '../../toast/context'
import { network } from '../../lib/network'

const SendPanel = lazy(() => import('../../wallet/SendPanel'))
const SignButton = lazy(() => import('../../wallet/SignButton'))
const EmbeddedSend = lazy(() => import('../../wallet/embedded/EmbeddedSend'))
const WalletPanel = lazy(() => import('../../wallet/WalletPanel'))
// Kept local so this page doesn't load the Solana library until someone sends money.
const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

/** History by kind of money: the two kinds of credits, and USDC (real-money mode). */
type Filter = 'all' | 'bought' | 'welcome' | 'usdc'

export function Wallet() {
  const ledger = useLedger()
  const { session } = useAuth()
  const toast = useToast()
  const [sheet, setSheet] = useState<'add' | 'withdraw' | 'switch' | 'request' | 'buy' | 'buy-naira' | 'buy-usdc' | 'cashout' | null>(null)
  const creditRequests = useCreditRequests()
  const [filter, setFilter] = useState<Filter>('all')
  const root = useRef<HTMLDivElement>(null)
  const { refresh, failed, ready } = ledger
  // Money in linked wallets other than the main one can't be staked until it's made main.
  const others = Object.entries(ledger.walletBalances).filter(([a, v]) => a !== session?.wallets?.[0] && (v ?? 0) > 0)
  const elsewhere = others.reduce((sum, [, v]) => sum + (v ?? 0), 0)
  const otherCount = others.length

  useEffect(() => {
    if (failed && ledger.realMoney) toast({ tone: 'error', title: 'Couldn’t read your wallet', body: ready ? 'Your balance may be out of date.' : 'Your balance will show once we can reach the network.', action: { label: 'Try again', onClick: refresh }, inbox: false })
  }, [failed, ready, refresh, toast, ledger.realMoney])

  // Back from Paystack's checkout: confirm the payment once, then tidy the address bar.
  const [params, setParams] = useSearchParams()
  const reference = params.get('reference')
  useEffect(() => {
    if (!reference) return
    setParams((p) => {
      p.delete('reference')
      p.delete('trxref')
      return p
    }, { replace: true })
    api<{ status: string; credits: number }>(`/credits/purchase/${encodeURIComponent(reference)}/verify`, { method: 'POST' })
      .then((r) => {
        refresh()
        toast(
          r.status === 'success'
            ? { title: `${cr(r.credits)} added` }
            : r.status === 'pending'
              ? { title: 'Payment still processing', body: 'Your credits are added as soon as Paystack confirms it, usually within a few minutes.' }
              : { title: 'Payment not finished', body: 'Nothing was charged. You can try again from Buy credits.' },
        )
      })
      .catch((e) => toast({ tone: 'error', title: 'Couldn’t confirm your payment yet', body: e instanceof ApiError ? e.message : 'If you were charged, your credits arrive within a few minutes.' }))
  }, [reference, setParams, refresh, toast])

  const { mine } = useMine()
  const stakes = (mine?.active ?? []).map(({ c, p }) => ({ c, p }))
  const history = useApiData<HistoryRow[]>('/payments/history')
  const claimsData = useApiData<Claim[], { claims: Claim[] }>('/payments/wallet', (r) => r.claims)
  const claims = claimsData.data ?? []

  function claim() {
    // Each payout is a transaction the person's wallet signs; they're listed under Ready to claim.
    document.getElementById('claims')?.scrollIntoView({ behavior: prefersMotion() ? 'smooth' : 'auto' })
  }

  const txns = (history.data ?? []).filter((t) => filter === 'all' || rowKind(t) === filter)

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <PageHeader title="Wallet" intro={ledger.realMoney ? 'Every dollar, where it is, and when you can take it out.' : 'Your credits, what’s staked, and what came back.'} />

      {!ledger.realMoney ? (
        <section className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="rounded-3xl bg-ink p-6 text-white sm:p-8">
            <CreditPill kind="bought" dark />
            {ledger.ready ? (
              <div className="mt-2 font-display text-5xl font-bold tabular sm:text-6xl" data-credits>
                {cr(ledger.creditsBought)}
              </div>
            ) : (
              <Bone dark className="mt-2 h-14 w-56" />
            )}
            {ledger.ready ? (
              <>
                <div className="mt-1 text-sm text-white/70">
                  Yours to stake or withdraw. Winnings from bought-credit challenges land here
                  {ledger.rewardsBought > 0 && (
                    <>
                      {' '}
                      (<span className="font-semibold text-white tabular">{cr(ledger.rewardsBought)}</span> won so far)
                    </>
                  )}
                  .
                </div>
                {ledger.held > 0 && ledger.heldUntil && (
                  <div className="mt-2 text-sm text-white/70">
                    {cr(ledger.held)} bought recently can be withdrawn from {new Date(ledger.heldUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}.
                  </div>
                )}
                {ledger.creditsWelcome > 0 && <CreditPill kind="welcome" amount={ledger.creditsWelcome} dark className="mt-3" />}
              </>
            ) : (
              <Bone dark className="mt-2 h-4 w-72" />
            )}
            <div className="mt-8 flex flex-wrap gap-2">
              <Button variant="gold" to={`/explore?credits=${ledger.creditsBought > 0 ? 'bought' : 'welcome'}`}>
                Find a challenge
              </Button>
              <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('buy')}>
                <Plus size={18} /> Buy credits
              </Button>
              <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('request')}>
                <HandCoins size={18} /> Ask for credits
              </Button>
              <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('cashout')}>
                <ArrowUpRight size={18} /> Withdraw
              </Button>
            </div>
            <CreditRequestStatus mine={creditRequests.data} dark />
          </div>
          <dl className="grid grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-3xl bg-line">
            <Tile icon={<Lock size={16} />} label="In challenges" value={ledger.creditsLocked} sub="Staked credits, back when you finish (less any penalties)" />
            <div className="bg-surface p-5">
              <dt className="flex items-center gap-2 text-sm text-slate">
                <Coins size={16} /> How it works
              </dt>
              <dd className="mt-2 text-sm text-slate">
                Joining costs your stake plus a {FEES.joinPct}% joining fee. Of the credits people forfeit, finishers split {100 - FEES.platformSharePct}%, so the more consistent you are, the more you take home. Each challenge takes welcome or bought credits, never both, and only bought credits (and what you win with them) can be withdrawn.
              </dd>
            </div>
          </dl>
        </section>
      ) : (
      <section className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="rounded-3xl bg-ink p-6 text-white sm:p-8">
          {/* Bought credits lead: it's what members top up in naira or USDC and can withdraw. */}
          <CreditPill kind="bought" dark />
          {ledger.ready ? (
            <div className="mt-2 font-display text-5xl font-bold tabular sm:text-6xl" data-credits>
              {cr(ledger.creditsBought)}
            </div>
          ) : (
            <Bone dark className="mt-2 h-14 w-56" />
          )}
          <div className="mt-1 text-sm text-white/70">
            Yours to stake in bought-credit challenges or withdraw to your bank.
            {ledger.held > 0 && ledger.heldUntil && ` ${cr(ledger.held)} bought recently can be withdrawn from ${new Date(ledger.heldUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}.`}
          </div>
          {ledger.creditsWelcome > 0 && <CreditPill kind="welcome" amount={ledger.creditsWelcome} dark className="mt-3" />}
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="gold" onClick={() => setSheet('buy')}>
              <Plus size={18} /> Buy credits
            </Button>
            <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" to="/explore?credits=bought">
              Find a challenge
            </Button>
            {ledger.cashable > 0 && (
              <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('cashout')}>
                <ArrowUpRight size={18} /> Withdraw credits
              </Button>
            )}
          </div>

          {/* The USDC wallet is a different balance: on-chain, for USDC challenges. */}
          <div className="mt-7 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm text-white/70">
                <WalletIcon size={15} aria-hidden /> USDC wallet, for USDC challenges
              </span>
              {ledger.ready ? (
                <span className="font-display text-2xl font-semibold tabular" data-available>
                  {usd(ledger.available, { cents: true })}
                </span>
              ) : ledger.failed ? (
                <span className="font-display text-2xl font-semibold text-white/70">—</span>
              ) : (
                <Bone dark className="h-7 w-24" />
              )}
            </div>
            {ledger.native && ledger.native.amount != null && (
              <p className="mt-1 text-sm text-white/60">
                Plus <span className="font-semibold text-white/80 tabular">{ledger.native.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} {ledger.native.coin}</span>, your account’s network minimum.
              </p>
            )}
            {ledger.mainWalletOtherChain && (
              <p className="mt-2 text-sm text-gold">Your main wallet is a Solana wallet. Stake-Sync runs on Stellar now: tap Switch wallet below and connect a Stellar wallet to add money and stake.</p>
            )}
            {elsewhere > 0 && (
              <p className="mt-2 text-sm text-gold">
                {usd(elsewhere, { cents: true })} is in your other {otherCount === 1 ? 'wallet' : 'wallets'}. Make {otherCount === 1 ? 'it' : 'one'} your main wallet below to use it.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('add')}>
                <Plus size={16} /> Add USDC
              </Button>
              <Button size="sm" variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setSheet('withdraw')}>
                <ArrowUpRight size={16} /> Withdraw USDC
              </Button>
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-line">
          <Tile icon={<Lock size={16} />} label="In USDC challenges" value={ledger.locked} sub="USDC locked in escrow until settlement" />
          <div data-claim-tile className="flex flex-col bg-surface p-5">
            <dt className="flex items-center gap-2 text-sm text-slate">
              <Trophy size={16} /> Ready to claim
            </dt>
            <dd className={cx('mt-2 font-display text-2xl font-semibold tabular', ledger.claimable > 0 && 'text-gold-ink')}>
              {cr(ledger.claimable)}
            </dd>
            <dd className="mt-auto pt-3">
              <Button size="sm" variant={ledger.claimable > 0 ? 'gold' : 'secondary'} disabled={ledger.claimable === 0} onClick={claim}>
                {ledger.claimable > 0 ? 'Claim now' : 'Nothing to claim'}
              </Button>
            </dd>
          </div>
          <Tile icon={<ArrowDownLeft size={16} />} label="Forfeited" value={ledger.forfeited} sub="Lost under rules you accepted" />
          <Tile icon={<Trophy size={16} />} label="Rewards earned" value={ledger.lifetimeRewards} sub="Lifetime, on top of stakes" />
        </dl>
      </section>
      )}

      {ledger.realMoney && <Credits onAsk={() => setSheet('request')} status={<CreditRequestStatus mine={creditRequests.data} />} />}

      {ledger.realMoney && <LinkedWallets onAdd={() => setSheet('switch')} />}

      <section className="mt-10">
        <StakesByChallenge stakes={stakes} />
      </section>

      {claims.length > 0 && (
        <section id="claims" className="mt-10 scroll-mt-24">
          <h2 className="text-2xl font-bold">Ready to claim</h2>
          <p className="mt-1 text-slate">Your wallet signs each payout from the challenge’s escrow. Stake-Sync pays the network fee.</p>
          <ul className="mt-4 divide-y divide-line rounded-3xl bg-surface">
            {claims.map((cl) => (
              <ClaimRow
                key={cl.challengeId}
                claim={cl}
                onClaimed={() => {
                  ledger.refresh()
                  history.refresh()
                  claimsData.refresh()
                }}
              />
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div>
          <h2 className="text-2xl font-bold">Add money</h2>
          <p className="mt-1 text-slate">Each way shows what it becomes. One credit is one US dollar.</p>
          <ul className="mt-4 space-y-2">
            <AddWay
              icon={<Landmark size={18} />}
              title="Pay in naira"
              body="Card, bank transfer or USSD on Paystack"
              kind="bought"
              note="Withdrawable 7 days after a transfer, 14 after a card"
              onClick={() => setSheet('buy-naira')}
            />
            <AddWay
              icon={<Coins size={18} />}
              title="Send USDC on Stellar"
              body="From an exchange or a Stellar wallet, with your memo"
              kind="bought"
              note="Withdrawable straight away"
              onClick={() => setSheet('buy-usdc')}
            />
            {ledger.realMoney && (
              <AddWay
                icon={<WalletIcon size={18} />}
                title="Fill your USDC wallet"
                body="Your own Stellar wallet, for USDC challenges"
                kind="usdc"
                note="Stays USDC, not credits"
                onClick={() => setSheet('add')}
              />
            )}
            <AddWay icon={<HandCoins size={18} />} title="Ask for free credits" body="25, 50 or 100, reviewed by the team" kind="welcome" note="Play money for welcome-credit challenges" onClick={() => setSheet('request')} />
          </ul>
          <Link to="/add-money" target="_blank" className="mt-3 inline-block text-sm font-semibold text-cobalt hover:underline">
            Step-by-step guide to buying and withdrawing credits
          </Link>
        </div>

        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold">History</h2>
            <div className="inline-flex rounded-full bg-surface p-1 ring-1 ring-line" role="radiogroup" aria-label="Show">
              {(
                [
                  ['all', 'All'],
                  ['bought', 'Bought'],
                  ['welcome', 'Welcome'],
                  ...(ledger.realMoney ? ([['usdc', 'USDC']] as const) : []),
                ] as [Filter, string][]
              ).map(([k, l]) => {
                const on = filter === k
                const kind = k === 'bought' || k === 'welcome' ? CREDIT_KINDS[k] : null
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setFilter(k)}
                    className={cx('inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-semibold', on ? (kind ? kind.pill : 'bg-ink text-white') : 'text-slate hover:text-ink')}
                  >
                    {kind && <kind.Icon size={14} className={on ? undefined : kind.ink} aria-hidden />}
                    {l}
                  </button>
                )
              })}
            </div>
          </div>
          {!history.data ? (
            <div className="mt-4 h-40 animate-pulse rounded-3xl bg-tile" />
          ) : txns.length ? (
            <ul className="mt-4 divide-y divide-line rounded-3xl bg-surface">
              {txns.map((t) => (
                <TxnRow key={t.id} t={t} />
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-3xl bg-surface px-5 py-10 text-center text-slate">Credits in and out show up here.</p>
          )}
        </div>
      </section>

      {sheet === 'add' && <AddMoneySheet onClose={() => setSheet(null)} />}
      {sheet === 'buy' && <BuyCreditsSheet onClose={() => setSheet(null)} />}
      {sheet === 'buy-naira' && <BuyCreditsSheet start="naira" onClose={() => setSheet(null)} />}
      {sheet === 'buy-usdc' && <BuyCreditsSheet start="usdc" onClose={() => setSheet(null)} />}
      {sheet === 'cashout' && <CashOutSheet onClose={() => setSheet(null)} />}
      {sheet === 'request' && <CreditRequestSheet mine={creditRequests.data} onClose={() => setSheet(null)} onSent={creditRequests.refresh} />}
      {sheet === 'withdraw' && <WithdrawSheet onClose={() => setSheet(null)} />}
      {sheet === 'switch' && (
        <Sheet title="Switch wallet" onClose={() => setSheet(null)} width={480}>
          <p className="mb-4 text-[15px] text-slate">Tap Switch to pick another wallet (or Disconnect, then choose one). Confirm it’s yours and it becomes your main wallet.</p>
          <Suspense fallback={<WalletSkeleton />}>
            <WalletPanel compact />
          </Suspense>
        </Sheet>
      )}
    </div>
  )
}

/** Welcome credits: play money for credit challenges, kept apart from USDC. */
function Credits({ onAsk, status }: { onAsk: () => void; status: ReactNode }) {
  const ledger = useLedger()
  const welcome = CREDIT_KINDS.welcome
  // The three things people get wrong about welcome credits, as plain rules.
  const rules: [ReactNode, string][] = [
    [<Check key="c" size={15} className="text-calm" />, 'Stake them in welcome-credit challenges'],
    [<Repeat2 key="r" size={15} className="text-gold-ink" />, 'What you win with them stays welcome credits'],
    [<Ban key="b" size={15} className="text-slate" />, 'Can’t be withdrawn, sent or used in bought-credit challenges'],
  ]
  return (
    <section className="mt-5 overflow-hidden rounded-3xl bg-surface ring-1 ring-line">
      <div className="h-1.5 bg-gold" aria-hidden />
      <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:justify-between sm:p-7">
        <div className="flex min-w-0 items-start gap-4">
          <span className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', welcome.tile, welcome.ink)}>
            <welcome.Icon size={22} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold">Welcome credits</h2>
              <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', welcome.tile, welcome.ink)}>Play money</span>
            </div>
            {ledger.ready ? (
              <div className={cx('mt-1 font-display text-4xl font-bold tabular', welcome.ink)}>{cr(ledger.creditsWelcome)}</div>
            ) : (
              <Bone className="mt-2 h-10 w-36" />
            )}
            {ledger.rewardsWelcome > 0 && <div className="mt-0.5 text-sm text-slate">{cr(ledger.rewardsWelcome)} won with them so far</div>}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button to="/explore?credits=welcome" variant="secondary">
            Find a challenge
          </Button>
          <Button variant="secondary" onClick={onAsk}>
            <HandCoins size={18} /> Ask for more
          </Button>
        </div>
      </div>
      <ul className="grid gap-px border-t border-line bg-line sm:grid-cols-3">
        {rules.map(([icon, text]) => (
          <li key={text} className="flex items-start gap-2.5 bg-surface px-6 py-3.5 text-sm sm:px-7">
            <span className="mt-0.5 shrink-0" aria-hidden>
              {icon}
            </span>
            {text}
          </li>
        ))}
      </ul>
      {status && <div className="border-t border-line px-6 pb-4 sm:px-7">{status}</div>}
    </section>
  )
}

function Tile({ icon, label, value, sub }: { icon: ReactNode; label: string; value: number; sub: string }) {
  return (
    <div className="bg-surface p-5">
      <dt className="flex items-center gap-2 text-sm text-slate">
        {icon} {label}
      </dt>
      <dd className="mt-2 font-display text-2xl font-semibold tabular">{cr(value)}</dd>
      <dd className="mt-1 text-sm text-slate">{sub}</dd>
    </div>
  )
}

/** One way to add money, as a button that opens it, labelled with what it becomes. */
function AddWay({ icon, title, body, kind, note, onClick }: { icon: ReactNode; title: string; body: string; kind: 'bought' | 'welcome' | 'usdc'; note: string; onClick: () => void }) {
  const style = kind === 'usdc' ? null : CREDIT_KINDS[kind]
  return (
    <li>
      <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 rounded-2xl bg-surface p-4 text-left ring-1 ring-transparent transition-shadow hover:ring-line">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', style ? cx(style.tile, style.ink) : 'bg-ground text-ink')}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{title}</span>
          <span className="block text-sm text-slate">{body}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {style ? (
              <CreditPill kind={kind as 'bought' | 'welcome'} note={false} className="px-2 py-0.5" />
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-ground px-2 py-0.5 font-semibold text-ink">
                <WalletIcon size={12} aria-hidden /> USDC
              </span>
            )}
            <span className="text-slate">{note}</span>
          </span>
        </span>
        <ChevronRight size={18} className="shrink-0 text-slate transition-transform group-hover:translate-x-0.5" aria-hidden />
      </button>
    </li>
  )
}

/** A money-history line, from GET /payments/history. */
interface HistoryRow {
  id: string
  at: string
  kind: string
  challenge: string | null
  amount: number
  signature: string | null
  status?: 'pending' | 'confirmed' | 'failed'
  fiatAmount?: number | null
  fiatCurrency?: string | null
  detail?: string | null
  currency?: 'usd' | 'credits'
  /** Credits only: which kind moved */
  bucket?: 'bought' | 'welcome'
}

interface Claim {
  challengeId: string
  title: string
  amount: number
  kind: 'claim' | 'refund'
}


function ClaimRow({ claim, onClaimed }: { claim: Claim; onClaimed: () => void }) {
  const toast = useToast()
  const [done, setDone] = useState(false)
  async function run(sign: SignBytes) {
    const path = `/payments/claims/${encodeURIComponent(claim.challengeId)}`
    try {
      const r = await api<{ transaction: string }>(path, { method: 'POST' })
      const signature = await signAndSubmit(r.transaction, sign)
      const c = await api<{ status: 'claimed' | 'pending' }>(`${path}/confirm`, { method: 'POST', body: { signature } })
      setDone(true)
      toast(
        c.status === 'pending'
          ? { tone: 'info', title: 'Claim sent', body: `The network is still confirming ${cr(claim.amount)} from ${claim.title}. It shows in your wallet once it lands.` }
          : { title: claim.kind === 'refund' ? 'Refund received' : 'Credits claimed', body: `${cr(claim.amount)} from ${claim.title} is in your wallet.` },
      )
      onClaimed()
    } catch (err) {
      const declined = /reject|declin|cancel/i.test(String(err))
      toast({ tone: 'error', title: declined ? 'Claim cancelled' : 'Couldn’t claim', body: err instanceof ApiError ? err.message : declined ? 'Nothing moved. You can claim any time.' : 'Your credits are safe in escrow. Please try again.', inbox: false })
    }
  }
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink">
        <Trophy size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="font-semibold">{claim.title}</div>
        <div className="text-sm text-slate">{claim.kind === 'refund' ? 'Cancelled: your stake and joining fee back' : 'Your stake back plus your reward'}</div>
      </div>
      <div className="w-full sm:w-56">
        {done ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-calm">Claimed</span>
        ) : (
          <Suspense fallback={<Button className="w-full" busy>Claim {cr(claim.amount)}</Button>}>
            <SignButton label={`Claim ${cr(claim.amount)}`} onSign={run} />
          </Suspense>
        )}
      </div>
    </li>
  )
}

/** Which money a history line moved: bought or welcome credits, or USDC (on-chain). */
function rowKind(t: HistoryRow): Filter {
  return t.currency === 'credits' ? (t.bucket ?? 'welcome') : 'usdc'
}

function TxnRow({ t }: { t: HistoryRow }) {
  const incoming = t.amount > 0
  const kind = rowKind(t)
  const style = kind === 'bought' || kind === 'welcome' ? CREDIT_KINDS[kind] : null
  const local = t.fiatAmount && t.fiatCurrency ? `${t.fiatAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${t.fiatCurrency}` : null
  const when = new Date(t.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return (
    <li className="flex items-center gap-3 px-5 py-4">
      <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', incoming ? 'bg-calm-soft text-calm' : 'bg-ground text-slate')}>
        {incoming ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">{t.kind}</span>
          {t.status === 'pending' && <span className="text-sm text-gold-ink">Pending</span>}
          {t.status === 'failed' && <span className="text-sm text-miss">Didn’t go through</span>}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate">
          {style ? (
            <span className={cx('inline-flex items-center gap-1 font-semibold', style.ink)}>
              <style.Icon size={13} aria-hidden /> {style.short}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <WalletIcon size={13} aria-hidden /> USDC
            </span>
          )}
          <span aria-hidden>·</span>
          <span className="truncate">{[t.challenge ?? local, when].filter(Boolean).join(', ')}</span>
        </div>
        {t.detail && <div className="mt-0.5 text-sm text-slate">{t.detail}</div>}
      </div>
      <div className="shrink-0 text-right">
        <div className={cx('font-display text-lg font-semibold tabular', incoming ? 'text-calm' : 'text-ink')}>
          {incoming ? '+' : '−'}
          {crNum(Math.abs(t.amount))}
        </div>
        <div className="text-xs text-slate">
          {kind === 'usdc' ? 'USDC' : Math.abs(t.amount) === 1 ? 'credit' : 'credits'}
          {t.signature && (
            <span className="ml-1 tabular" title="Transaction record">
              · {t.signature.length > 16 ? `${t.signature.slice(0, 4)}…${t.signature.slice(-4)}` : t.signature}
            </span>
          )}
        </div>
      </div>
    </li>
  )
}

/**
 * The money is in the person's own wallet, so withdrawing is sending USDC to another Solana address
 * (an exchange deposit address or their own wallet). Their wallet signs it.
 */
function WithdrawSheet({ onClose }: { onClose: () => void }) {
  const ledger = useLedger()
  const toast = useToast()
  const { session } = useAuth()
  const [amount, setAmount] = useState(String(Math.floor(ledger.available)))
  const [sentTo, setSentTo] = useState<string | null>(null)
  const value = Number(amount) || 0
  const amountOk = value >= 1 && value <= ledger.available
  // The wallet holding the money signs: Privy for wallets we created, otherwise their wallet app.
  const primary = session?.wallets?.[0]
  const embedded = embeddedWalletsEnabled && !!primary && !!session?.embeddedWallets?.includes(primary)
  const sendProps = {
    amount: value,
    amountOk,
    onSent: (address: string) => {
      setSentTo(address)
      ledger.refresh()
      toast({ title: 'Money sent', body: `${usd(value, { cents: true })} to ${shortAddress(address)}.` })
    },
  }

  return (
    <Sheet
      title={sentTo ? 'Sent' : 'Withdraw'}
      onClose={onClose}
      footer={
        sentTo ? (
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        ) : undefined
      }
    >
      {sentTo ? (
        <p className="text-[15px] text-slate">
          {usd(value, { cents: true })} went to {shortAddress(sentTo)}. It usually arrives in under a minute.
        </p>
      ) : (
        <div className="space-y-5">
          <Field label="Amount" hint={`Up to ${usd(ledger.available, { cents: true })}. Money in challenges can’t be withdrawn until they settle.`}>
            <div className="relative">
              <span className="absolute top-1/2 left-4 -translate-y-1/2 font-display text-xl font-semibold text-slate">$</span>
              <input
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                aria-invalid={!amountOk}
                className={cx(inputBase, 'pl-9 font-display text-2xl font-semibold tabular', !amountOk && amount !== '' && 'ring-miss')}
              />
            </div>
          </Field>
          <p className="rounded-2xl bg-ground p-4 text-[15px] text-slate">
            Sends USDC on the {network.chain === 'stellar' ? 'Stellar' : 'Solana'} network. To cash out, use your exchange’s USDC deposit address and pick {network.chain === 'stellar' ? 'Stellar' : 'Solana'} there too.
          </p>
          <Suspense fallback={<WalletSkeleton />}>{embedded ? <EmbeddedSend {...sendProps} /> : <SendPanel {...sendProps} />}</Suspense>
        </div>
      )}
    </Sheet>
  )
}

/** Money on the line in each challenge you're in: what it is, what's safe, and when it comes back. */
function StakesByChallenge({ stakes }: { stakes: { c: Challenge; p: Participation }[] }) {
  const staked = stakes.filter(({ p }) => p.stake > 0)
  const kindOf = (c: Challenge): Filter => (c.currency === 'credits' ? (c.creditPool ?? 'welcome') : 'usdc')
  const total = (k: Filter) => staked.filter(({ c }) => kindOf(c) === k).reduce((n, { p }) => n + p.stake, 0)
  const atRisk = staked.reduce((n, { p }) => n + (p.penaltySoFar ?? 0), 0)
  const totals = (['bought', 'welcome', 'usdc'] as const).filter((k) => total(k) > 0)

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Stakes by challenge</h2>
          <p className="mt-1 text-slate">What you have on the line, and when it comes back.</p>
        </div>
        {totals.length > 0 && (
          <dl className="flex flex-wrap gap-2">
            {totals.map((k) => {
              const style = k === 'usdc' ? null : CREDIT_KINDS[k]
              return (
                <div key={k} className={cx('rounded-2xl px-4 py-2', style ? style.tile : 'bg-surface ring-1 ring-line')}>
                  <dt className={cx('inline-flex items-center gap-1 text-xs font-semibold', style ? style.ink : 'text-slate')}>
                    {style ? <style.Icon size={12} aria-hidden /> : <WalletIcon size={12} aria-hidden />} {style ? style.short : 'USDC'} staked
                  </dt>
                  <dd className="font-display text-lg font-semibold tabular">{k === 'usdc' ? usd(total(k), { cents: true }) : cr(total(k))}</dd>
                </div>
              )
            })}
            {atRisk > 0 && (
              <div className="rounded-2xl bg-miss-soft px-4 py-2">
                <dt className="text-xs font-semibold text-miss">Lost to penalties so far</dt>
                <dd className="font-display text-lg font-semibold tabular">{cr(atRisk)}</dd>
              </div>
            )}
          </dl>
        )}
      </div>

      {stakes.length === 0 ? (
        <div className="mt-4 rounded-3xl bg-surface px-6 py-10 text-center">
          <p className="text-slate">Stakes for challenges you join show up here.</p>
          <Button to="/explore" variant="secondary" className="mt-4">
            Find a challenge
          </Button>
        </div>
      ) : (
        <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
          {stakes.map(({ c, p }) => (
            <StakeCard key={c.id} c={c} p={p} />
          ))}
        </ul>
      )}
    </>
  )
}

function StakeCard({ c, p }: { c: Challenge; p: Participation }) {
  const credits = c.currency === 'credits'
  const pool = c.creditPool ?? 'welcome'
  const style = credits && p.stake > 0 ? CREDIT_KINDS[pool] : null
  const end = new Date(c.startsAt)
  end.setDate(end.getDate() + c.durationDays)
  const started = p.today >= 1
  const done = p.today > c.durationDays || c.status === 'settling' || c.status === 'ended'
  const dispute = p.days.some((d) => d.state === 'disputed')
  const lost = p.penaltySoFar ?? 0
  const safe = p.stakeRemaining ?? p.stake
  const strikesLeft = Math.max(0, c.freeStrikes - p.strikesUsed)
  const pct = Math.min(100, Math.max(0, Math.round((Math.min(p.today, c.durationDays) / Math.max(1, c.durationDays)) * 100)))
  const when = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const status = p.leftAt ? 'Left early' : dispute ? 'Dispute open' : done ? 'Settling' : started ? `Day ${p.today} of ${c.durationDays}` : `Starts ${when(new Date(c.startsAt))}`

  return (
    <li className={cx('flex flex-col rounded-3xl bg-surface p-5 ring-1 ring-transparent transition-shadow hover:ring-line', style && 'border-t-4', style && (pool === 'bought' ? 'border-cobalt' : 'border-gold'))}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {p.stake === 0 ? (
          <span className="text-xs font-semibold text-slate">No stake</span>
        ) : style ? (
          <CreditPill kind={pool} note={false} className="px-2 py-0.5" />
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-ground px-2 py-0.5 text-xs font-semibold">
            <Lock size={12} aria-hidden /> USDC in escrow
          </span>
        )}
        <span className={cx('text-xs font-semibold', dispute ? 'text-gold-ink' : p.leftAt ? 'text-miss' : 'text-slate')}>{status}</span>
      </div>

      <Link to={`/c/${c.id}`} className="mt-3 line-clamp-2 text-lg font-bold hover:text-cobalt">
        {c.title}
      </Link>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <div className="text-xs text-slate">Staked</div>
          <div className="font-display text-2xl font-bold tabular">{p.stake > 0 ? (credits ? cr(p.stake) : usd(p.stake, { cents: true })) : '—'}</div>
        </div>
        {p.stake > 0 && (
          <div className="text-right">
            <div className="text-xs text-slate">{p.leftAt ? 'Forfeited' : lost > 0 ? 'Safe so far' : 'All safe so far'}</div>
            <div className={cx('font-display text-lg font-semibold tabular', p.leftAt || lost > 0 ? 'text-miss' : 'text-calm')}>{p.leftAt ? cr(p.stake) : cr(safe)}</div>
          </div>
        )}
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-tile" aria-hidden>
        <div className={cx('h-full rounded-full', style ? (pool === 'bought' ? 'bg-cobalt' : 'bg-gold') : 'bg-ink')} style={{ width: `${pct}%` }} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-slate">
        <span>{c.freeStrikes > 0 ? `${strikesLeft} of ${c.freeStrikes} free ${c.freeStrikes === 1 ? 'strike' : 'strikes'} left` : 'No free strikes'}</span>
        <span>{p.stake > 0 && !p.leftAt ? `Back after ${when(end)}` : `Ends ${when(end)}`}</span>
      </div>
    </li>
  )
}
