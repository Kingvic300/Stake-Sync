import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { Avatar, Button, PageHeader, ProviderMark, Tag } from '../components/ui'
import type { AdminUser } from '../data/admin'
import type { Provider } from '../data/types'
import { cx, cr } from '../lib/format'
import { inputClass } from '../lib/styles'
import { api } from '../lib/api'
import { useAdminApi } from '../lib/useAdminApi'
import { useCounts } from '../lib/useCounts'
import { PanelSkeleton } from '../components/Skeleton'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Filter = 'all' | 'risk' | 'restricted' | 'basic'
type Act = 'restrict' | 'suspend'

export function Users() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [acting, setActing] = useState<Act | null>(null)
  const toast = useToast()
  // Search waits for a pause in typing instead of calling the API on every key.
  const [query, setQuery] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300)
    return () => clearTimeout(t)
  }, [q])
  const page = usePaged<AdminUser>(`/admin/users${query ? `?q=${encodeURIComponent(query)}` : ''}`, { limit: 50, notify: true })
  const { data: users, loading, refresh } = page
  // A deep link (/users?u=handle) can name someone outside the loaded pages: look them up directly.
  const wanted = params.get('u')
  const direct = useAdminApi<{ items: AdminUser[] }>(wanted && users && !users.some((u) => u.person.handle === wanted) ? `/admin/users?q=${encodeURIComponent(wanted)}&limit=5` : null).data?.items
  const { data: counts, refresh: refreshCounts } = useCounts()
  const open = users?.find((u) => u.person.handle === wanted) ?? direct?.find((u) => u.person.handle === wanted)

  const matches = (u: AdminUser, f: Filter) => {
    if (f === 'risk') return u.risk >= 50
    if (f === 'restricted') return u.status !== 'Active'
    if (f === 'basic') return u.level === 'Basic'
    return true
  }
  const list = (users ?? []).filter((u) => matches(u, filter))
  // While searching, chips count the matches; otherwise platform totals where the API has them.
  const chipCount = (f: Filter) => {
    if (!users) return undefined
    if (!query && counts && f === 'all') return counts.users.total
    if (!query && counts && f === 'restricted') return counts.users.restricted + counts.users.suspended
    return users.filter((u) => matches(u, f)).length
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Users"
        intro={
          <>
            Everyone on Stake-Sync. Open a person to see their accounts, challenges and risk, and take action.
            {counts && (
              <span className="mt-2 block text-base tabular">
                {counts.users.total.toLocaleString('en-US')} {counts.users.total === 1 ? 'person' : 'people'}, {counts.users.newThisWeek.toLocaleString('en-US')} joined this week
                {counts.users.restricted + counts.users.suspended ? `, ${(counts.users.restricted + counts.users.suspended).toLocaleString('en-US')} restricted or suspended` : ''}.
              </span>
            )}
          </>
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative flex-1 sm:max-w-sm">
          <span className="sr-only">Search users</span>
          <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, username or email" className={cx(inputClass, 'pl-11')} />
        </label>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'Everyone'],
              ['risk', 'High risk'],
              ['restricted', 'Restricted'],
              ['basic', 'Basic level'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', filter === k ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
            >
              {l}
              {chipCount(k) !== undefined && <span className="ml-1.5 tabular opacity-70">{chipCount(k)!.toLocaleString('en-US')}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 overflow-x-auto rounded-3xl bg-surface">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="px-5 py-3 font-normal">Person</th>
              <th className="hidden py-3 font-normal lg:table-cell">Level</th>
              <th className="hidden py-3 text-right font-normal xl:table-cell">Active</th>
              <th className="hidden py-3 text-right font-normal xl:table-cell">Finished</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Staked</th>
              <th className="py-3 pl-6 font-normal">Risk</th>
              <th className="px-5 py-3 font-normal">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? <tr><td colSpan={7} className="px-5 py-4"><PanelSkeleton rows={4} /></td></tr> : list.map((u) => (
              <tr key={u.person.handle} className="cursor-pointer hover:bg-ground" onClick={() => setParams({ u: u.person.handle })}>
                <td className="px-5 py-3">
                  <button type="button" className="flex items-center gap-3 text-left" onClick={() => setParams({ u: u.person.handle })}>
                    <Avatar person={u.person} size={32} />
                    <span>
                      <span className="block font-semibold">{u.person.name}</span>
                      <span className="block max-w-[16rem] truncate text-sm text-slate">{u.email ?? 'No email'}</span>
                    </span>
                  </button>
                </td>
                <td className="hidden py-3 lg:table-cell">{u.level}</td>
                <td className="hidden py-3 text-right tabular xl:table-cell">{u.active}</td>
                <td className="hidden py-3 text-right tabular xl:table-cell">{u.completed}</td>
                <td className="hidden py-3 text-right tabular md:table-cell">{cr(u.staked)}</td>
                <td className="py-3 pl-6">
                  <RiskPill n={u.risk} />
                </td>
                <td className="px-5 py-3">
                  <Tag tone={u.status === 'Active' ? 'plain' : 'gold'}>{u.status}</Tag>
                </td>
              </tr>
            ))}
            {page.hasMore && <tr><td colSpan={99} className="py-3"><LoadMore list={page} className="" /></td></tr>}
          </tbody>
        </table>
        {!loading && list.length === 0 && <p className="px-5 py-10 text-center text-slate">No one matches. Try a different search or filter.</p>}
      </div>
      {!loading && !query && users && counts && counts.users.total > users.length && (
        <p className="mt-3 text-sm text-slate tabular">
          Showing the newest {users.length.toLocaleString('en-US')} of {counts.users.total.toLocaleString('en-US')} people. Search to find anyone else.
        </p>
      )}

      {open && !acting && <UserSheet u={open} onClose={() => setParams({})} onAct={setActing} />}
      {open && acting && (
        <ReasonSheet
          title={acting === 'restrict' ? `Restrict @${open.person.handle}` : `Suspend @${open.person.handle}`}
          confirm={acting === 'restrict' ? 'Restrict account' : 'Suspend account'}
          tone="danger"
          fourEyes
          effect={
            acting === 'restrict'
              ? `${open.person.name} can’t join new challenges while their account is under review. Active stakes stay in escrow.`
              : `${open.person.name} can’t log in. Active stakes stay in escrow and settle by each challenge’s rules.`
          }
          onConfirm={(reason) => {
            void api(`/admin/users/${open.person.handle}/${acting}`, { method: 'POST', body: { reason } }).then(() => {
              toast({ tone: 'info', title: 'Sent for a second approval', body: `@${open.person.handle}` })
              refresh()
              refreshCounts()
            }).catch((e) => toast({ tone: 'error', title: 'Couldn’t submit account action', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setActing(null)}
        />
      )}
    </div>
  )
}

function RiskPill({ n }: { n: number }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-sm font-semibold tabular', n >= 80 ? 'text-miss' : n >= 50 ? 'text-gold-ink' : 'text-calm')}>
      <span className={cx('size-2 rounded-full', n >= 80 ? 'bg-miss' : n >= 50 ? 'bg-gold' : 'bg-calm')} />
      {n}
    </span>
  )
}

function UserSheet({ u, onClose, onAct }: { u: AdminUser; onClose: () => void; onAct: (a: Act) => void }) {
  return (
    <Sheet title={u.person.name} onClose={onClose} width={560}>
      <div className="flex items-center gap-4">
        <Avatar person={u.person} size={56} />
        <div>
          <div className="text-slate">@{u.person.handle}</div>
          <div className="text-sm text-slate">
            {u.email}, joined {new Date(u.joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
          </div>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
        {[
          ['Level', u.level],
          ['Active', String(u.active)],
          ['Finished', String(u.completed)],
          ['Staked now', cr(u.staked)],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface p-3.5">
            <dt className="text-xs text-slate">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex items-center justify-between rounded-2xl bg-ground px-4 py-3">
        <span className="text-[15px]">Risk score</span>
        <RiskPill n={u.risk} />
      </div>
      <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Connected for verification</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {(u.connections ?? []).map((c) => (
          <li key={c.provider} className="flex items-center justify-between gap-3 rounded-2xl bg-ground px-4 py-2.5 text-[15px]">
            <span className="inline-flex items-center gap-2 font-semibold">
              <ProviderMark provider={c.provider as Provider} size={14} /> {c.provider}
            </span>
            <span className="font-mono text-sm">{c.username}</span>
          </li>
        ))}
        {u.accounts.filter((a) => !(u.connections ?? []).some((c) => c.provider === a)).map((a) => (
          <li key={a} className="inline-flex items-center gap-2 rounded-full bg-ground px-3 py-1.5 text-sm font-semibold">
            <ProviderMark provider={a} size={14} /> {a}
          </li>
        ))}
      </ul>
      <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Socials</h3>
      <SocialList socials={u.socials} />
      <UserDetailExtras handle={u.person.handle} />
      <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Actions</h3>
      <div className="mt-2 grid gap-2">
        <Button variant="secondary" onClick={() => onAct('restrict')}>
          Restrict account
        </Button>
        <Button variant="secondary" className="text-[oklch(52%_0.19_23)]" onClick={() => onAct('suspend')}>
          Suspend account
        </Button>
      </div>
      <p className="mt-4 text-sm text-slate">No admin action can move this person’s staked credits.</p>
    </Sheet>
  )
}

type UserDetailExtra = {
  signals: { at: string; kind: string; detail: string; weight: number }[]
  flags: { id: string; status: string; score: number; at: string }[]
  wallets: { address: string; kind: string; fundedBy: string | null }[]
  challenges: {
    id: string
    title: string
    status: string
    stake: number
    joinFee: number
    penalty: number
    claimable: number
    claimed: boolean
    leaveFee: number
    leftAt: string | null
    rank: number | null
    progress: number
    freezeUsed: boolean
    completed: number
    missed: number
    excused: number
    settled: boolean
  }[]
}

/** Wallets and challenges for one user, from the admin detail endpoint. */
function UserDetailExtras({ handle }: { handle: string }) {
  const { data } = useAdminApi<UserDetailExtra>(`/admin/users/${encodeURIComponent(handle)}`)
  if (!data) return null
  return (
    <>
      {data.flags.length > 0 && (
        <>
          <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Risk flags</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.flags.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 rounded-2xl bg-ground px-4 py-2.5 text-sm">
                <span className="font-semibold">{f.status}, score {f.score}</span>
                <span className="text-slate">{new Date(f.at).toLocaleString('en-US')}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.signals.length > 0 && (
        <>
          <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Risk signals</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.signals.map((sg, i) => (
              <li key={`${sg.at}-${i}`} className="rounded-2xl bg-ground px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{sg.kind}, weight {sg.weight}</span>
                  <span className="text-slate">{new Date(sg.at).toLocaleString('en-US')}</span>
                </div>
                <div className="text-slate">{sg.detail}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.wallets.length > 0 && (
        <>
          <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Wallets</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.wallets.map((w) => (
              <li key={w.address} className="rounded-2xl bg-ground px-4 py-2.5 text-sm">
                <div className="font-mono break-all">{w.address}</div>
                <div className="text-slate">{w.kind}{w.fundedBy ? `, funded by ${w.fundedBy}` : ''}</div>
              </li>
            ))}
          </ul>
        </>
      )}
      {data.challenges.length > 0 && (
        <>
          <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Challenges</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {data.challenges.map((c) => (
              <li key={c.id} className="rounded-2xl bg-ground px-4 py-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-semibold">{c.title}</span>
                  <span className="text-slate">{c.status}{c.rank ? `, #${c.rank}` : ''}</span>
                </div>
                <div className="mt-1 text-slate">
                  Stake {cr(c.stake)}, join fee {cr(c.joinFee)}, penalty {cr(c.penalty)}, claimable {cr(c.claimable)}{c.claimed ? ' (claimed)' : ''}, leave fee {cr(c.leaveFee)}
                </div>
                <div className="mt-1 text-slate">
                  {c.completed} done, {c.missed} missed, {c.excused} excused, progress {c.progress}{c.freezeUsed ? ', freeze used' : ''}{c.settled ? ', settled' : ''}{c.leftAt ? `, left ${new Date(c.leftAt).toLocaleDateString('en-US')}` : ''}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

const SOCIAL_LINKS = [
  { key: 'x', label: 'X', url: (h: string) => `https://x.com/${h}`, shown: (h: string) => `@${h}` },
  { key: 'linkedin', label: 'LinkedIn', url: (h: string) => `https://www.linkedin.com/in/${h}`, shown: (h: string) => h },
  { key: 'instagram', label: 'Instagram', url: (h: string) => `https://www.instagram.com/${h}`, shown: (h: string) => `@${h}` },
] as const

/** Social handles the person saved on their profile, each linking to the profile. */
function SocialList({ socials }: { socials?: AdminUser['socials'] }) {
  const given = SOCIAL_LINKS.flatMap((s) => {
    const h = socials?.[s.key]
    return h ? [{ ...s, handle: h }] : []
  })
  if (!given.length) return <p className="mt-2 text-sm text-slate">None saved.</p>
  return (
    <ul className="mt-2 flex flex-col gap-2">
      {given.map((s) => (
        <li key={s.key} className="flex items-center justify-between gap-3 rounded-2xl bg-ground px-4 py-2.5 text-[15px]">
          <span className="font-semibold">{s.label}</span>
          <a href={s.url(s.handle)} target="_blank" rel="noopener noreferrer" className="font-mono text-sm underline underline-offset-2">
            {s.shown(s.handle)}
          </a>
        </li>
      ))}
    </ul>
  )
}
