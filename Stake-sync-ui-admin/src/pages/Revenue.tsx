import { ArrowUpRight, CreditCard, Gift, Landmark } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '../components/Sheet'
import { Bone } from '../components/Skeleton'
import { Button, PageHeader } from '../components/ui'
import type { Revenue as RevenueData, RevenueActivity } from '../data/revenue'
import { cx, money, shortDate } from '../lib/format'
import { useAdminData } from '../lib/useAdminData'
import { usePaged } from '../lib/usePaged'
import { useToast } from '../toast/context'

/** One unit at a time: bought credits, welcome credits or a card currency. Different money, never summed. */
type Unit = string

interface Series {
  key: string
  label: string
  swatch: string
  values: number[]
}

/** Up to three series per chart. Cobalt / gold / calm read apart for common colour-vision types; a table view is always offered. */
const SWATCHES = ['bg-cobalt', 'bg-gold', 'bg-calm', 'bg-slate', 'bg-ink', 'bg-miss', 'bg-cobalt-soft']

const UNIT_META: Record<string, { title: string; short: string; icon: typeof Landmark; blurb: string }> = {
  bought: {
    title: 'Bought credits',
    short: 'Bought',
    icon: Landmark,
    blurb: 'Fees and forfeits kept by bought-credit challenges, plus withdrawal fees. Bought credits are backed by money already received (card or Stellar USDC), so this is real income.',
  },
  welcome: {
    title: 'Welcome credits',
    short: 'Welcome',
    icon: Gift,
    blurb: 'Fees and forfeits kept by welcome-credit challenges. Welcome credits are free play money, so this is not income. It shows how the free side is used.',
  },
}
// Naira (or another currency) members paid on Paystack for bought credits. Real money, but not income:
// members can withdraw those credits. What the platform earns from them is under Bought credits.
const unitMeta = (u: Unit) =>
  UNIT_META[u] ?? {
    title: `Credit sales (${u})`,
    short: u,
    icon: CreditCard,
    blurb: 'Real money members paid on Paystack (card, bank transfer or USSD) for bought credits. It isn’t income: members can withdraw those credits. Paystack holds it until it settles to the company bank account. What Stake-Sync earns from them is under Bought credits.',
  }

/** One series per stream of this unit, read from each month's values by the stream's key. */
function seriesFor(unit: Unit, data: RevenueData): Series[] {
  return data.streams
    .filter((s) => s.unit === unit)
    .map((s, i) => ({ key: s.key, label: s.label, swatch: SWATCHES[i % SWATCHES.length], values: data.monthly.map((m) => m.values[s.key] ?? 0) }))
}

function niceStep(raw: number) {
  if (raw <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(raw))
  const n = raw / mag
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag
}

function StackedBars({ months, series, unit }: { months: string[]; series: Series[]; unit: Unit }) {
  const [hover, setHover] = useState<number | null>(null)
  const totals = months.map((_, i) => series.reduce((s, x) => s + x.values[i], 0))
  const step = niceStep(Math.max(...totals) / 3)
  const top = Math.max(step * 3, step)
  return (
    <div>
      <div className="relative h-64 pl-16">
        {[3, 2, 1].map((k) => (
          <div key={k} className="absolute right-0 left-16 border-t border-line" style={{ bottom: `${((step * k) / top) * 100}%` }}>
            <span className="absolute -top-2.5 -left-16 w-14 text-right text-xs text-slate tabular">{money(step * k, unit, { compact: true })}</span>
          </div>
        ))}
        <div className="absolute right-0 bottom-0 left-16 border-t border-ink/30" />
        <ol className="relative flex h-full items-end gap-1.5 sm:gap-3">
          {months.map((m, i) => (
            <li key={m} className="relative flex h-full flex-1 items-end">
              <button
                type="button"
                aria-label={`${m}: ${money(totals[i], unit)}. ${series.map((s) => `${s.label} ${money(s.values[i], unit)}`).join(', ')}`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className="flex h-full w-full flex-col-reverse justify-start gap-[2px] rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt"
              >
                {series.map((s, si) => {
                  const v = s.values[i]
                  if (v <= 0) return null
                  const isTop = series.slice(si + 1).every((x) => x.values[i] <= 0)
                  return (
                    <span
                      key={s.key}
                      className={cx('block w-full transition-opacity', s.swatch, isTop && 'rounded-t-[4px]', hover !== null && hover !== i && 'opacity-40')}
                      style={{ height: `${(v / top) * 100}%` }}
                    />
                  )
                })}
              </button>
              {hover === i && (
                <div
                  role="tooltip"
                  className={cx(
                    'pointer-events-none absolute bottom-full z-10 mb-2 w-56 rounded-xl bg-ink p-3 text-sm text-white shadow-lg',
                    i < 3 ? 'left-0' : i > months.length - 4 ? 'right-0' : 'left-1/2 -translate-x-1/2',
                  )}
                >
                  <p className="font-semibold">{m}</p>
                  {series.map((s) => (
                    <p key={s.key} className="mt-1 flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-white/70">
                        <span className={cx('size-2.5 rounded-sm', s.swatch)} />
                        {s.label}
                      </span>
                      <span className="tabular">{money(s.values[i], unit)}</span>
                    </p>
                  ))}
                  {series.length > 1 && (
                    <p className="mt-1.5 flex justify-between border-t border-white/10 pt-1.5 font-semibold">
                      <span>Total</span>
                      <span className="tabular">{money(totals[i], unit)}</span>
                    </p>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
      <ol className="mt-2 flex gap-1.5 pl-16 sm:gap-3" aria-hidden>
        {months.map((m, i) => (
          <li key={m} className="flex min-w-0 flex-1 justify-center text-xs whitespace-nowrap text-slate">
            <span className={cx(i % 2 === 1 && 'max-sm:invisible')}>{m.split(' ')[0]}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function RevenueSkeleton() {
  return (
    <div role="status" aria-label="Loading revenue">
      <div className="grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Bone key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
      <Bone className="mt-6 h-80 rounded-3xl" />
      <Bone className="mt-6 h-64 rounded-3xl" />
    </div>
  )
}

/**
 * Everything Stake-Sync earns, stream by stream: fees on every stake, the platform's share of what
 * people forfeit, organization sponsor fees, card sales of credits, and what credit challenges keep.
 * Each currency stays on its own. View only.
 */
export function Revenue() {
  const { data, error, refresh } = useAdminData<RevenueData>('/admin/revenue', 'revenue')
  const toast = useToast()
  const [unit, setUnit] = useState<Unit>('bought')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [filter, setFilter] = useState<Unit | 'all'>('all')
  const feed = usePaged<RevenueActivity>(`/admin/revenue/activity${filter === 'all' ? '' : `?unit=${encodeURIComponent(filter)}`}`)
  const [open, setOpen] = useState<RevenueActivity | null>(null)

  useEffect(() => {
    if (error) toast({ tone: 'error', title: 'Couldn’t load revenue', body: error, action: { label: 'Try again', onClick: refresh }, inbox: false })
  }, [error, refresh, toast])

  const months = useMemo(() => data?.monthly.map((m) => m.month) ?? [], [data])
  const series = useMemo(() => (data ? seriesFor(unit, data) : []), [data, unit])
  const streams = data?.streams.filter((s) => s.unit === unit) ?? []
  const unitTotal = streams.reduce((s, x) => s + x.allTime, 0)
  const empty = series.every((s) => s.values.every((v) => v === 0))

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Revenue"
        intro="Everything Stake-Sync earns, split by bought and welcome credits: the 2% joining fee, the platform’s share of forfeits, and sponsor, early-leave, freeze and withdrawal fees. Card sales of credits are shown on their own."
        actions={
          <Button variant="secondary" to="/treasury">
            Treasury <ArrowUpRight size={15} />
          </Button>
        }
      />
      {!data ? (
        error ? (
          <div className="rounded-3xl bg-surface px-5 py-12 text-center">
            <p className="font-semibold">Revenue didn’t load</p>
            <Button variant="secondary" className="mt-4" onClick={refresh}>
              Try again
            </Button>
          </div>
        ) : (
          <RevenueSkeleton />
        )
      ) : (
        <>
          {/* One card per currency. Picking one drives everything below it. */}
          <div role="radiogroup" aria-label="Currency" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.totals.map((t) => {
              const meta = unitMeta(t.unit)
              const Icon = meta.icon
              const on = unit === t.unit
              return (
                <button
                  key={t.unit}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setUnit(t.unit)}
                  className={cx(
                    'rounded-3xl p-6 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt',
                    on ? 'bg-ink text-white' : 'bg-surface ring-1 ring-line hover:ring-ink/30',
                  )}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className={cx('grid size-8 place-items-center rounded-xl', on ? 'bg-white/10' : 'bg-ground')}>
                        <Icon size={16} />
                      </span>
                      {meta.title}
                    </span>
                    <span className={cx('text-xs font-semibold', on ? 'text-white/70' : 'text-slate')}>{UNIT_META[t.unit] ? 'credits' : t.unit}</span>
                  </div>
                  <p className="mt-5 font-display text-4xl font-bold tabular">{money(t.allTime, t.unit)}</p>
                  <p className={cx('mt-1 text-sm', on ? 'text-white/70' : 'text-slate')}>
                    All time · <span className="font-semibold tabular">{money(t.last30, t.unit)}</span> in the last 30 days
                  </p>
                </button>
              )
            })}
          </div>
          <p className="mt-3 text-sm text-slate">{unitMeta(unit).blurb}</p>

          <section className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-bold">By month</h2>
                <div className="flex rounded-xl bg-ground p-1 text-sm font-semibold" role="group" aria-label="Show as">
                  {(['chart', 'table'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={view === v}
                      onClick={() => setView(v)}
                      className={cx('rounded-lg px-3 py-1.5 capitalize', view === v ? 'bg-surface shadow-sm ring-1 ring-line' : 'text-slate hover:text-ink')}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              {!empty && series.length > 1 && (
                <ul className="mt-3 flex flex-wrap gap-4 text-sm">
                  {series.map((s) => (
                    <li key={s.key} className="flex items-center gap-2">
                      <span className={cx('size-3 rounded-sm', s.swatch)} />
                      {s.label}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-6">
                {empty ? (
                  <p className="rounded-2xl bg-ground px-4 py-14 text-center text-slate">Nothing earned in {unitMeta(unit).title.toLowerCase()} in the last 12 months yet.</p>
                ) : view === 'chart' ? (
                  <StackedBars months={months} series={series} unit={unit} />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[30rem] text-sm">
                      <thead>
                        <tr className="border-b border-line text-left text-slate">
                          <th className="py-2 font-semibold">Month</th>
                          {series.map((s) => (
                            <th key={s.key} className="py-2 text-right font-semibold">
                              {s.label}
                            </th>
                          ))}
                          {series.length > 1 && <th className="py-2 text-right font-semibold">Total</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {months.map((m, i) => (
                          <tr key={m} className="border-b border-line">
                            <td className="py-2">{m}</td>
                            {series.map((s) => (
                              <td key={s.key} className="py-2 text-right tabular">
                                {money(s.values[i], unit)}
                              </td>
                            ))}
                            {series.length > 1 && <td className="py-2 text-right font-semibold tabular">{money(series.reduce((n, s) => n + s.values[i], 0), unit)}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-surface p-5 sm:p-6">
              <h2 className="text-2xl font-bold">Where it comes from</h2>
              <ul className="mt-4 space-y-5">
                {streams.map((s, i) => {
                  const share = unitTotal > 0 ? (s.allTime / unitTotal) * 100 : 0
                  return (
                    <li key={s.key}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className={cx('size-2.5 rounded-sm', SWATCHES[i % SWATCHES.length])} />
                          {s.label}
                        </span>
                        <span className="font-display text-lg font-semibold tabular">{money(s.allTime, s.unit)}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ground" aria-hidden>
                        <div className={cx('h-full rounded-full', SWATCHES[i % SWATCHES.length])} style={{ width: `${share}%` }} />
                      </div>
                      <p className="mt-1.5 flex justify-between gap-3 text-xs text-slate">
                        <span>{s.note}</span>
                        <span className="shrink-0 tabular">{money(s.last30, s.unit)} / 30d</span>
                      </p>
                    </li>
                  )
                })}
              </ul>
            </div>
          </section>

          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold">Latest</h2>
                <p className="mt-1 text-slate">Joining fees, settlements, withdrawal fees and card purchases, newest first.</p>
              </div>
              <div className="flex flex-wrap rounded-xl bg-ground p-1 text-sm font-semibold" role="group" aria-label="Filter by currency">
                {(['all', ...data.totals.map((t) => t.unit)] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={filter === u}
                    onClick={() => setFilter(u)}
                    className={cx('rounded-lg px-3 py-1.5', filter === u ? 'bg-surface shadow-sm ring-1 ring-line' : 'text-slate hover:text-ink')}
                  >
                    {u === 'all' ? 'All' : unitMeta(u).short}
                  </button>
                ))}
              </div>
            </div>
            {!feed.items ? (
              feed.error ? (
                <div className="mt-4 rounded-3xl bg-surface px-4 py-12 text-center">
                  <p className="font-semibold">Latest didn’t load</p>
                  <Button variant="secondary" className="mt-4" onClick={feed.refresh}>
                    Try again
                  </Button>
                </div>
              ) : (
                <FeedSkeleton />
              )
            ) : feed.items.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-surface px-4 py-12 text-center text-slate">Nothing here yet.</p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
                  {feed.items.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => setOpen(r)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-6 px-5 py-4 text-left transition-colors hover:bg-ground/60">
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{r.title}</span>
                          <span className="block text-sm text-slate">
                            {r.kind} · {shortDate(r.at)}
                            <span className="ml-2 font-semibold text-cobalt">View details</span>
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="font-display text-lg font-semibold tabular">{money(r.amount, r.unit)}</span>
                          <span className="block text-xs text-slate">{UNIT_META[r.unit] ? `${unitMeta(r.unit).short} credits` : r.unit}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {feed.hasMore && (
                  <div className="mt-4 flex justify-center">
                    <Button variant="secondary" busy={feed.loadingMore} onClick={feed.loadMore}>
                      Show more
                    </Button>
                  </div>
                )}
                {feed.error && feed.items.length > 0 && <p className="mt-3 text-center text-sm text-miss">Couldn’t load more. Try again.</p>}
              </>
            )}
          </section>
        </>
      )}
      {open && <ActivitySheet item={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function FeedSkeleton() {
  return (
    <div role="status" aria-busy="true" className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
      <span className="sr-only">Loading latest</span>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-6 px-5 py-4">
          <span className="space-y-2">
            <Bone className="h-4 w-64 max-w-full" />
            <Bone className="h-3 w-40" />
          </span>
          <span className="flex flex-col items-end gap-2">
            <Bone className="h-5 w-24" />
            <Bone className="h-3 w-20" />
          </span>
        </div>
      ))}
    </div>
  )
}

const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : null

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-2.5 text-[15px]">
      <dt className="text-slate">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

/** Everything known about one "Latest" row. */
function ActivitySheet({ item, onClose }: { item: RevenueActivity; onClose: () => void }) {
  const d = item.details
  const who = 'member' in d && d.member ? `${d.member.name} (@${d.member.handle})` : null
  const credits = (n: number | null | undefined) => (n === null || n === undefined ? null : `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} credits`)
  return (
    <Sheet title={item.kind} onClose={onClose}>
      <p className="font-display text-3xl font-semibold tabular">{money(item.amount, item.unit)}</p>
      <p className="mt-1 text-sm text-slate">
        {UNIT_META[item.unit] ? `${unitMeta(item.unit).title}` : `Paid in ${item.unit}`} · {when(item.at)}
      </p>
      <dl className="mt-4 divide-y divide-line">
        <DetailRow label="Member">{who}</DetailRow>
        {(d.source === 'join' || d.source === 'settle') && (
          <DetailRow label="Challenge">
            {d.challenge && (
              <Link to={d.challenge.href} className="text-cobalt hover:underline" onClick={onClose}>
                {d.challenge.title}
              </Link>
            )}
          </DetailRow>
        )}
        {d.source === 'join' && (
          <>
            <DetailRow label="Stake">{credits(d.stake)}</DetailRow>
            <DetailRow label="Joining fee">{credits(item.amount)}</DetailRow>
            <DetailRow label="Status in challenge">{d.participantStatus}</DetailRow>
            <DetailRow label="Ledger reference">{d.ref && <span className="font-mono text-[13px]">{d.ref}</span>}</DetailRow>
          </>
        )}
        {d.source === 'settle' && (
          <>
            <DetailRow label="Settled">{when(d.settledAt)}</DetailRow>
            <DetailRow label="Participants">{d.participants}</DetailRow>
            <DetailRow label="Completed">{d.completed}</DetailRow>
            <DetailRow label="Total staked">{credits(d.staked)}</DetailRow>
            <DetailRow label="Platform kept">{credits(item.amount)}</DetailRow>
          </>
        )}
        {d.source === 'withdrawal' && (
          <>
            <DetailRow label="Withdrew">{credits(d.credits)}</DetailRow>
            <DetailRow label="Fee kept">{credits(d.fee)}</DetailRow>
            <DetailRow label="Sent">{d.payout !== null && d.currency ? money(d.payout, d.currency) : null}</DetailRow>
            <DetailRow label="Rate">{d.rate && d.currency === 'NGN' ? `₦${d.rate} per credit` : null}</DetailRow>
            <DetailRow label="To">{d.to}</DetailRow>
            <DetailRow label="Payout reference">{d.payoutRef && <span className="font-mono text-[13px]">{d.payoutRef}</span>}</DetailRow>
            <DetailRow label="Requested">{when(d.requested)}</DetailRow>
            <DetailRow label="Paid">{when(d.paidAt)}</DetailRow>
          </>
        )}
        {d.source === 'purchase' && (
          <>
            <DetailRow label="Credits bought">{credits(d.credits)}</DetailRow>
            <DetailRow label="Charged">{d.charged !== null && d.currency ? money(d.charged, d.currency) : null}</DetailRow>
            <DetailRow label="Received">{d.paid !== null && d.currency ? money(d.paid, d.currency) : null}</DetailRow>
            <DetailRow label="Paystack reference">{d.reference && <span className="font-mono text-[13px]">{d.reference}</span>}</DetailRow>
            <DetailRow label="Started">{when(d.started)}</DetailRow>
            <DetailRow label="Paid">{when(d.paidAt)}</DetailRow>
          </>
        )}
      </dl>
    </Sheet>
  )
}
