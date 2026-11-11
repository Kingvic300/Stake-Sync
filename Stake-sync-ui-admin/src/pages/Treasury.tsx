import { ArrowDownLeft, ArrowUpRight, Banknote, Check, CircleHelp, Copy, ExternalLink, Landmark, Lock, Wallet, X } from 'lucide-react'
import { useEffect } from 'react'
import { Bone } from '../components/Skeleton'
import { Button, PageHeader } from '../components/ui'
import type { Flow, StellarWallet, Treasury as TreasuryData } from '../data/treasury'
import { cr, cx, money, plural, shortDate } from '../lib/format'
import { useTreasury } from '../lib/useTreasury'
import { useToast } from '../toast/context'

function TreasurySkeleton() {
  return (
    <div role="status" aria-label="Loading the treasury">
      <Bone className="h-44 rounded-3xl" />
      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
      <Bone className="mt-10 h-72 rounded-3xl" />
    </div>
  )
}

type Check = { ok: boolean | null; title: string; detail: string }

/** Plain yes/no checks a finance admin should glance at daily. */
function healthChecks(t: TreasuryData): Check[] {
  const c = t.checks
  const coin = t.wallet?.coin ?? 'XLM'
  const native = t.wallet?.native ?? null
  const min = coin === 'XLM' ? 5 : 0.05
  return [
    {
      ok: c.purchasesNeedingCheck === 0,
      title: 'Card payments all matched',
      detail:
        c.purchasesNeedingCheck === 0
          ? `${plural(c.purchasesPending, 'checkout')} still open with Paystack.`
          : `${plural(c.purchasesNeedingCheck, 'payment')} didn’t match the purchase and weren’t credited. Check them in Paystack and refund or credit by hand.`,
    },
    {
      ok: c.ngnCoversWaiting,
      title: 'Paystack naira covers waiting naira withdrawals',
      detail: c.ngnCoversWaiting === null ? 'Couldn’t read the Paystack balance.' : `${money(t.waiting.ngn.amount, 'NGN')} waiting; Paystack has ${money(t.naira.paystack ?? 0, 'NGN')}.`,
    },
    {
      ok: t.wallet ? c.usdcCoversWaiting : false,
      title: 'Treasury USDC covers waiting USDC withdrawals',
      detail: !t.wallet
        ? 'No treasury wallet is set, so USDC withdrawals can’t be paid.'
        : c.usdcCoversWaiting === null
          ? 'Couldn’t read the treasury’s USDC balance.'
          : `${money(t.waiting.usdc.amount, 'USDC')} waiting; the treasury has ${money(t.wallet.usdc ?? 0, 'USDC')}.`,
    },
    {
      ok: native === null ? null : native >= min,
      title: `Treasury has ${coin} for network fees`,
      detail: native === null ? `Couldn’t read the ${coin} balance.` : `${native.toFixed(2)} ${coin}. Top it up below ${min} ${coin}, or USDC withdrawals can’t be sent.`,
    },
  ]
}

/** A Stellar account: address with copy and explorer links, its USDC and its XLM. */
function WalletCard({ title, blurb, w, empty, onCopy }: { title: string; blurb: string; w: StellarWallet | null; empty: React.ReactNode; onCopy: (a: string) => void }) {
  return (
    <div className="rounded-3xl bg-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <span className="grid size-8 place-items-center rounded-xl bg-ground">
          <Wallet size={16} />
        </span>
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate">{blurb}</p>
      {w ? (
        <>
          <p className="mt-4 flex items-center gap-2 font-mono text-[13px] break-all">
            {w.address}
            <button type="button" aria-label={`Copy the ${title.toLowerCase()} address`} onClick={() => onCopy(w.address)} className="shrink-0 rounded-md p-1 text-slate hover:bg-ground hover:text-ink">
              <Copy size={14} />
            </button>
            <a aria-label={`Open the ${title.toLowerCase()} in the explorer`} href={w.explorer} target="_blank" rel="noreferrer" className="shrink-0 rounded-md p-1 text-slate hover:bg-ground hover:text-ink">
              <ExternalLink size={14} />
            </a>
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
            <div>
              <dt className="text-sm text-slate">USDC</dt>
              <dd className="mt-0.5 font-display text-2xl font-bold tabular">{w.usdc != null ? money(w.usdc, 'USDC') : '—'}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate">{w.coin ?? 'XLM'} for fees</dt>
              <dd className="mt-0.5 font-display text-2xl font-bold tabular">{w.native != null ? w.native.toFixed(2) : '—'}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">{empty}</p>
      )}
    </div>
  )
}

/** One box of money for both currencies: naira and USDC never add together. */
function FlowCard({ title, icon, ngn, usdc, note, action }: { title: string; icon: React.ReactNode; ngn: Flow; usdc: Flow; note: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col rounded-3xl bg-surface p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <span className="grid size-8 place-items-center rounded-xl bg-ground">{icon}</span>
        {title}
      </h2>
      <dl className="mt-4 space-y-4">
        {(
          [
            ['Naira', 'NGN', ngn],
            ['USDC', 'USDC', usdc],
          ] as const
        ).map(([label, unit, f]) => (
          <div key={unit}>
            <dt className="text-sm text-slate">{label}</dt>
            <dd className="font-display text-2xl font-bold tabular">{money(f.amount, unit)}</dd>
            <dd className="text-xs text-slate">
              {cr(f.credits)} · {plural(f.count, 'payment')}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-slate">{note}</p>
      {action && <div className="mt-auto pt-4">{action}</div>}
    </div>
  )
}

/**
 * The money behind bought credits. Members buy them with naira or Stellar USDC and can withdraw
 * them, so every bought credit is owed. View only: nobody can move money from this app.
 */
export function Treasury() {
  const { data, error, refresh } = useTreasury()
  const toast = useToast()

  useEffect(() => {
    if (error) toast({ tone: 'error', title: 'Couldn’t load the treasury', body: error, action: { label: 'Try again', onClick: refresh }, inbox: false })
  }, [error, refresh, toast])

  function copy(address: string) {
    void navigator.clipboard?.writeText(address).then(
      () => toast({ title: 'Address copied', inbox: false }),
      () => toast({ tone: 'error', title: 'Couldn’t copy the address', body: 'Select it and copy it instead.', inbox: false }),
    )
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Treasury"
        intro="The money behind bought credits: what members are owed, what came in and went out, and what’s waiting to be paid."
        actions={
          <Button variant="secondary" to="/revenue">
            Revenue <ArrowUpRight size={15} />
          </Button>
        }
      />
      {!data ? (
        error ? (
          <div className="rounded-3xl bg-surface px-5 py-12 text-center">
            <p className="font-semibold">The treasury didn’t load</p>
            <Button variant="secondary" className="mt-4" onClick={refresh}>
              Try again
            </Button>
          </div>
        ) : (
          <TreasurySkeleton />
        )
      ) : (
        <>
          <section className="rounded-3xl bg-ink p-6 text-white sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-white/10">
                <Landmark size={20} />
              </span>
              <p className="text-sm text-white/70">Bought credits owed to members</p>
            </div>
            <p className="mt-6 font-display text-5xl font-bold tabular">{cr(data.owed.total)}</p>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2 lg:max-w-2xl">
              <div>
                <dt className="text-sm text-white/70">In members’ balances</dt>
                <dd className="font-display text-2xl font-semibold tabular">{cr(data.owed.inBalances)}</dd>
                <dd className="text-xs text-white/60">The most that could be withdrawn right now</dd>
              </div>
              <div>
                <dt className="text-sm text-white/70">Staked in running challenges</dt>
                <dd className="font-display text-2xl font-semibold tabular">{cr(data.owed.inChallenges)}</dd>
                <dd className="text-xs text-white/60">Stakes and sponsor pools, back to members when they settle</dd>
              </div>
            </dl>
          </section>

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-surface p-4 text-[15px] text-slate">
            <Lock size={18} className="mt-0.5 shrink-0 text-ink" />
            <p>
              <span className="font-semibold text-ink">Nobody can move this money from the admin app.</span> Naira sits with Paystack and the company bank account; USDC sits in the
              Stellar treasury wallet, which needs its own signers to spend.
            </p>
          </div>

          <section className="mt-6 grid gap-4 lg:grid-cols-3">
            <FlowCard title="Money in" icon={<ArrowDownLeft size={16} />} ngn={data.received.ngn} usdc={data.received.usdc} note="Credit purchases: Paystack checkouts and bank transfers in naira, and USDC sent on Stellar." />
            <FlowCard title="Withdrawals paid" icon={<ArrowUpRight size={16} />} ngn={data.withdrawn.ngn} usdc={data.withdrawn.usdc} note="What members took out, after the withdrawal fee." />
            <FlowCard
              title="Waiting to be paid"
              icon={<CircleHelp size={16} />}
              ngn={data.waiting.ngn}
              usdc={data.waiting.usdc}
              note="Withdrawals requested, approved or sending."
              action={
                <Button size="sm" variant="secondary" to="/withdrawals">
                  Open withdrawals <ArrowUpRight size={15} />
                </Button>
              }
            />
          </section>

          <section className="mt-10 grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <h2 className="text-2xl font-bold">Health checks</h2>
              <ul className="mt-4 divide-y divide-line">
                {healthChecks(data).map((c) => (
                  <li key={c.title} className="flex items-start gap-3 py-3.5">
                    <span
                      className={cx(
                        'mt-0.5 grid size-6 shrink-0 place-items-center rounded-full',
                        c.ok === true ? 'bg-calm-soft text-calm' : c.ok === false ? 'bg-miss-soft text-miss' : 'bg-ground text-slate',
                      )}
                    >
                      {c.ok === true ? <Check size={14} strokeWidth={3} /> : c.ok === false ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}
                    </span>
                    <div>
                      <p className="font-semibold">
                        {c.title}
                        <span className="sr-only">: {c.ok === true ? 'yes' : c.ok === false ? 'no' : 'unknown'}</span>
                      </p>
                      <p className="text-sm text-slate">{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <span className="grid size-8 place-items-center rounded-xl bg-ground">
                  <Banknote size={16} />
                </span>
                Naira
              </h2>
              <p className="mt-1 text-sm text-slate">The Paystack balance: naira collected for credits that hasn’t settled to the bank, and what pays naira withdrawals.</p>
              <dl className="mt-5">
                <dt className="text-sm text-slate">In Paystack</dt>
                <dd className="mt-0.5 font-display text-3xl font-bold tabular">{data.naira.paystack != null ? money(data.naira.paystack, 'NGN') : '—'}</dd>
                {data.naira.paystack == null && <dd className="mt-1 text-xs text-slate">Couldn’t read it: Paystack is off or didn’t answer.</dd>}
              </dl>
            </div>
          </section>

          <section className="mt-6 grid gap-6 lg:grid-cols-2">
            <WalletCard
              title="Treasury wallet"
              blurb={`Stellar ${data.network.replace(/^stellar-/, '')}. Receives USDC members send to buy credits, and pays USDC withdrawals.`}
              w={data.wallet}
              empty={
                <>
                  No treasury wallet is set. Set <code className="font-mono text-[13px]">TREASURY_WALLET</code> in the API’s settings.
                </>
              }
              onCopy={copy}
            />
            <WalletCard
              title="Platform wallet"
              blurb="The platform’s own Stellar account. It signs automatically and pays network fees, so keep it lean."
              w={data.platformWallet}
              empty="No platform key is configured on the API."
              onCopy={copy}
            />
          </section>

          <section className="mt-10">
            <h2 className="text-2xl font-bold">Latest money in and out</h2>
            <p className="mt-1 text-slate">Credit purchases, deposits and paid withdrawals, newest first.</p>
            {data.recent.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-surface px-4 py-10 text-center text-slate">Nothing yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
                {data.recent.map((r, i) => (
                  <li key={`${r.kind}-${r.at}-${i}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 px-5 py-4">
                    <span className={cx('grid size-9 place-items-center rounded-xl', r.direction === 'in' ? 'bg-calm-soft text-calm' : 'bg-ground text-slate')}>
                      {r.direction === 'in' ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold">{r.kind}</p>
                      <p className="text-sm text-slate">
                        {r.detail} · {shortDate(r.at)}
                      </p>
                    </div>
                    <p className="text-right">
                      <span className="font-display text-lg font-semibold tabular">
                        {r.direction === 'in' ? '+' : '−'}
                        {money(r.amount, r.currency)}
                      </span>
                      <span className="block text-xs text-slate">{cr(r.credits)}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
