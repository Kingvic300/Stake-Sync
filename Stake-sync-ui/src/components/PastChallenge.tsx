import { ArrowRight, ChevronDown, Trophy, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Challenge, LeaderRow } from '../data/types'
import { cr, cx, plural, usd } from '../lib/format'
import { useApiData } from '../lib/useApiData'
import { RetryPanel } from './RetryPanel'
import { Avatar } from './ui'

/**
 * A finished challenge: how many won and lost. The whole card opens the list of who; when there's
 * nobody to list (still paying out, cancelled, nobody joined) the card goes to the challenge instead.
 */
export function PastChallenge({ c }: { c: Challenge }) {
  const unit = c.mode === 'count' ? (c.countUnit ?? 'done') : 'day'
  const [open, setOpen] = useState(false)
  const r = c.results
  const settling = c.status === 'settling'
  const expandable = !settling && !c.cancelled && c.participants > 0
  const body = (
    <>
      <span className="min-w-0">
        <span className="block text-sm text-slate">
          {c.category} · {plural(c.durationDays, 'day')}
        </span>
        <span className="mt-1 block truncate text-lg font-semibold group-hover:text-cobalt sm:text-xl">{c.title}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px]">
          {settling ? (
            <span className="text-slate">Results are being paid out.</span>
          ) : c.cancelled ? (
            <span className="text-slate">Cancelled. Stakes were refunded.</span>
          ) : !c.participants ? (
            <span className="text-slate">Nobody joined this one.</span>
          ) : !r ? (
            <span className="text-slate">{plural(c.participants, 'person', 'people')} took part.</span>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold text-calm">
                <Trophy size={15} aria-hidden /> <span className="tabular">{r?.won ?? 0}</span> won
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-miss">
                <X size={15} aria-hidden /> <span className="tabular">{r?.lost ?? 0}</span> lost
              </span>
            </>
          )}
        </span>
      </span>
      {expandable ? (
        <span className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold ring-1 ring-line group-hover:ring-slate">
          {open ? 'Hide' : 'See who'}
          <ChevronDown size={16} aria-hidden className={cx('transition-transform', open && 'rotate-180')} />
        </span>
      ) : (
        <ArrowRight size={18} aria-hidden className="mt-1 shrink-0 text-slate group-hover:text-cobalt" />
      )}
    </>
  )
  const card = 'group flex w-full items-start justify-between gap-4 rounded-2xl px-4 py-5 text-left transition-colors hover:bg-surface sm:px-5'
  return (
    <li>
      {expandable ? (
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={card}>
          {body}
        </button>
      ) : (
        <Link to={`/c/${c.id}`} className={card}>
          {body}
        </Link>
      )}
      {open && (
        <div className="px-4 pb-5 sm:px-5">
          <Outcomes id={c.id} unit={unit} money={(n) => (c.currency === 'credits' ? cr(n, c.creditPool ?? 'welcome') : usd(n))} />
          <Link to={`/c/${c.id}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt hover:underline">
            View challenge <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      )}
    </li>
  )
}

function Outcomes({ id, unit, money }: { id: string; unit: string; money: (n: number) => string }) {
  const src = useApiData<LeaderRow[]>(`/challenges/${encodeURIComponent(id)}/leaderboard`)
  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <p className="text-sm text-slate">Loading…</p>
  const won = src.data.filter((r) => r.outcome === 'won')
  const lost = src.data.filter((r) => r.outcome === 'lost')
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <People title="Won" tone="calm" unit={unit} money={money} rows={won} empty="Nobody finished this one." />
      <People title="Lost" tone="miss" unit={unit} money={money} rows={lost} empty="Everyone made it." />
    </div>
  )
}

function People({ title, tone, unit, money, rows, empty }: { title: string; tone: 'calm' | 'miss'; unit: string; money: (n: number) => string; rows: LeaderRow[]; empty: string }) {
  const total = Math.abs(rows.reduce((n, r) => n + (r.amount ?? 0), 0))
  return (
    <div className={cx('rounded-2xl p-4', tone === 'calm' ? 'bg-calm-soft' : 'bg-miss-soft')}>
      <h4 className={cx('text-sm font-semibold', tone === 'calm' ? 'text-calm' : 'text-miss')}>
        {title} · <span className="tabular">{rows.length}</span>
        {total > 0 && <span className="font-normal text-slate"> · {tone === 'calm' ? 'took home' : 'lost'} {money(total)} in total</span>}
      </h4>
      {rows.length ? (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.rank} className="flex items-center gap-2.5 text-[15px]">
              <Avatar person={r.person} size={28} />
              {r.person.handle ? (
                <Link to={`/u/${r.person.handle}`} className="min-w-0 truncate font-medium hover:underline">
                  {r.you ? 'You' : r.person.name}
                </Link>
              ) : (
                <span className="min-w-0 truncate font-medium">{r.you ? 'You' : r.person.name}</span>
              )}
              <span className="ml-auto shrink-0 text-right text-sm leading-tight tabular">
                {r.amount ? (
                  <span className={cx('block font-semibold', r.amount > 0 ? 'text-calm' : 'text-miss')}>
                    {r.amount > 0 ? '+' : '−'}
                    {money(Math.abs(r.amount))}
                  </span>
                ) : null}
                <span className="block text-slate">{unit === 'done' ? `${r.completed} done` : plural(r.completed, unit)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-slate">{empty}</p>
      )}
    </div>
  )
}
