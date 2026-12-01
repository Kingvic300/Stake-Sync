import { ArrowDown, ArrowUp, Crown, Info, Minus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Tabs } from '../../components/Tabs'
import { Avatar, PageHeader } from '../../components/ui'
import { categories } from '../../data/categories'
import type { OrgRank, PersonRank } from '../../data/types'
import { useAuth } from '../../auth/context'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import { useApiData } from '../../lib/useApiData'
import { useMyOrgs } from '../../lib/useMyOrgs'
import type { Category } from '../../data/types'
import { cx, cr } from '../../lib/format'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
import { Select } from '../../components/Select'

type Tab = 'people' | 'orgs'
type Period = 'month' | 'all'

function Change({ n }: { n: number }) {
  if (n === 0)
    return (
      <span className="inline-flex w-9 items-center text-slate" aria-label="No change">
        <Minus size={14} />
      </span>
    )
  const up = n > 0
  return (
    <span className={cx('inline-flex w-9 items-center gap-0.5 text-xs font-semibold tabular', up ? 'text-calm' : 'text-miss')} aria-label={`${up ? 'Up' : 'Down'} ${Math.abs(n)}`}>
      {up ? <ArrowUp size={13} strokeWidth={3} /> : <ArrowDown size={13} strokeWidth={3} />}
      {Math.abs(n)}
    </span>
  )
}

export function Leaderboard() {
  const [tab, setTab] = useState<Tab>('people')
  const [period, setPeriod] = useState<Period>('month')
  const [cat, setCat] = useState<Category | 'all'>('all')
  const root = useRef<HTMLDivElement>(null)

  // Ranked live, every day, by verified days in the last 30 days. "All time" ranks by challenges completed.
  const people = useApiData<PersonRank[]>('/leaderboards/people')
  const orgs = useApiData<OrgRank[]>('/leaderboards/orgs')
  const board = people.data ?? []
  const ranked: PersonRank[] = (period === 'all' ? [...board].sort((a, b) => b.completed - a.completed) : board).filter(
    (r) => cat === 'all' || r.top === cat,
  )

  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from('[data-podium] > *', { y: 24, autoAlpha: 0, duration: 0.55, stagger: 0.08, ease: 'power3.out', clearProps: 'all' })
      gsap.from('[data-rows] > *', { y: 10, autoAlpha: 0, duration: 0.35, stagger: 0.03, ease: 'power2.out', clearProps: 'all', delay: 0.15 })
      gsap.utils.toArray<HTMLElement>('[data-score]').forEach((el) => {
        const target = Number(el.dataset.score)
        const n = { v: target * 0.85 }
        gsap.to(n, { v: target, duration: 1, ease: 'power2.out', onUpdate: () => void (el.textContent = String(Math.round(n.v))) })
      })
    },
    { scope: root, dependencies: [tab, period, cat], revertOnUpdate: true },
  )

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <PageHeader title="Leaderboard" intro="Ranked by verified follow-through. How much anyone stakes never counts." />

      <Tabs
        label="Leaderboard"
        tabs={[
          { id: 'people', label: 'People' },
          { id: 'orgs', label: 'Organizations' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl bg-surface p-1" role="group" aria-label="Time period">
          {(
            [
              ['month', 'Last 30 days'],
              ['all', 'All time'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={period === k}
              onClick={() => setPeriod(k)}
              className={cx('h-9 rounded-lg px-4 text-sm font-semibold transition-colors', period === k ? 'bg-ink text-white' : 'text-slate hover:text-ink')}
            >
              {l}
            </button>
          ))}
        </div>
        {tab === 'people' && (
          <label className="flex items-center gap-2 text-sm">
            <span className="text-slate">Category</span>
            <Select
              look="compact"
              label="Category"
              value={cat}
              onChange={setCat}
              className="h-10 min-w-44"
              options={[{ value: 'all' as const, label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))]}
            />
          </label>
        )}
      </div>

      {(tab === 'people' ? people : orgs).data === null ? (
        (tab === 'people' ? people : orgs).error ? (
          <RetryPanel className="mt-6" onRetry={(tab === 'people' ? people : orgs).refresh} />
        ) : (
          <PanelSkeleton className="mt-6" rows={6} />
        )
      ) : tab === 'people' ? (
        ranked.length ? <People rows={ranked} /> : <p className="mt-6 rounded-3xl bg-surface px-6 py-12 text-center text-slate">People appear here as soon as they verify their first day.</p>
      ) : (
        <Orgs rows={orgs.data ?? []} />
      )}

      <aside className="mt-10 flex items-start gap-3 rounded-3xl bg-surface p-5 sm:p-6">
        <Info size={20} className="mt-0.5 shrink-0 text-cobalt" />
        <div className="text-[15px]">
          <h2 className="font-sans font-semibold">How rankings work</h2>
          <p className="mt-1 text-slate">
            People are ranked every day by how many days they verified in the last 30, then by consistency and streak, so
            you climb as you show up, not only when a challenge ends. Commitment score breaks ties. Organizations are ranked by the share of members who complete what they start.
            Stake size, rewards and sponsorship don’t affect either.
          </p>
        </div>
      </aside>
    </div>
  )
}

// Medal steps, in rank order. Dark text on every step in both themes. Steps are short: the cards carry the detail.
const STEPS = [
  { place: '1st', step: 'h-24 sm:h-28', fill: 'bg-[oklch(78%_0.15_82)]', ring: 'ring-[oklch(78%_0.16_80)]', avatar: 72 },
  { place: '2nd', step: 'h-16 sm:h-20', fill: 'bg-[oklch(84%_0.013_265)]', ring: 'ring-[oklch(82%_0.012_265)]', avatar: 56 },
  { place: '3rd', step: 'h-12 sm:h-16', fill: 'bg-[oklch(71%_0.1_55)]', ring: 'ring-[oklch(72%_0.1_55)]', avatar: 56 },
]
const STEP_TEXT = 'text-[oklch(21.3%_0.028_274.5)]'

/** Top three on a podium: 2nd, 1st, 3rd, with open spots until three people have shown up. */
function Podium({ rows, me }: { rows: PersonRank[]; me?: string }) {
  return (
    <section aria-label="Top three" className="mt-6 rounded-3xl bg-surface px-4 pt-8 sm:px-8">
      <ol data-podium className="grid grid-cols-3 items-end gap-3 sm:gap-6">
        {[1, 0, 2].map((i) => {
          const r = rows[i]
          const s = STEPS[i]
          return (
            <li key={i} className="flex min-w-0 flex-col items-center text-center">
              {r ? (
                <Link to={`/u/${r.person.handle}`} className="group flex w-full min-w-0 flex-col items-center">
                  <span className="relative">
                    {i === 0 && <Crown size={22} aria-hidden className="absolute -top-7 left-1/2 -translate-x-1/2 text-gold" />}
                    <span className={cx('block rounded-full ring-2 ring-offset-2 ring-offset-surface', s.ring)}>
                      <Avatar person={r.person} size={s.avatar} />
                    </span>
                    <span className={cx('absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full px-2 py-px text-[11px] font-bold shadow-sm', s.fill, STEP_TEXT)}>{s.place}</span>
                  </span>
                  <span className="mt-4 max-w-full truncate text-sm font-semibold group-hover:text-cobalt sm:text-base">{r.person.handle === me ? 'You' : r.person.name}</span>
                  <span className="max-w-full truncate text-xs text-slate">{r.top ?? 'Getting started'}</span>
                  <span className="mt-2 font-display text-2xl font-bold tabular sm:text-3xl" data-score={r.verified30 ?? 0}>
                    {r.verified30 ?? 0}
                  </span>
                  <span className="text-[11px] text-slate sm:text-xs">days verified, 30d</span>
                  <span className="mt-2 flex flex-wrap justify-center gap-1 text-[11px] text-slate">
                    <span className="rounded-full bg-ground px-2 py-0.5">{r.consistency ?? 0}% consistent</span>
                    <span className="rounded-full bg-ground px-2 py-0.5">{r.streak}-day streak</span>
                  </span>
                </Link>
              ) : (
                <div className="flex flex-col items-center opacity-70">
                  <span className="grid size-14 place-items-center rounded-full border-2 border-dashed border-line font-display text-lg font-bold text-slate">?</span>
                  <span className="mt-4 text-sm font-semibold">Open spot</span>
                  <span className="text-xs text-slate">Verify a day to claim it</span>
                </div>
              )}
              <div className={cx('mt-4 grid w-full place-items-center rounded-t-2xl pt-2 font-display text-2xl font-bold', s.step, s.fill, STEP_TEXT)}>{i + 1}</div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** The signed-in person's handle. */
function useMe() {
  return useAuth().session?.username
}

const PAGE_SIZE = 10

function People({ rows }: { rows: PersonRank[] }) {
  const me = useMe()
  // Rows load ten at a time inside the box, so the page itself doesn't grow.
  const [pages, setPages] = useState(1)
  if (!rows.length) {
    return (
      <div className="mt-6 rounded-3xl bg-surface px-6 py-14 text-center">
        <h2 className="text-2xl font-bold">No one ranked here yet</h2>
        <p className="mt-1 text-slate">Verify a day in this category to be the first.</p>
      </div>
    )
  }
  const podium = rows.slice(0, 3)
  const listed = rows.filter((r) => !r.outside).slice(3)
  const shown = listed.slice(0, pages * PAGE_SIZE)
  const outside = rows.find((r) => r.outside)

  return (
    <>
      <Podium rows={podium} me={me} />

      <div className="mt-6 max-h-[32rem] overflow-y-auto overscroll-contain rounded-3xl bg-surface">
        <table className="w-full text-[15px]">
          <thead className="sticky top-0 z-[1] bg-surface">
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="w-16 px-4 py-3 font-normal sm:w-20 sm:px-5">Rank</th>
              <th className="py-3 font-normal">Person</th>
              <th className="hidden py-3 font-normal lg:table-cell">Best at</th>
              <th className="hidden py-3 text-right font-normal lg:table-cell">Finished</th>
              <th className="hidden py-3 text-right font-normal sm:table-cell">Consistency</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Streak</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Score</th>
              <th className="px-5 py-3 text-right font-normal">Days, 30d</th>
            </tr>
          </thead>
          <tbody data-rows className="divide-y divide-line">
            {shown.map((r, i) => (
              <PersonRow key={r.person.handle} r={r} rank={r.rank ?? i + 4} />
            ))}
          </tbody>
        </table>
        {shown.length < listed.length && (
          <div className="grid place-items-center p-4">
            <button type="button" onClick={() => setPages((n) => n + 1)} className="rounded-full bg-ground px-4 py-2 text-sm font-semibold text-cobalt hover:bg-cobalt-soft">
              Show {Math.min(PAGE_SIZE, listed.length - shown.length)} more
            </button>
          </div>
        )}
      </div>

      {outside && (
        <div className="mt-3 overflow-hidden rounded-3xl bg-surface">
          <table className="w-full text-[15px]">
            <tbody>
              <PersonRow r={outside} rank={outside.rank ?? 0} />
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function PersonRow({ r, rank }: { r: PersonRank; rank: number }) {
  const you = r.person.handle === useMe()
  return (
    <tr className={cx(you && 'bg-cobalt-soft')}>
      <td className="px-4 py-3.5 sm:px-5">
        <span className="flex items-center gap-2">
          <span className={cx('w-6 font-display font-semibold tabular', rank <= 3 && 'text-gold-ink')}>{rank}</span>
          <Change n={r.change} />
        </span>
      </td>
      <td className="py-3.5">
        <Link to={`/u/${r.person.handle}`} className="flex items-center gap-3 hover:text-cobalt">
          <Avatar person={r.person} size={32} />
          <span>
            <span className="block font-semibold">{you ? 'You' : r.person.name}</span>
          </span>
        </Link>
      </td>
      <td className="hidden py-3.5 text-slate lg:table-cell">{r.top ?? 'Getting started'}</td>
      <td className="hidden py-3.5 text-right tabular lg:table-cell">{r.completed}</td>
      <td className="hidden py-3.5 text-right tabular sm:table-cell">{r.consistency ?? 0}%</td>
      <td className="hidden py-3.5 text-right tabular md:table-cell">{r.streak}d</td>
      <td className="hidden py-3.5 text-right tabular md:table-cell">{r.score}</td>
      <td className="px-5 py-3.5 text-right font-display text-lg font-semibold tabular">{r.verified30 ?? 0}</td>
    </tr>
  )
}

function Orgs({ rows }: { rows: OrgRank[] }) {
  const joined = new Set(useMyOrgs().map((m) => m.slug))
  return (
    <div className="mt-6 overflow-x-auto rounded-3xl bg-surface">
      <table className="w-full text-[15px]">
        <thead>
          <tr className="border-b border-line text-left text-sm text-slate">
            <th className="w-20 px-5 py-3 font-normal">Rank</th>
            <th className="py-3 font-normal">Organization</th>
            <th className="w-32 py-3 font-normal sm:w-56">Completion</th>
            <th className="hidden py-3 text-right font-normal sm:table-cell">Members</th>
            <th className="hidden py-3 text-right font-normal sm:table-cell">Active</th>
            <th className="hidden py-3 text-right font-normal md:table-cell">Challenges</th>
            <th className="hidden px-5 py-3 text-right font-normal md:table-cell">Sponsored</th>
          </tr>
        </thead>
        <tbody data-rows className="divide-y divide-line">
          {rows.map((o, i) => {
            const mine = joined.has(o.slug)
            return (
              <tr key={o.slug} className={cx(mine && 'bg-cobalt-soft/50')}>
                <td className="px-5 py-3.5">
                  <span className="flex items-center gap-2">
                    <span className={cx('w-6 font-display font-semibold tabular', i < 3 && 'text-gold-ink')}>{i + 1}</span>
                    <Change n={o.change} />
                  </span>
                </td>
                <td className="py-3.5">
                  <span className="flex items-center gap-3">
                    <Avatar person={o.person} size={32} />
                    <span>
                      <Link to={`/orgs/${o.slug}`} className="block font-semibold hover:text-cobalt">
                        {o.name}
                      </Link>
                      {mine && <span className="block text-sm text-cobalt-deep">You’re a member</span>}
                    </span>
                  </span>
                </td>
                <td className="py-3.5 pr-4 sm:pr-6">
                  <span className="flex items-center gap-3">
                    <span className="h-2 flex-1 rounded-full bg-tile">
                      <span className="block h-full rounded-full bg-cobalt" style={{ width: `${o.rate}%` }} />
                    </span>
                    <span className="w-10 text-right font-semibold tabular">{o.rate}%</span>
                  </span>
                </td>
                <td className="hidden py-3.5 text-right tabular sm:table-cell">{(o.members ?? 0).toLocaleString('en-US')}</td>
                <td className="hidden py-3.5 text-right tabular sm:table-cell">{o.active.toLocaleString('en-US')}</td>
                <td className="hidden py-3.5 text-right tabular md:table-cell">{o.challenges}</td>
                <td className="hidden px-5 py-3.5 text-right tabular md:table-cell">{o.sponsored ? cr(o.sponsored) : '–'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
