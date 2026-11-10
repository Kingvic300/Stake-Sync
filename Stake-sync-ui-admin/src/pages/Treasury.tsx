import { AlertTriangle, ArrowUpRight, Check, CircleHelp, Copy, ExternalLink, Lock, Wallet, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import { Bone } from '../components/Skeleton'
import { Button, PageHeader, Tag } from '../components/ui'
import type { Treasury as TreasuryData } from '../data/treasury'
import { cx, shortDate, usd } from '../lib/format'
import { useTreasury } from '../lib/useTreasury'
import { useToast } from '../toast/context'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

function TreasurySkeleton() {
  return (
    <div role="status" aria-label="Loading the treasury">
      <Bone className="h-44 rounded-3xl" />
      <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-3xl lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Bone key={i} className="h-24 rounded-none" />
        ))}
      </div>
      <Bone className="mt-10 h-72 rounded-3xl" />
    </div>
  )
}

/** Is the contract paying the wallet this page shows? Settlement fails if not, so say it plainly. */
function WalletStatus({ t }: { t: TreasuryData }) {
  if (!t.wallet)
    return (
      <Callout tone="warn" title="No treasury wallet is set">
        Set <code className="font-mono text-[13px]">TREASURY_WALLET</code> in the API’s settings to the company wallet that should receive revenue. Until then, challenges can’t settle.
      </Callout>
    )
  if (!t.program)
    return (
      <Callout tone="warn" title="The escrow contract isn’t set up yet">
        Once the contract is deployed, its treasury must be set to this same wallet. The first setup call records it on-chain.
      </Callout>
    )
  if (!t.program.matches)
    return (
      <Callout tone="danger" title="The escrow contract pays a different wallet">
        The contract sends revenue to <span className="font-mono text-[13px]">{t.program.treasury}</span>, but the API is set to this one. Challenges can’t settle until
        they match. Change whichever one is wrong (see “Changing the treasury” below).
      </Callout>
    )
  return null
}

function Callout({ tone, title, children }: { tone: 'warn' | 'danger'; title: string; children: React.ReactNode }) {
  return (
    <div className={cx('mt-4 flex items-start gap-3 rounded-2xl p-4 text-[15px]', tone === 'danger' ? 'bg-miss-soft text-[oklch(42%_0.16_23)]' : 'bg-gold-soft text-gold-ink')}>
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </div>
  )
}

type Check = { ok: boolean | null; title: string; detail: string }

/** "Stellar mainnet", "Solana devnet"… from the API's chain and network. */
function chainLabel(t: TreasuryData) {
  const net = t.cluster.replace(/^stellar-/, '')
  return `${t.chain === 'solana' ? 'Solana' : 'Stellar'} ${net}`
}

/** Plain yes/no checks a finance admin should glance at daily. */
function healthChecks(t: TreasuryData): Check[] {
  const l = t.liquidity
  const sol = l.platformWallet?.sol ?? null
  const coin = l.platformWallet?.native ?? 'XLM'
  const min = coin === 'XLM' ? 5 : 0.05
  return [
    {
      ok: t.program ? t.program.matches : false,
      title: 'Escrow contract pays this treasury',
      detail: t.program ? (t.program.matches ? 'New challenges record this wallet and pay it when they settle.' : `The contract is set to ${short(t.program.treasury)}. New challenges will pay that wallet.`) : 'The contract isn’t set up yet.',
    },
    {
      ok: l.covered,
      title: 'Platform wallet covers the sponsor fees it holds',
      detail:
        l.covered === null
          ? 'Couldn’t read the platform wallet’s balance.'
          : `${usd(l.sponsorFeesHeld.amount, { cents: true })} held for ${l.sponsorFeesHeld.count} sponsorship${l.sponsorFeesHeld.count === 1 ? '' : 's'}; the wallet has ${usd(l.platformWallet?.usdc ?? 0, { cents: true })}.`,
    },
    {
      ok: sol === null ? null : sol >= min,
      title: 'Platform wallet can pay network fees',
      detail: sol === null ? `Couldn’t read the ${coin} balance.` : `${sol.toFixed(3)} ${coin}. Top it up below ${min} ${coin}, or escrows and settlements stop.`,
    },
    {
      ok: l.purchasesNeedingCheck === 0,
      title: 'Card payments all matched',
      detail:
        l.purchasesNeedingCheck === 0
          ? `${l.purchasesPending} checkout${l.purchasesPending === 1 ? '' : 's'} still open with Paystack.`
          : `${l.purchasesNeedingCheck} payment${l.purchasesNeedingCheck === 1 ? '' : 's'} didn’t match the purchase and weren’t credited. Check them in Paystack and refund or credit by hand.`,
    },
    {
      ok: t.program ? !t.program.paused : null,
      title: 'Program running',
      detail: t.program?.paused ? 'Paused: new challenges and joins are stopped. Claims and refunds still work.' : 'New challenges and joins are open.',
    },
  ]
}

/**
 * Where Stake-Sync's revenue goes (joining fees and the platform share of forfeits). The escrow
 * contract pays the treasury wallet directly when each challenge settles. View only: the wallet
 * belongs to the company, and nobody can move money from this app.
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
        intro="Where Stake-Sync’s USDC lives and whether everything adds up: the treasury wallet, the platform’s hot wallet and what it owes, and the contract’s settings."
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
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-2xl bg-white/10">
                  <Wallet size={20} />
                </span>
                <div>
                  <p className="text-sm text-white/70">Treasury wallet · {chainLabel(data)}</p>
                  {data.wallet ? (
                    <p className="mt-0.5 font-mono text-[15px] break-all">{data.wallet.address}</p>
                  ) : (
                    <p className="mt-0.5 font-semibold">Not set</p>
                  )}
                </div>
              </div>
              {data.wallet && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => copy(data.wallet!.address)}>
                    <Copy size={15} /> Copy
                  </Button>
                  <Button size="sm" variant="secondary" href={data.wallet.explorer}>
                    <ExternalLink size={15} /> Explorer
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-sm text-white/70">USDC in the treasury now</p>
                <p className="mt-1 font-display text-5xl font-bold tabular">{data.wallet?.usdc != null ? usd(data.wallet.usdc, { cents: true }) : '—'}</p>
                {data.wallet && data.wallet.usdc == null && <p className="mt-1 text-sm text-white/70">Balance unavailable: the wallet has no USDC account yet, or the network didn’t answer.</p>}
                {data.wallet && data.wallet.native !== undefined && (
                  <p className="mt-2 text-sm text-white/70">
                    <span className="font-semibold text-white tabular">{data.wallet.native != null ? data.wallet.native.toFixed(2) : '—'} {data.wallet.coin ?? 'XLM'}</span> for account reserves and fees
                  </p>
                )}
              </div>
              {data.program?.matches && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold">
                  <Check size={15} strokeWidth={3} className="text-[oklch(80%_0.14_158)]" /> The escrow contract pays this wallet
                </span>
              )}
            </div>
          </section>
          <WalletStatus t={data} />

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-surface p-4 text-[15px] text-slate">
            <Lock size={18} className="mt-0.5 shrink-0 text-ink" />
            <p>
              <span className="font-semibold text-ink">Nobody can move this money from the admin app.</span> The treasury is a company wallet (a multisig account is
              strongly recommended). Spending from it needs the wallet’s own signers, in their wallet app.
            </p>
          </div>

          <h2 className="mt-10 text-2xl font-bold">Paid to the treasury</h2>
          <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-3xl bg-surface lg:grid-cols-5">
            {[
              ['Revenue, all time', usd(data.totals.allTime, { cents: true }), `${data.totals.challenges} settled challenge${data.totals.challenges === 1 ? '' : 's'}`],
              ['Last 30 days', usd(data.totals.last30, { cents: true }), null],
              ['Joining fees', usd(data.totals.joinFees, { cents: true }), `${data.program?.joinPercent ?? data.fees.joinPercent}% on top of each stake`],
              ['Share of forfeits', usd(data.totals.forfeitShare, { cents: true }), `${data.program?.platformSharePercent ?? data.fees.platformSharePercent}% of forfeits and penalties`],
              ['Waiting in running challenges', usd(data.totals.heldInEscrow, { cents: true }), 'Joining fees held in escrow until settlement'],
            ].map(([k, v, note], i) => (
              <div key={k} className={cx('p-5', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line lg:border-t-0', i >= 1 && 'lg:border-l', i === 4 && 'col-span-2 lg:col-span-1')}>
                <dt className="text-sm text-slate">{k}</dt>
                <dd className="mt-1 font-display text-2xl font-bold tabular">{v}</dd>
                {note && <dd className="mt-1 text-xs text-slate">{note}</dd>}
              </div>
            ))}
          </dl>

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
              <h2 className="text-2xl font-bold">Platform hot wallet</h2>
              <p className="mt-1 text-sm text-slate">Pays network fees and holds organization sponsor fees until each challenge ends. Keep it lean: it signs automatically.</p>
              {data.liquidity.platformWallet ? (
                <>
                  <p className="mt-4 flex items-center gap-2 font-mono text-[13px] break-all">
                    {data.liquidity.platformWallet.address}
                    <button type="button" aria-label="Copy the platform wallet address" onClick={() => copy(data.liquidity.platformWallet!.address)} className="shrink-0 rounded-md p-1 text-slate hover:bg-ground hover:text-ink">
                      <Copy size={14} />
                    </button>
                    <a aria-label="Open the platform wallet in the explorer" href={data.liquidity.platformWallet.explorer} target="_blank" rel="noreferrer" className="shrink-0 rounded-md p-1 text-slate hover:bg-ground hover:text-ink">
                      <ExternalLink size={14} />
                    </a>
                  </p>
                  <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5">
                    <div>
                      <dt className="text-sm text-slate">USDC</dt>
                      <dd className="mt-0.5 font-display text-2xl font-bold tabular">{data.liquidity.platformWallet.usdc != null ? usd(data.liquidity.platformWallet.usdc, { cents: true }) : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-sm text-slate">{data.liquidity.platformWallet.native ?? 'XLM'} for fees</dt>
                      <dd className="mt-0.5 font-display text-2xl font-bold tabular">{data.liquidity.platformWallet.sol != null ? data.liquidity.platformWallet.sol.toFixed(3) : '—'}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-sm text-slate">Owed from it</dt>
                      <dd className="mt-0.5 font-display text-2xl font-bold tabular">{usd(data.liquidity.sponsorFeesHeld.amount, { cents: true })}</dd>
                      <dd className="text-xs text-slate">Sponsor fees: to the treasury when challenges end, or back to sponsors if cancelled.</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">No platform key is configured on the API, so escrows can’t be created or settled.</p>
              )}
            </div>
          </section>

          <section className="mt-10">
            <h2 className="text-2xl font-bold">Settled challenges</h2>
            <p className="mt-1 text-slate">What each challenge paid the treasury when it settled, read from the escrow contract.</p>
            {data.recent.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-surface px-4 py-10 text-center text-slate">Nothing yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
                {data.recent.map((c) => (
                  <li key={c.id} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-5 py-4 sm:grid-cols-[1fr_auto_auto]">
                    <div className="min-w-0">
                      <Link to={`/challenges?c=${c.id}`} className="font-semibold hover:underline">
                        {c.title}
                      </Link>
                      <p className="text-sm text-slate">
                        {c.settledAt ? `Settled ${shortDate(c.settledAt)}` : 'Settled'} · {c.finishers} finisher{c.finishers === 1 ? '' : 's'}
                      </p>
                    </div>
                    <p className="col-span-2 row-start-2 text-sm text-slate tabular sm:col-span-1 sm:col-start-2 sm:row-start-1">
                      {usd(c.joinFees, { cents: true })} fees + {usd(c.forfeitShare, { cents: true })} forfeits
                    </p>
                    <p className="text-right font-display text-lg font-semibold tabular sm:w-28">{usd(c.total, { cents: true })}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-10 rounded-3xl bg-surface p-5 sm:p-6">
            <h2 className="text-2xl font-bold">Changing the treasury</h2>
            <p className="mt-1 text-slate">
              This is deliberately not a button here. Each challenge records the treasury when it’s created and can only ever pay that wallet, so a change applies to new challenges;
              running ones still pay the old treasury. Keep the old wallet until they’ve all settled.
            </p>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-[15px] marker:font-semibold">
              <li>Create the new company wallet. A Stellar multisig account, so no single person can spend, is the safe choice. The contract admin key should be a multisig too.</li>
              <li>
                The contract admin wallet
                {data.program && (
                  <>
                    {' '}
                    (<span className="font-mono text-[13px]">{short(data.program.admin)}</span>)
                  </>
                )}{' '}
                signs the contract’s <code className="font-mono text-[13px]">update_config</code> with the new treasury address.
              </li>
              <li>
                Set <code className="font-mono text-[13px]">TREASURY_WALLET</code> in the API’s settings to the same address and restart the API.
              </li>
              <li>Check this page shows “The escrow contract pays this wallet”.</li>
            </ol>
            {data.program?.paused && (
              <p className="mt-4">
                <Tag tone="gold">Program paused</Tag> <span className="text-sm text-slate">New challenges and joins are stopped; claims and refunds still work.</span>
              </p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
