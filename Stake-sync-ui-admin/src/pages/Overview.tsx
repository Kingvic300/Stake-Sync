import { AlertTriangle, ArrowRight, Camera, Flag, HandCoins, KeyRound, Scale, ShieldAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useAdminAuth } from '../auth/context'
import { CountUp } from '../components/CountUp'
import { Bone } from '../components/Skeleton'
import { ProviderMark, Button } from '../components/ui'
import { ReasonSheet } from '../components/ReasonSheet'
import { api } from '../lib/api'
import { useToast } from '../toast/context'
import { compact, cx, cr } from '../lib/format'
import { gsap, useMotion } from '../lib/gsap'
import { useAdmin } from '../state/context'
import { statusStyle } from '../lib/adminStyles'
import { timeAgo, untilLabel } from '../lib/time'
import { useAdminApi } from '../lib/useAdminApi'
import { useCounts } from '../lib/useCounts'
import { usePaged } from '../lib/usePaged'
import type { AuditEntry } from '../data/admin'

interface OverviewData {
  activeChallenges: number
  participants: number
  sponsorPools: number
  creditsHeld?: { bought: number; welcome: number }
  boughtOwed?: number
  verifyRate: number
  falseFailures: number
  openDisputes: number
  medianDisputeHours: number
  openRiskCases: number
  verificationFailures: number
  flaggedChallenges: number
  weekly: number[]
}

export function Overview() {
  const [pinging, setPinging] = useState(false)
  const toast = useToast()
  const { session } = useAdminAuth()
  const { queues: q, providers, revision } = useAdmin()
  const { data: kpis, loading: kpisLoading } = useAdminApi<OverviewData>('/admin/overview')
  const { data: counts, loading: countsLoading } = useCounts()
  const audit = usePaged<AuditEntry>('/admin/audit', { limit: 4, revision }).items ?? []
  const oldestCredit = q?.creditOldest ? { createdAt: q.creditOldest } : null
  const creditTotal = q?.creditRequested ?? 0
  const root = useRef<HTMLDivElement>(null)
  const first = session?.name.split(' ')[0]
  const soonest = q?.disputeNextDue ? { due: q.disputeNextDue, priority: q.disputeNextPriority } : null
  const troubled = providers.filter((p) => p.status !== 'operational')

  // The bars arrive with the API data, so the animation waits for them.
  useMotion(() => {
    if (kpis?.weekly.length) gsap.from('[data-bar]', { scaleY: 0, transformOrigin: 'center bottom', duration: 0.7, stagger: 0.06, ease: 'power3.out' })
  }, root, [kpis?.weekly.length])
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  const queues = [
    { to: '/disputes', label: 'Disputes', icon: Scale, n: q?.disputes ?? 0, note: soonest ? `Next due ${untilLabel(soonest.due)}` : 'All decided', urgent: !!soonest && soonest.priority === 'High' },
    { to: '/reviews', label: 'Proof reviews', icon: Camera, n: q?.reviews ?? 0, note: `${q?.reviewsFlagged ?? 0} flagged by checks`, urgent: false },
    { to: '/risk', label: 'Risk flags', icon: ShieldAlert, n: q?.risk ?? 0, note: `${q?.riskHigh ?? 0} high risk`, urgent: (q?.riskCritical ?? 0) > 0 },
    { to: '/reports', label: 'Reports', icon: Flag, n: q?.reports ?? 0, note: 'From challenge chats', urgent: false },
    { to: '/approvals', label: 'Waiting for a second admin', icon: KeyRound, n: q?.approvals ?? 0, note: 'Four-eyes actions', urgent: (q?.approvals ?? 0) > 0 },
    {
      to: '/credit-requests',
      label: 'Credit requests',
      icon: HandCoins,
      n: q?.creditRequests ?? 0,
      note: oldestCredit ? `${cr(creditTotal)} asked, oldest ${timeAgo(oldestCredit.createdAt)}` : 'Nothing waiting',
      // Members wait on these; a day without an answer is too long.
      urgent: Boolean(oldestCredit && Date.now() - new Date(oldestCredit.createdAt).getTime() > 86_400_000),
    },
  ]

  const metrics: { label: string; value?: number; loading: boolean; digits?: number; prefix?: string; suffix?: string; sub?: string; to?: string }[] = [
    { label: 'Users', value: counts?.users.total, loading: countsLoading, sub: counts ? `${counts.users.newThisWeek.toLocaleString('en-US')} joined this week` : undefined, to: '/users' },
    {
      label: 'Active users',
      value: counts?.users.activeToday,
      loading: countsLoading,
      sub: counts ? `Last 24 hours. ${(counts.users.activeNow ?? 0).toLocaleString('en-US')} right now, ${(counts.users.activeWeek ?? 0).toLocaleString('en-US')} this week, ${(counts.users.activeMonth ?? 0).toLocaleString('en-US')} in 30 days` : undefined,
      to: '/users',
    },
    { label: 'Challenges', value: counts?.challenges.total, loading: countsLoading, sub: counts ? `${counts.challenges.live.toLocaleString('en-US')} live, ${counts.challenges.open.toLocaleString('en-US')} open` : undefined, to: '/challenges' },
    { label: 'Participants', value: kpis?.participants, loading: kpisLoading, sub: kpis ? `In ${kpis.activeChallenges.toLocaleString('en-US')} active challenge${kpis.activeChallenges === 1 ? '' : 's'}` : undefined },
    {
      label: 'Bought credits staked',
      value: kpis?.creditsHeld?.bought,
      loading: kpisLoading,
      digits: 2,
      sub: kpis ? `In running challenges, pools included. ${(kpis.creditsHeld?.welcome ?? 0).toLocaleString('en-US')} welcome credits too` : undefined,
      to: '/challenges',
    },
    { label: 'Sponsor pools', value: kpis?.sponsorPools, loading: kpisLoading, digits: 2, sub: 'In running bought-credit challenges' },
    { label: 'Bought credits in balances', value: kpis?.boughtOwed, loading: kpisLoading, digits: 2, sub: 'Not staked: the most members could withdraw', to: '/withdrawals' },
    { label: 'Verified automatically', value: kpis?.verifyRate, loading: kpisLoading, digits: 1, suffix: '%', sub: kpis ? `${kpis.falseFailures}% wrongly failed` : undefined, to: '/health' },
    { label: 'Median dispute time', value: kpis?.medianDisputeHours, loading: kpisLoading, suffix: 'h', sub: 'Target under 24h', to: '/disputes' },
  ]

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <p className="text-slate">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
      <h1 className="mt-1 text-4xl font-bold">
        {greeting}
        {first ? `, ${first}` : ''}
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => setPinging(true)}>Run progress ping now</Button>
        <p className="text-sm text-slate">Re-reads live progress from providers and nudges people who are behind. Also runs every 5 hours.</p>
      </div>
      {pinging && (
        <ReasonSheet
          title="Run the progress ping now"
          confirm="Run ping"
          effect="Re-reads live progress for every active participant in count challenges, then nudges people who are behind in the app. Runs in the background."
          presets={['Testing the ping', 'Checking provider data']}
          onConfirm={(reason) => {
            setPinging(false)
            void api('/admin/progress-ping', { method: 'POST', body: { reason } })
              .then(() => toast({ title: 'Progress ping started', body: 'It runs in the background.' }))
              .catch((e) => toast({ tone: 'error', title: 'Couldn’t start the ping', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setPinging(false)}
        />
      )}

      {troubled.length > 0 && (
        <div role="status" className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-gold-soft px-5 py-4 ring-1 ring-gold/40">
          <AlertTriangle size={20} className="text-gold-ink" />
          <p className="min-w-0 flex-1 text-[15px] text-gold-ink">
            <span className="font-semibold">{troubled.map((t) => t.provider).join(', ')} {troubled.length === 1 ? 'is' : 'are'} having trouble.</span>{' '}
            {troubled[0].incident?.reason ?? 'Checks are retrying.'} Results stay pending, so nobody is penalized.
          </p>
          <Link to="/health" className="text-sm font-semibold text-gold-ink underline">
            Open verification health
          </Link>
        </div>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-line md:grid-cols-3">
        {metrics.map((m, i) => {
          // Nine tiles: on two columns the last one takes the whole row.
          const span = i === metrics.length - 1 && metrics.length % 2 ? 'max-md:col-span-2' : ''
          const body = (
            <>
              <dt className="text-sm text-slate">{m.label}</dt>
              <dd className="mt-1 font-display text-3xl font-bold">
                {m.value !== undefined ? (
                  <CountUp value={m.value} digits={m.digits} prefix={m.prefix} suffix={m.suffix} />
                ) : m.loading ? (
                  <Bone className="mt-1 h-8 w-20" />
                ) : (
                  <span className="text-slate">–</span>
                )}
              </dd>
              {m.value !== undefined ? m.sub && <dd className="text-sm text-slate">{m.sub}</dd> : m.loading && <Bone className="mt-2 h-3.5 w-28" />}
            </>
          )
          return m.to ? (
            <Link key={m.label} to={m.to} className={cx('block bg-surface p-5 transition-colors hover:bg-ground', span)}>
              {body}
            </Link>
          ) : (
            <div key={m.label} className={cx('bg-surface p-5', span)}>
              {body}
            </div>
          )
        })}
      </dl>

      <h2 className="mt-10 text-2xl font-bold">Work queues</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {queues.map((q) => (
          <li key={q.to}>
            <Link to={q.to} className="group flex h-full flex-col rounded-3xl bg-surface p-5 ring-1 ring-line transition-shadow hover:shadow-(--shadow-lift)">
              <div className="flex items-center justify-between">
                <span className={cx('grid size-10 place-items-center rounded-xl', q.urgent ? 'bg-miss-soft text-miss' : 'bg-ground text-ink')}>
                  <q.icon size={18} />
                </span>
                <ArrowRight size={18} className="text-slate transition-transform group-hover:translate-x-0.5" />
              </div>
              <div className="mt-4 font-display text-4xl font-bold tabular">{q.n}</div>
              <div className="font-semibold">{q.label}</div>
              <div className={cx('mt-1 text-sm', q.urgent ? 'text-miss' : 'text-slate')}>{q.note}</div>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <section className="rounded-3xl bg-surface">
          <div className="flex items-center justify-between p-5 sm:px-6">
            <h2 className="text-xl font-bold">Verification providers</h2>
            <Link to="/health" className="text-sm font-semibold text-cobalt hover:underline">
              Details
            </Link>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {providers.map((ph) => {
              const st = statusStyle[ph.status]
              return (
                <li key={ph.provider} className="grid grid-cols-[auto_1fr_auto] items-center gap-4 px-5 py-3 sm:px-6">
                  <ProviderMark provider={ph.provider} size={20} />
                  <div className="min-w-0">
                    <div className="font-semibold">{ph.provider}</div>
                    <div className="truncate text-sm text-slate">{ph.incident?.reason ?? `${ph.calls} checks in the last hour`}</div>
                  </div>
                  <div className="text-right">
                    <div className={cx('inline-flex items-center gap-1.5 text-sm font-semibold', st.text)}>
                      <span className={cx('size-2 rounded-full', st.dot)} /> {st.label}
                    </div>
                    <div className="text-xs text-slate tabular">{ph.success}% verified</div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <div className="grid gap-5">
          <section className="rounded-3xl bg-surface p-5 sm:p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="text-xl font-bold">Active participants</h2>
              <span className="text-sm text-slate">Last 6 weeks</span>
            </div>
            <div className="mt-5 flex h-36 items-end gap-3">
              {kpisLoading && !kpis && Array.from({ length: 6 }, (_, i) => <Bone key={i} className="h-full flex-1 rounded-t-md" />)}
              {kpis && kpis.weekly.every((w) => w === 0) && <p className="self-center text-sm text-slate">Nobody has taken part in a challenge in the last 6 weeks.</p>}
              {kpis && kpis.weekly.some((w) => w > 0) && kpis.weekly.map((w, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center gap-1.5">
                  <span className="text-xs text-slate tabular">{compact(w)}</span>
                  <span className="relative w-full flex-1">
                    <span data-bar className={cx('absolute inset-x-0 bottom-0 rounded-t-md', i === (kpis?.weekly.length ?? 0) - 1 ? 'bg-cobalt' : 'bg-cobalt/35')} style={{ height: `${(w / Math.max(1, ...(kpis?.weekly ?? [1]))) * 100}%` }} />
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-3xl bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Latest admin actions</h2>
              <Link to="/audit" className="text-sm font-semibold text-cobalt hover:underline">
                Audit log
              </Link>
            </div>
            <ul className="mt-4 space-y-3">
              {audit.map((a) => (
                <li key={a.id} className="text-[15px]">
                  <span className="font-semibold">{a.actor}</span> {a.action.toLowerCase()} <span className="font-semibold">{a.target}</span>
                  <span className="block text-sm text-slate">
                    {timeAgo(a.at)}. {a.reason}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <p className="mt-8 text-sm text-slate">Credit totals come from the credits ledger. Stakes and sponsor pools are paid out only by each challenge’s rules. {kpis ? `${cr(kpis.sponsorPools)} is in sponsor pools.` : ''}</p>
    </div>
  )
}
