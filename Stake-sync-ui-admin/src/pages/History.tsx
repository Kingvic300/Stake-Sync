import { Search } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAdminAuth } from '../auth/context'
import { FINANCE_ROLES } from '../auth/roles'
import { ProofInspector } from '../components/ProofInspector'
import { Sheet } from '../components/Sheet'
import { Bone } from '../components/Skeleton'
import { Tabs } from '../components/Tabs'
import { Avatar, Button, PageHeader } from '../components/ui'
import type { ProofReview } from '../data/admin'
import { cx, money, plural } from '../lib/format'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { usePaged } from '../lib/usePaged'

type Tab = 'reviews' | 'disputes' | 'credits'
type Member = { name: string; handle: string; hue: number; avatarUrl?: string | null }

interface ReviewRow {
  id: string
  kind: 'photo' | 'camera' | string
  day: number
  submitted: string
  note?: string
  reps?: number
  flags: string[]
  status: 'approved' | 'rejected' | 'auto_approved'
  reviewReason: string | null
  hasFile: boolean
  media: 'photo' | 'video' | null
  hasClip: boolean
  user: Member
  challenge: string
  challengeSlug: string | null
  reviewedAt: string
  reviewer: { name: string; handle: string } | null
}

interface DisputeRow {
  id: string
  code: string
  user: Member
  challenge: string
  challengeId: string
  provider: string
  day: number
  opened: string
  status: string
  reason: string
  locked: number
  evidence: string[]
  events: { at: string; source: string; text: string }[]
  decidedAt: string
  decisionReason: string | null
  decidedBy: { name: string; handle: string } | null
}

interface CreditRow {
  id: string
  at: string
  kind: string
  bucket: 'bought' | 'welcome'
  amount: number
  ref: string
  user: Member | null
  challenge: { title: string; slug: string } | null
}

const CREDIT_KINDS: Record<string, string> = {
  welcome: 'Welcome credits',
  purchase: 'Bought credits',
  staked: 'Stake',
  join_fee: 'Joining fee',
  sponsored: 'Sponsor pool',
  sponsor_fee: 'Sponsor fee',
  payout: 'Payout',
  refund: 'Refund',
  grant: 'Grant',
  cashout: 'Withdrawal',
  cashout_back: 'Withdrawal returned',
  chargeback: 'Chargeback',
  freeze_fee: 'Freeze fee',
}

const FILTERS: Record<Tab, { id: string; label: string }[]> = {
  reviews: [
    { id: '', label: 'All' },
    { id: 'approved', label: 'Approved' },
    { id: 'auto_approved', label: 'Automatic' },
    { id: 'rejected', label: 'Rejected' },
  ],
  disputes: [
    { id: '', label: 'All' },
    { id: 'approved', label: 'Approved' },
    { id: 'failure_confirmed', label: 'Failure confirmed' },
  ],
  credits: [
    { id: '', label: 'All' },
    { id: 'bucket:bought', label: 'Bought' },
    { id: 'bucket:welcome', label: 'Welcome' },
    ...['purchase', 'join_fee', 'staked', 'payout', 'refund', 'cashout', 'grant'].map((k) => ({ id: `kind:${k}`, label: CREDIT_KINDS[k] })),
  ],
}

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const credits = (n: number | undefined) => (typeof n === 'number' ? `${n > 0 ? '+' : ''}${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} cr` : '–')

function pathFor(tab: Tab, filter: string, user: string) {
  const q = new URLSearchParams()
  if (filter) {
    if (tab === 'credits') {
      const [k, v] = filter.split(':')
      q.set(k, v)
    } else q.set('status', filter)
  }
  if (user) q.set('user', user)
  const base = tab === 'reviews' ? '/admin/reviews/history' : tab === 'disputes' ? '/admin/disputes/history' : '/admin/credits/history'
  return q.size ? `${base}?${q}` : base
}

function RowsSkeleton() {
  return (
    <div role="status" aria-busy="true" className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
      <span className="sr-only">Loading history</span>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <Bone className="size-9 shrink-0 rounded-full" />
          <span className="flex-1 space-y-2">
            <Bone className="h-4 w-56 max-w-full" />
            <Bone className="h-3 w-40" />
          </span>
          <Bone className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  )
}

function Pill({ tone, children }: { tone: 'good' | 'bad' | 'plain'; children: ReactNode }) {
  return (
    <span className={cx('inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold', tone === 'good' ? 'bg-calm-soft text-calm' : tone === 'bad' ? 'bg-miss-soft text-miss' : 'bg-ground text-slate')}>
      {children}
    </span>
  )
}

function Row({ onClick, person, title, sub, right }: { onClick: () => void; person: Member | null; title: ReactNode; sub: ReactNode; right: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-ground/60">
        {person ? <Avatar person={person} size={36} /> : <span className="size-9 shrink-0 rounded-full bg-ground" />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-sm text-slate">{sub}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">{right}</span>
      </button>
    </li>
  )
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-2.5 text-[15px]">
      <dt className="text-slate">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

/**
 * Everything already decided or recorded: proof reviews, disputes and every credit movement.
 * Each list loads a page at a time (newest first), with filters and a member search.
 */
export function History() {
  const { session } = useAdminAuth()
  const [params, setParams] = useSearchParams()
  const canFinance = Boolean(session && FINANCE_ROLES.includes(session.role))
  const canReviews = Boolean(session && ['Super admin', 'Moderator', 'Support'].includes(session.role))
  const allowed: Tab[] = [...(canReviews ? (['reviews'] as const) : []), 'disputes', ...(canFinance ? (['credits'] as const) : [])]
  const tab = allowed.find((t) => t === params.get('tab')) ?? allowed[0]
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [user, setUser] = useState('')
  const [review, setReview] = useState<ReviewRow | null>(null)
  const [dispute, setDispute] = useState<DisputeRow | null>(null)
  const [credit, setCredit] = useState<CreditRow | null>(null)

  // Search settles for a moment before it queries, so typing doesn't fire a request per key.
  useEffect(() => {
    const t = setTimeout(() => setUser(search.trim().replace(/^@/, '')), 350)
    return () => clearTimeout(t)
  }, [search])

  const list = usePaged<ReviewRow | DisputeRow | CreditRow>(pathFor(tab, filter, user))
  const closeReview = useCallback(() => setReview(null), [])

  const labels: Record<Tab, string> = { reviews: 'Proof reviews', disputes: 'Disputes', credits: 'Credits' }
  const tabs = allowed.map((id) => ({ id, label: labels[id] }))

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="History" intro="Every decided proof and dispute, and every credit movement, newest first. Open a row for the full record." />

      <Tabs
        label="History"
        tabs={tabs}
        active={tab}
        onChange={(t) => {
          setFilter('')
          setParams({ tab: t }, { replace: true })
        }}
      />

      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter">
          {FILTERS[tab].map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cx('h-9 rounded-full px-3.5 text-sm font-semibold ring-1 ring-inset', filter === f.id ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-slate')}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="relative block w-full lg:w-72">
          <span className="sr-only">Member handle</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Member handle, e.g. @ada" className={cx(inputClass, 'pl-10')} />
        </label>
      </div>

      <div className="mt-5">
        {!list.items ? (
          list.error ? (
            <div className="rounded-3xl bg-surface px-5 py-12 text-center">
              <p className="font-semibold">History didn’t load</p>
              <Button variant="secondary" className="mt-4" onClick={list.refresh}>
                Try again
              </Button>
            </div>
          ) : (
            <RowsSkeleton />
          )
        ) : list.items.length === 0 ? (
          <p className="rounded-3xl bg-surface px-4 py-14 text-center text-slate">{user ? `Nothing for @${user} here.` : 'Nothing here yet.'}</p>
        ) : (
          <>
            <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
              {tab === 'reviews' &&
                (list.items as ReviewRow[]).map((r) => (
                  <Row
                    key={r.id}
                    onClick={() => setReview(r)}
                    person={r.user}
                    title={`${r.user.name} · ${r.challenge}`}
                    sub={`Day ${r.day} · ${r.kind === 'camera' ? plural(r.reps ?? 0, 'rep') : r.media === 'video' ? 'Video' : 'Photo'} · ${r.reviewer ? `by ${r.reviewer.name}` : r.status === 'auto_approved' ? 'rule check' : 'automatic'} · ${timeAgo(r.reviewedAt)}`}
                    right={
                      <>
                        <Pill tone={r.status === 'rejected' ? 'bad' : 'good'}>{r.status === 'rejected' ? 'Rejected' : r.status === 'auto_approved' ? 'Auto-approved' : 'Approved'}</Pill>
                        {r.flags.length > 0 && <span className="text-xs text-miss">{plural(r.flags.length, 'flag')}</span>}
                      </>
                    }
                  />
                ))}
              {tab === 'disputes' &&
                (list.items as DisputeRow[]).map((d) => (
                  <Row
                    key={d.id}
                    onClick={() => setDispute(d)}
                    person={d.user}
                    title={`${d.code} · ${d.user.name} · ${d.challenge}`}
                    sub={`Day ${d.day} · ${d.provider} · decided ${timeAgo(d.decidedAt)}${d.decidedBy ? ` by ${d.decidedBy.name}` : ''}`}
                    right={<Pill tone={d.status === 'Approved' ? 'good' : 'bad'}>{d.status}</Pill>}
                  />
                ))}
              {tab === 'credits' &&
                (list.items as CreditRow[]).map((c) => (
                  <Row
                    key={c.id}
                    onClick={() => setCredit(c)}
                    person={c.user}
                    title={`${CREDIT_KINDS[c.kind] ?? c.kind}${c.challenge ? ` · ${c.challenge.title}` : ''}`}
                    sub={`${c.user ? `${c.user.name} (@${c.user.handle})` : 'Unknown member'} · ${timeAgo(c.at)}`}
                    right={
                      <>
                        <span className={cx('font-display text-lg font-semibold tabular', c.amount < 0 ? 'text-ink' : 'text-calm')}>{credits(c.amount)}</span>
                        <span className="text-xs text-slate">{c.bucket === 'bought' ? 'Bought' : 'Welcome'}</span>
                      </>
                    }
                  />
                ))}
            </ul>
            {list.hasMore && (
              <div className="mt-4 flex justify-center">
                <Button variant="secondary" busy={list.loadingMore} onClick={list.loadMore}>
                  Show more
                </Button>
              </div>
            )}
            {list.error && <p className="mt-3 text-center text-sm text-miss">Couldn’t load more. Try again.</p>}
          </>
        )}
      </div>

      {review && (
        <ProofInspector
          review={{ ...review, kind: review.kind === 'camera' ? 'camera' : 'photo', hue: review.user.hue } as ProofReview}
          photoUrl={null}
          blocked={false}
          onClose={closeReview}
          decision={{ status: review.status, reason: review.reviewReason, by: review.reviewer ? `${review.reviewer.name} (@${review.reviewer.handle})` : null, at: review.reviewedAt }}
        />
      )}

      {dispute && (
        <Sheet title={`Dispute ${dispute.code}`} onClose={() => setDispute(null)} width={600}>
          <Pill tone={dispute.status === 'Approved' ? 'good' : 'bad'}>{dispute.status}</Pill>
          <dl className="mt-3 divide-y divide-line">
            <Detail label="Member">{`${dispute.user.name} (@${dispute.user.handle})`}</Detail>
            <Detail label="Challenge">
              <Link to={`/challenges?c=${dispute.challengeId}`} className="text-cobalt hover:underline">
                {dispute.challenge}
              </Link>
            </Detail>
            <Detail label="Day">{dispute.day}</Detail>
            <Detail label="Check">{dispute.provider}</Detail>
            <Detail label="Locked">{money(dispute.locked, 'credits')}</Detail>
            <Detail label="Opened">{when(dispute.opened)}</Detail>
            <Detail label="Decided">{`${when(dispute.decidedAt)}${dispute.decidedBy ? ` by ${dispute.decidedBy.name}` : ''}`}</Detail>
            <Detail label="Their reason">{`“${dispute.reason}”`}</Detail>
            <Detail label="Decision reason">{dispute.decisionReason && `“${dispute.decisionReason}”`}</Detail>
            <Detail label="Evidence">
              {dispute.evidence.length ? (
                <ul className="space-y-1">
                  {dispute.evidence.map((e) => (
                    <li key={e} className="break-all">
                      {e}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Detail>
          </dl>
          {dispute.events.length > 0 && (
            <>
              <h3 className="mt-5 text-xs font-bold tracking-wide text-slate uppercase">Timeline</h3>
              <ol className="mt-2 space-y-3 border-l border-line pl-4">
                {dispute.events.map((e, i) => (
                  <li key={i} className="text-sm">
                    <span className="text-slate">
                      {when(e.at)} · {e.source}
                    </span>
                    <span className="block">{e.text}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </Sheet>
      )}

      {credit && (
        <Sheet title={CREDIT_KINDS[credit.kind] ?? credit.kind} onClose={() => setCredit(null)}>
          <p className={cx('font-display text-3xl font-semibold tabular', credit.amount < 0 ? 'text-ink' : 'text-calm')}>{credits(credit.amount)}</p>
          <p className="mt-1 text-sm text-slate">
            {credit.bucket === 'bought' ? 'Bought credits' : 'Welcome credits'} · {when(credit.at)}
          </p>
          <dl className="mt-4 divide-y divide-line">
            <Detail label="Member">{credit.user && `${credit.user.name} (@${credit.user.handle})`}</Detail>
            <Detail label="Challenge">
              {credit.challenge && (
                <Link to={`/challenges?c=${credit.challenge.slug}`} className="text-cobalt hover:underline">
                  {credit.challenge.title}
                </Link>
              )}
            </Detail>
            <Detail label="Type">{credit.kind}</Detail>
            <Detail label="Ledger reference">
              <span className="font-mono text-[13px]">{credit.ref}</span>
            </Detail>
            <Detail label="Entry id">
              <span className="font-mono text-[13px]">{credit.id}</span>
            </Detail>
          </dl>
        </Sheet>
      )}
    </div>
  )
}

export default History
