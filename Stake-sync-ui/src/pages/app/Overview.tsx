import { ArrowUpRight, Check, Clock, Hourglass, KeyRound, Plus, Scale, TrendingUp, Wallet as WalletIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../auth/context'
import { DayDot, Strikes } from '../../components/DayGrid'
import { AddMoneySheet } from '../../components/AddMoneySheet'
import { BuyCreditsSheet } from '../../components/BuyCreditsSheet'
import { CreditPill } from '../../components/CreditKind'
import { JoinCodeSheet } from '../../components/JoinCode'
import { Button, Panel, ProviderMark } from '../../components/ui'
import type { Challenge, Notice, Participation } from '../../data/types'
import { useMine, type MineItem } from '../../data/useMine'
import { RetryPanel } from '../../components/RetryPanel'
import { AppPageSkeleton } from '../../components/Skeleton'
import { useApiData } from '../../lib/useApiData'
import { useInbox } from '../../notifications/context'
import { cx, daysUntil, shortDate, cr, crNum, crShort, plural } from '../../lib/format'
import { gsap, useMotion } from '../../lib/gsap'
import { stakeLabel } from '../../lib/styles'
import { CreditKindTag } from '../../components/ChallengeItem'
import { useCountdown } from '../../lib/useCountdown'
import { useLedger } from '../../state/ledger-context'

/** Short weekday names for the last seven days, ending today. */
const lastSevenDays = () =>
  Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString('en-US', { weekday: 'short' }))

export function Overview() {
  const { session } = useAuth()
  const root = useRef<HTMLDivElement>(null)
  const first = session?.name.split(' ')[0] || 'there'
  const [code, setCode] = useState(false)
  // Read the clock once per visit, not on every render.
  const [today] = useState(() => {
    const now = new Date()
    const h = now.getHours()
    return { date: now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), greeting: h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
  })
  const { mine, error, refresh } = useMine()
  const items = mine?.active ?? []

  // One load moment: this week's tiles fill in, then the headline numbers count up.
  useMotion(() => {
    gsap.from('[data-week] .day-tile', { scale: 0.5, autoAlpha: 0, duration: 0.35, stagger: 0.025, ease: 'back.out(2)' })
    gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
      const target = Number(el.dataset.count)
      const digits = Number(el.dataset.digits ?? 0)
      const n = { v: 0 }
      gsap.to(n, {
        v: target,
        duration: 1.1,
        ease: 'power2.out',
        onUpdate: () => {
          el.textContent = (el.dataset.prefix ?? '') + n.v.toFixed(digits) + (el.dataset.suffix ?? '')
        },
      })
    })
  }, root)

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {/* The top bar drops the name on narrow phones, so it's said here. */}
          <p className="mb-3 font-display text-2xl font-bold min-[420px]:hidden">
            Stake-<span className="text-cobalt">Sync</span>
          </p>
          <p className="text-slate">{today.date}</p>
          <h1 className="mt-1 text-4xl font-bold sm:text-5xl">
            {today.greeting}, {first}
          </h1>
        </div>
        {/* Phones: the two main actions side by side, the code link full width under them. */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button variant="ghost" className="order-last col-span-2 sm:order-none" onClick={() => setCode(true)}>
            <KeyRound size={17} /> Join with a code
          </Button>
          <Button to="/explore" variant="secondary">
            Find a challenge
          </Button>
          <Button to="/create">
            <Plus size={18} /> Create
          </Button>
        </div>
      </header>

      {!mine ? (
        error ? <RetryPanel className="mt-8" onRetry={refresh} /> : <AppPageSkeleton />
      ) : (
        <>
          <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <Today items={items} />
            <Balance />
          </div>

          <Stats active={items.length} />

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <ThisWeek items={items} />
            <Activity />
          </div>
        </>
      )}

      <Recommended />
      {code && <JoinCodeSheet onClose={() => setCode(false)} />}
    </div>
  )
}

/* ------------------------------------------------------------------ Today */

/** Before day 1 there's nothing due and no deadline. */
const notStarted = (p: Participation) => p.today < 1 || !p.nextDeadline

function Today({ items }: { items: MineItem[] }) {
  const running = items.filter(({ p }) => !notStarted(p))
  const done = running.filter(({ p }) => p.days[p.today - 1]?.state === 'verified').length
  if (!items.length) {
    return (
      <Panel>
        <h2 className="text-2xl font-bold">Today</h2>
        <p className="mt-2 text-slate">You’re not in a challenge yet. Pick one and your daily checklist shows up here.</p>
        <Button to="/explore" className="mt-5">
          Find a challenge
        </Button>
      </Panel>
    )
  }
  return (
    <Panel flush>
      <div className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-7 sm:pt-7">
        <div>
          <h2 className="text-2xl font-bold">Today</h2>
          <p className="text-slate">
            {running.length ? `${done} of ${running.length} ${running.length === 1 ? 'challenge' : 'challenges'} done today` : 'Nothing due yet. Your challenges haven’t started.'}
          </p>
        </div>
        {running.length > 0 && <Ring value={done} total={running.length} />}
      </div>
      <ul className="mt-4 divide-y divide-line">
        {items.map(({ c, p }) => (
          <TodayRow key={c.id} p={p} c={c} />
        ))}
      </ul>
      <div className="border-t border-line px-5 py-3.5 sm:px-7">
        <Link to="/dashboard" className="text-[15px] font-semibold text-cobalt hover:underline">
          See all progress in My challenges
        </Link>
      </div>
    </Panel>
  )
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 22
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" role="img" aria-label={`${value} of ${total} done`}>
      <circle cx="28" cy="28" r={r} fill="none" strokeWidth="6" className="stroke-tile" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
        className="stroke-cobalt"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value / total)}
      />
    </svg>
  )
}

function TodayRow({ p, c }: { p: Participation; c: Challenge }) {
  const today = p.days[p.today - 1]?.state
  const left = useCountdown(p.nextDeadline)
  const count = c.mode === 'count'

  let status
  if (notStarted(p)) {
    const days = Math.max(1, daysUntil(c.startsAt))
    status = <span className="text-sm text-slate">{days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`}</span>
  } else if (count) {
    status = (
      <span className="text-sm text-slate tabular">
        {p.count} of {c.targetCount} {c.countUnit}
      </span>
    )
  } else if (today === 'verified') {
    status = (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt-deep">
        <Check size={16} strokeWidth={3} /> Verified
      </span>
    )
  } else {
    status = (
      <span className={cx('inline-flex items-center gap-1.5 text-sm font-semibold', left.urgent ? 'text-gold-ink' : 'text-slate')}>
        <Hourglass size={15} /> {left.label}
      </span>
    )
  }

  return (
    <li>
      <Link to={`/c/${c.id}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-ground sm:px-7">
        <span className="grid size-11 place-items-center rounded-xl bg-ground">
          <ProviderMark provider={c.providers[c.providers.length - 1]} size={20} />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold">{c.title}</span>
          <span className="block truncate text-sm text-slate">
            {p.today < 1 || !p.nextDeadline ? `Starts ${shortDate(c.startsAt)}` : count ? `Due ${shortDate(p.nextDeadline)}` : `Day ${p.today} of ${c.durationDays}`}
            {!count && today !== 'verified' && p.history[0] && `. ${p.history[0].detail}`}
          </span>
        </span>
        <span className="text-right">{status}</span>
      </Link>
    </li>
  )
}

/* ---------------------------------------------------------------- Balance */

function Balance() {
  const ledger = useLedger()
  const card = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState(false)
  const [buying, setBuying] = useState(false)

  const navigate = useNavigate()

  function claim() {
    // Each claim is a transaction the person's wallet signs; the wallet page lists them.
    navigate('/wallet#claims')
  }

  return (
    <div ref={card} className="relative overflow-hidden rounded-3xl bg-ink p-5 text-white sm:p-7">
      <span data-claim-flash aria-hidden className="pointer-events-none absolute top-6 left-6 size-24 rounded-full bg-calm opacity-0 blur-2xl" />
      <div className="relative">
        {!ledger.realMoney ? (
          <>
            <CreditPill kind="bought" dark />
            <div className="mt-2 font-display text-4xl font-bold tabular sm:text-5xl" data-credits>
              {cr(ledger.creditsBought)}
            </div>
            <div className="text-sm text-white/70">Yours to stake or withdraw{ledger.creditsLocked > 0 ? `. ${cr(ledger.creditsLocked)} more staked in challenges` : ''}</div>
            <WelcomeLine amount={ledger.creditsWelcome} />
            <div className="mt-6 grid grid-cols-2 gap-2">
              <Button variant="gold" to="/explore">
                Find a challenge
              </Button>
              <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setAdding(true)}>
                Buy credits
              </Button>
            </div>
            {adding && <BuyCreditsSheet onClose={() => setAdding(false)} />}
          </>
        ) : (
          <>
        {/* Bought credits lead (what members top up and can withdraw); the USDC wallet is a separate line. */}
        <CreditPill kind="bought" dark />
        <div className="mt-2 font-display text-4xl font-bold tabular sm:text-5xl" data-credits>
          {cr(ledger.creditsBought)}
        </div>
        <div className="text-sm text-white/70">
          Yours to stake or withdraw{ledger.held > 0 && ledger.heldUntil ? `. ${cr(ledger.held)} withdrawable from ${new Date(ledger.heldUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <WelcomeLine amount={ledger.creditsWelcome} inline />
          <Link to="/wallet" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/80 hover:bg-white/15" data-available>
            <WalletIcon size={13} aria-hidden /> USDC wallet {crShort(ledger.available)}
          </Link>
        </div>
        {buying && <BuyCreditsSheet onClose={() => setBuying(false)} />}

        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
          <div>
            <dt className="text-sm text-white/70">In USDC challenges</dt>
            <dd className="font-display text-xl font-semibold tabular">{cr(ledger.locked)}</dd>
          </div>
          <div>
            <dt className="text-sm text-white/70">Ready to claim</dt>
            <dd className={cx('font-display text-xl font-semibold tabular', ledger.claimable > 0 && 'text-gold')}>
              {cr(ledger.claimable)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="gold" onClick={() => setBuying(true)}>
            Buy credits
          </Button>
          <Button variant="ghost" className="text-white ring-1 ring-white/10 hover:bg-white/10" onClick={() => setAdding(true)}>
            Add USDC
          </Button>
          {ledger.claimable > 0 && (
            <Button variant="secondary" className="col-span-2" onClick={claim}>
              Claim {cr(ledger.claimable)}
            </Button>
          )}
        </div>
        {adding && <AddMoneySheet onClose={() => setAdding(false)} />}
          </>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Stats */

function Stats({ active }: { active: number }) {
  const { session } = useAuth()
  const ledger = useLedger()
  const me = useApiData<{ score: number; entered: number; completed: number; completionRate: number | null }>(
    session?.username ? `/users/${encodeURIComponent(session.username)}` : null,
  ).data
  const score = me?.score ?? 0
  const rate = me?.completionRate ?? 0
  const items = [
    { label: 'Commitment score', count: score, digits: 0, text: String(score), sub: me?.entered ? 'Grows as you finish challenges' : 'Finish a challenge to start building it', up: false },
    { label: 'Completion rate', count: rate, digits: 1, suffix: '%', text: me?.completionRate === null ? '—' : `${rate.toFixed(1)}%`, sub: `${me?.completed ?? 0} of ${plural(me?.entered ?? 0, 'challenge')}` },
    { label: 'Active challenges', count: active, digits: 0, text: String(active), sub: `${cr(ledger.locked + ledger.creditsLocked)} staked` },
    // Bought-credit winnings lead: they're real and can be withdrawn. Welcome winnings are play money.
    {
      label: 'Rewards earned',
      count: ledger.lifetimeRewards - ledger.rewardsWelcome,
      digits: 2,
      suffix: ' credits',
      text: cr(ledger.lifetimeRewards - ledger.rewardsWelcome),
      sub: ledger.rewardsWelcome > 0 ? `Lifetime, withdrawable. Plus ${crNum(ledger.rewardsWelcome, 'welcome')} welcome credits` : 'Lifetime, withdrawable',
    },
  ]
  return (
    <dl className="mt-5 grid grid-cols-[repeat(2,minmax(0,1fr))] overflow-hidden rounded-3xl bg-surface lg:grid-cols-[repeat(4,minmax(0,1fr))]">
      {items.map((s, i) => (
        <div
          key={s.label}
          className={cx('min-w-0 p-4 sm:p-6', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line lg:border-t-0', i === 2 && 'lg:border-l')}
        >
          <dt className="text-sm text-slate">{s.label}</dt>
          <dd className="mt-1 font-display text-2xl font-bold break-words tabular sm:text-3xl">
            <span data-count={s.count} data-digits={s.digits} data-suffix={s.suffix}>
              {s.text}
            </span>
          </dd>
          <dd className={cx('mt-0.5 inline-flex items-center gap-1 text-sm', s.up ? 'text-calm' : 'text-slate')}>
            {s.up && <TrendingUp size={14} />}
            {s.sub}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/* -------------------------------------------------------------- This week */

function ThisWeek({ items }: { items: MineItem[] }) {
  const [days] = useState(lastSevenDays)
  const rows = items.map(({ c, p }) => {
    const start = Math.max(0, p.today - 7)
    const week = p.days.slice(start, p.today)
    const pad = Array.from({ length: 7 - week.length }, (_, i) => ({ day: -i, state: 'upcoming' as const }))
    return { c, p, week: [...pad, ...week] }
  })
  const verified = rows.reduce((n, r) => n + r.week.filter((d) => d.state === 'verified').length, 0)

  return (
    <Panel>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-2xl font-bold">This week</h2>
        <span className="text-sm text-slate tabular">{plural(verified, 'day')} verified</span>
      </div>
      {/* Phones: each challenge's name on its own line, its seven days in a row under it, so it always fits. */}
      <div data-week className="mt-6" role="table" aria-label="Your last seven days">
        <div role="row" className="grid grid-cols-7 gap-1 sm:grid-cols-[10rem_repeat(7,minmax(0,1fr))] sm:gap-2">
          <span role="columnheader" className="sr-only sm:not-sr-only">
            <span className="sr-only">Challenge</span>
          </span>
          {days.map((d, i) => (
            <span role="columnheader" key={d} className={cx('pb-1 text-center text-xs sm:text-sm', i === 6 ? 'font-semibold text-ink' : 'text-slate')}>
              {d}
            </span>
          ))}
        </div>
        {rows.map(({ c, p, week }) => (
          <div role="row" key={c.id} className="mt-3 grid grid-cols-7 items-center gap-1 sm:mt-2 sm:grid-cols-[10rem_repeat(7,minmax(0,1fr))] sm:gap-2">
            <span role="rowheader" className="col-span-7 mb-1 flex min-w-0 items-center gap-2 text-sm font-medium sm:col-span-1 sm:mb-0 sm:block sm:pr-3 sm:text-[15px]">
              <span className="truncate sm:line-clamp-1 sm:block">{c.title}</span>
              <Strikes total={c.freeStrikes} used={p.strikesUsed} size={12} className="shrink-0 sm:mt-0.5" />
            </span>
            {week.map((d, i) => (
              <span role="cell" key={i} className="flex justify-center">
                <DayDot
                  state={d.state}
                  today={i === 6}
                  label={d.day > 0 ? `Day ${d.day}` : 'Before the challenge'}
                  className="day-tile size-7 sm:size-10"
                />
              </span>
            ))}
          </div>
        ))}
      </div>
    </Panel>
  )
}

/* --------------------------------------------------------------- Activity */


const KIND_ICON: Partial<Record<Notice['kind'], { icon: typeof Check; tone: string }>> = {
  verified: { icon: Check, tone: 'bg-cobalt-soft text-cobalt-deep' },
  completed: { icon: Check, tone: 'bg-calm-soft text-calm' },
  leaderboard: { icon: TrendingUp, tone: 'bg-calm-soft text-calm' },
  dispute: { icon: Scale, tone: 'bg-gold-soft text-gold-ink' },
  reward: { icon: TrendingUp, tone: 'bg-gold-soft text-gold-ink' },
}

function ago(iso: string) {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000))
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`
}

function Activity() {
  const inbox = useInbox()
  // The latest notifications are the activity.
  const list = inbox.items.slice(0, 4).map((n) => ({ id: n.id, ...(KIND_ICON[n.kind] ?? { icon: Clock, tone: 'bg-tile text-slate' }), text: n.title, at: ago(n.at) }))
  return (
    <Panel>
      <h2 className="text-2xl font-bold">Activity</h2>
      {list.length === 0 && <p className="mt-4 text-slate">Verified days, rank changes and rewards show up here.</p>}
      <ul className="mt-5 space-y-4">
        {list.map((a) => (
          <li key={a.id} className="flex items-start gap-3">
            <span className={cx('grid size-9 shrink-0 place-items-center rounded-xl', a.tone)}>
              <a.icon size={16} strokeWidth={2.5} />
            </span>
            <span className="flex-1 pt-1 text-[15px]">{a.text}</span>
            <span className="pt-1.5 text-xs text-slate tabular">{a.at}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

/* ------------------------------------------------------------ Recommended */

function Recommended() {
  const picks =
    useApiData<Challenge[], { items: Challenge[] }>('/challenges?status=open&sort=trending&limit=3', (r) => r.items).data ?? []
  if (!picks.length) return null
  return (
    <section className="mt-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Recommended for you</h2>
          <p className="text-slate">Popular challenges you can still join</p>
        </div>
        <Link to="/explore" className="hidden text-[15px] font-semibold text-cobalt hover:underline sm:block">
          Explore all
        </Link>
      </div>
      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-3">
        {picks.map((c) => (
          <Link
            key={c.id}
            to={`/c/${c.id}`}
            className="group flex flex-col rounded-3xl bg-surface p-5 ring-1 ring-line transition-shadow hover:shadow-(--shadow-lift)"
          >
            <div className="flex items-center justify-between text-sm text-slate">
              <span className="inline-flex items-center gap-1.5">
                {c.providers.map((p) => (
                  <ProviderMark key={p} provider={p} size={14} />
                ))}
                {c.category}
                <CreditKindTag c={c} />
              </span>
              <ArrowUpRight size={18} className="text-slate transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
            <h3 className="mt-3 text-xl font-semibold group-hover:text-cobalt">{c.title}</h3>
            <p className="mt-1 flex-1 text-[15px] text-slate">{c.summary}</p>
            <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-slate">Stake</dt>
                <dd className="font-display text-base font-semibold tabular">{stakeLabel(c, { amountOnly: true })}</dd>
              </div>
              <div>
                <dt className="text-slate">Pool</dt>
                <dd className="font-display text-base font-semibold text-gold-ink tabular">{c.sponsorPool ? cr(c.sponsorPool) : '–'}</dd>
              </div>
              <div>
                <dt className="text-slate">Length</dt>
                <dd className="font-display text-base font-semibold tabular">{c.durationDays}d</dd>
              </div>
            </dl>
          </Link>
        ))}
      </div>
    </section>
  )
}

/** Welcome credits stay in the background: a small line under the bought balance. */
function WelcomeLine({ amount, inline }: { amount: number; inline?: boolean }) {
  if (amount <= 0) return null
  return <CreditPill kind="welcome" amount={amount} dark className={inline ? undefined : 'mt-3'} />
}
