import { AlertTriangle, Check, Clock, Lock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Bone, PanelSkeleton } from '../components/Skeleton'
import { PageHeader } from '../components/ui'
import { cx, plural } from '../lib/format'
import { useAdminApi } from '../lib/useAdminApi'
import { timeAgo } from '../lib/time'

type Stage = 'Running' | 'Dispute window' | 'Waiting' | 'Ready to settle' | 'Settled' | 'Cancelled'

interface Row {
  id: string
  title: string
  kind: 'bought' | 'welcome'
  stage: Stage
  endsAt: string
  settleAt: string
  settledAt: string | null
  people: number
  held: number
  stakes: number
  joinFees: number
  pool: number
  waiting: string[]
  result: null | { finishers: number; returned: number; rewardEach: number; forfeited: number }
}

interface SettlementsData {
  totals: { heldBought: number; heldWelcome: number; pools: number; ready: number; waiting: number }
  challenges: Row[]
  alerts: { id: string; at: string; kind: string; detail: string; severity: 'High' | 'Medium' | 'Low' }[]
}

const cr = (n: number) => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} cr`
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const STAGE_TONE: Record<Stage, string> = {
  Running: 'bg-tile text-ink',
  'Dispute window': 'bg-cobalt-soft text-cobalt-deep',
  Waiting: 'bg-gold-soft text-gold-ink',
  'Ready to settle': 'bg-cobalt-soft text-cobalt-deep',
  Settled: 'bg-tile text-slate',
  Cancelled: 'bg-tile text-slate',
}

function KindTag({ kind }: { kind: Row['kind'] }) {
  return (
    <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap', kind === 'bought' ? 'bg-cobalt-soft text-cobalt-deep' : 'bg-gold-soft text-gold-ink')}>
      {kind === 'bought' ? 'Bought' : 'Welcome'}
    </span>
  )
}

/**
 * Credits held in challenges and where each challenge is in settlement. Read only: settlement runs
 * on its own every minute once a challenge's dispute window closes and every day has a result.
 */
export function Escrow() {
  const { data, loading } = useAdminApi<SettlementsData>('/admin/settlements')
  const [kind, setKind] = useState<'all' | 'bought' | 'welcome'>('all')
  const rows = (data?.challenges ?? []).filter((r) => kind === 'all' || r.kind === kind)
  const queue = rows.filter((r) => r.stage === 'Dispute window' || r.stage === 'Waiting' || r.stage === 'Ready to settle')
  const settled = rows.filter((r) => r.stage === 'Settled' || r.stage === 'Cancelled')
  const running = rows.filter((r) => r.stage === 'Running')
  const t = data?.totals

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Credits and settlements" intro="Credits locked in challenges, and where each challenge is in settlement. View only: settlement runs on its own." />

      <div className="flex items-start gap-3 rounded-2xl bg-ink p-5 text-white">
        <Lock size={20} className="mt-0.5 shrink-0 text-gold" />
        <p className="text-[15px] text-white/70">
          <span className="font-semibold text-white">Stakes and sponsor pools are paid out only by each challenge’s rules.</span> A challenge settles automatically once its dispute
          window has closed and every day has a result. Finishers are paid straight into their credits, in the same kind they staked.
        </p>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-line lg:grid-cols-4">
        {[
          ['Bought credits held', t ? cr(t.heldBought) : '–', 'Stakes and pools in challenges that haven’t settled'],
          ['Welcome credits held', t ? cr(t.heldWelcome) : '–', 'Play money, never withdrawn'],
          ['Sponsor pools', t ? cr(t.pools) : '–', 'In running bought-credit challenges'],
          ['Settlement queue', t ? `${t.ready} ready · ${t.waiting} waiting` : '–', 'Waiting = blocked by disputes or missing results'],
        ].map(([k, v, sub]) => (
          <div key={k} className="bg-surface p-5">
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="mt-1 font-display text-2xl font-bold tabular sm:text-3xl">{loading ? <Bone className="h-8 w-24" /> : v}</dd>
            <dd className="mt-1 text-xs text-slate">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex flex-wrap gap-1" role="group" aria-label="Which credits">
        {(
          [
            ['all', 'All credits'],
            ['bought', 'Bought credits'],
            ['welcome', 'Welcome credits'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', kind === k ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
          >
            {l}
          </button>
        ))}
      </div>

      <h2 className="mt-8 text-2xl font-bold">Settlement queue</h2>
      <p className="mt-1 text-slate">Challenges that have ended but haven’t paid out yet.</p>
      {loading ? (
        <PanelSkeleton className="mt-4" rows={3} />
      ) : queue.length === 0 ? (
        <p className="mt-4 rounded-3xl bg-surface p-6 text-slate">Nothing waiting to settle.</p>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {queue.map((r) => (
            <li key={r.id} className="flex flex-col rounded-3xl bg-surface p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/challenges?c=${encodeURIComponent(r.id)}`} className="font-sans text-lg font-semibold hover:text-cobalt">
                    {r.title}
                  </Link>
                  <div className="mt-1 flex items-center gap-2 text-sm text-slate">
                    <KindTag kind={r.kind} /> {plural(r.people, 'person', 'people')}
                  </div>
                </div>
                <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', STAGE_TONE[r.stage])}>{r.stage}</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-slate">Held</dt>
                  <dd className="font-display text-lg font-semibold tabular">{cr(r.held)}</dd>
                </div>
                <div>
                  <dt className="text-slate">Sponsor pool</dt>
                  <dd className="font-display text-lg font-semibold text-gold-ink tabular">{r.pool ? cr(r.pool) : '–'}</dd>
                </div>
              </dl>
              <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
                {r.stage === 'Dispute window' && (
                  <li className="flex items-start gap-2">
                    <Clock size={15} className="mt-0.5 shrink-0 text-cobalt" /> Disputes close {when(r.settleAt)}, then it settles
                  </li>
                )}
                {r.waiting.map((w) => (
                  <li key={w} className="flex items-start gap-2">
                    <AlertTriangle size={15} className="mt-0.5 shrink-0 text-gold-ink" /> {w}
                  </li>
                ))}
                {r.stage === 'Ready to settle' && (
                  <li className="flex items-start gap-2">
                    <Check size={15} strokeWidth={3} className="mt-0.5 shrink-0 text-calm" /> Everything is in. Settles within a minute.
                  </li>
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="overflow-x-auto rounded-3xl bg-surface">
          <h2 className="p-5 text-xl font-bold sm:px-6">Running challenges</h2>
          <table className="w-full text-[15px]">
            <thead>
              <tr className="border-y border-line text-left text-sm text-slate">
                <th className="px-5 py-3 font-normal sm:px-6">Challenge</th>
                <th className="py-3 font-normal">Credits</th>
                <th className="hidden py-3 text-right font-normal md:table-cell">People</th>
                <th className="py-3 text-right font-normal">Staked</th>
                <th className="hidden py-3 text-right font-normal lg:table-cell">Joining fees</th>
                <th className="px-5 py-3 text-right font-normal sm:px-6">Pool</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {running.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 sm:px-6">
                    <div className="font-semibold">{r.title}</div>
                    <div className="text-xs text-slate">Ends {when(r.endsAt)}</div>
                  </td>
                  <td className="py-3">
                    <KindTag kind={r.kind} />
                  </td>
                  <td className="hidden py-3 text-right tabular md:table-cell">{r.people}</td>
                  <td className="py-3 text-right tabular">{cr(r.stakes)}</td>
                  <td className="hidden py-3 text-right text-slate tabular lg:table-cell">{cr(r.joinFees)}</td>
                  <td className="px-5 py-3 text-right text-gold-ink tabular sm:px-6">{r.pool ? cr(r.pool) : '–'}</td>
                </tr>
              ))}
              {!loading && running.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate sm:px-6">
                    No running credit challenges.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="rounded-3xl bg-surface p-5 sm:p-6">
          <h2 className="text-xl font-bold">Alerts</h2>
          <p className="mt-1 text-sm text-slate">Shared funding, repeated proofs, rapid joins and large sponsorships in the last 7 days.</p>
          <ul className="mt-4 space-y-3">
            {(data?.alerts ?? []).map((a) => (
              <li key={a.id} className="rounded-2xl bg-ground p-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 font-semibold capitalize">
                    <AlertTriangle size={16} className={a.severity === 'High' ? 'text-miss' : a.severity === 'Medium' ? 'text-gold-ink' : 'text-slate'} />
                    {a.kind}
                  </span>
                  <span className="text-xs text-slate">{timeAgo(a.at)}</span>
                </div>
                <p className="mt-1 text-[15px] text-slate">{a.detail}</p>
              </li>
            ))}
            {!loading && (data?.alerts ?? []).length === 0 && <li className="rounded-2xl bg-ground p-4 text-[15px] text-slate">Nothing unusual this week.</li>}
          </ul>
        </section>
      </div>

      <section className="mt-10 overflow-x-auto rounded-3xl bg-surface">
        <h2 className="p-5 text-xl font-bold sm:px-6">Settled in the last 14 days</h2>
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-y border-line text-left text-sm text-slate">
              <th className="px-5 py-3 font-normal sm:px-6">Challenge</th>
              <th className="py-3 font-normal">Credits</th>
              <th className="py-3 text-right font-normal">Finishers</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Stakes returned</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Reward each</th>
              <th className="px-5 py-3 text-right font-normal sm:px-6">Forfeited</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {settled.map((r) => (
              <tr key={r.id}>
                <td className="px-5 py-3 sm:px-6">
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-xs text-slate">{r.stage === 'Cancelled' ? 'Cancelled, everyone refunded' : r.settledAt ? `Settled ${when(r.settledAt)}` : 'Settled'}</div>
                </td>
                <td className="py-3">
                  <KindTag kind={r.kind} />
                </td>
                <td className="py-3 text-right tabular">{r.result ? `${r.result.finishers} of ${r.people}` : '–'}</td>
                <td className="hidden py-3 text-right tabular md:table-cell">{r.result ? cr(r.result.returned) : '–'}</td>
                <td className="hidden py-3 text-right text-gold-ink tabular md:table-cell">{r.result?.rewardEach ? cr(r.result.rewardEach) : '–'}</td>
                <td className="px-5 py-3 text-right tabular sm:px-6">{r.result ? cr(r.result.forfeited) : '–'}</td>
              </tr>
            ))}
            {!loading && settled.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-8 text-center text-slate sm:px-6">
                  Nothing settled in the last 14 days.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  )
}
