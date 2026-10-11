import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { Avatar, Button, PageHeader, ProviderMark, Tag } from '../components/ui'
import type { AdminUser } from '../data/admin'
import { useAdminAuth } from '../auth/context'
import { RISK_ROLES } from '../auth/roles'
import { api } from '../lib/api'
import { cx, usd } from '../lib/format'
import { providerLabel } from '../lib/providers'
import { inputClass } from '../lib/styles'
import { useAdminResource } from '../lib/useAdminResource'
import { useToast } from '../toast/context'

type Filter = 'all' | 'risk' | 'restricted' | 'basic'
type Act = 'suspend' | 'reinstate'
interface UserDetail extends AdminUser {
  signals: { at: string; kind: string; detail: string; weight: number }[]
  flags: { id: string; status: string; score: number; at: string }[]
  challenges: { id: string; title: string; status: string; stake: number; completed: number; missed: number }[]
  wallets: { address: string; kind: string; fundedBy: string | null }[]
}
const EMPTY_USERS: AdminUser[] = []

export function Users() {
  const { session } = useAdminAuth()
  const canManage = Boolean(session && RISK_ROLES.includes(session.role))
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [acting, setActing] = useState<Act | null>(null)
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const toast = useToast()
  const path = q.trim() ? `/admin/users?q=${encodeURIComponent(q.trim())}` : '/admin/users'
  const { data: users, loading, refresh } = useAdminResource<AdminUser[]>(path, EMPTY_USERS)
  const handle = params.get('u')

  useEffect(() => {
    if (!handle) { setDetail(null); return }
    const ctrl = new AbortController()
    api<UserDetail>(`/admin/users/${encodeURIComponent(handle)}`, { signal: ctrl.signal })
      .then(setDetail)
      .catch((e) => !ctrl.signal.aborted && toast({ tone: 'error', title: 'Couldn’t load user details', body: e instanceof Error ? e.message : 'Please try again.' }))
    return () => ctrl.abort()
  }, [handle, toast])

  const list = users.filter((u) => {
    if (filter === 'risk') return u.risk >= 50
    if (filter === 'restricted') return u.status !== 'Active'
    if (filter === 'basic') return u.level === 'Basic'
    return true
  })
  const selected = detail ?? users.find((u) => u.person.handle === handle) ?? null

  async function decide(reason: string) {
    if (!selected || !acting) return
    try {
      await api(`/admin/users/${encodeURIComponent(selected.person.handle)}/${acting}`, { method: 'POST', body: { reason } })
      toast({ title: acting === 'suspend' ? 'Sent for a second approval' : 'Account reinstated', body: `@${selected.person.handle}` })
      refresh()
      setDetail(null)
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t update account', body: e instanceof Error ? e.message : 'Please try again.' })
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Users" intro="Search user accounts, verification connections, challenges and risk history. Account actions are recorded." />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center"><label className="relative flex-1 sm:max-w-sm"><span className="sr-only">Search users</span><Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, username or email" className={cx(inputClass, 'pl-11')} /></label><div className="flex flex-wrap gap-1">{([['all', 'Everyone'], ['risk', 'High risk'], ['restricted', 'Restricted'], ['basic', 'Basic level']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', filter === key ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate/40')}>{label}</button>)}</div></div>
      <div className="mt-5 overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70"><table className="w-full text-[15px]"><thead><tr className="border-b border-line text-left text-sm text-slate"><th className="px-5 py-3 font-normal">Person</th><th className="hidden py-3 font-normal lg:table-cell">Level</th><th className="hidden py-3 text-right font-normal xl:table-cell">Active</th><th className="hidden py-3 text-right font-normal xl:table-cell">Finished</th><th className="hidden py-3 text-right font-normal md:table-cell">Staked</th><th className="py-3 pl-6 font-normal">Risk</th><th className="px-5 py-3 font-normal">Status</th></tr></thead><tbody className="divide-y divide-line">{list.map((u) => <tr key={u.id} className="cursor-pointer hover:bg-ground/60" onClick={() => setParams({ u: u.person.handle })}><td className="px-5 py-3"><button type="button" className="flex items-center gap-3 text-left"><Avatar person={u.person} size={32} /><span><span className="block font-semibold">{u.person.name}</span><span className="block max-w-[16rem] truncate text-sm text-slate">{u.email}</span></span></button></td><td className="hidden py-3 lg:table-cell">{u.level}</td><td className="hidden py-3 text-right tabular xl:table-cell">{u.active}</td><td className="hidden py-3 text-right tabular xl:table-cell">{u.completed}</td><td className="hidden py-3 text-right tabular md:table-cell">{usd(u.staked)}</td><td className="py-3 pl-6"><RiskPill n={u.risk} /></td><td className="px-5 py-3"><Tag tone={u.status === 'Active' ? 'plain' : 'gold'}>{u.status}</Tag></td></tr>)}</tbody></table>{loading ? <div className="h-20 animate-pulse bg-ground" /> : list.length === 0 && <p className="px-5 py-10 text-center text-slate">No users match this search or filter.</p>}</div>
      {selected && <UserSheet u={selected} loading={!detail && Boolean(handle)} canManage={canManage} onClose={() => setParams({})} onAct={setActing} />}
      {selected && acting && <ReasonSheet title={acting === 'suspend' ? `Suspend @${selected.person.handle}` : `Reinstate @${selected.person.handle}`} confirm={acting === 'suspend' ? 'Send for approval' : 'Reinstate'} tone={acting === 'suspend' ? 'danger' : 'primary'} fourEyes={acting === 'suspend'} effect={acting === 'suspend' ? `${selected.person.name} cannot log in after a second admin approves. Active stakes remain in escrow.` : `${selected.person.name} can use their account again.`} onConfirm={(reason) => void decide(reason)} onClose={() => setActing(null)} />}
    </div>
  )
}

function RiskPill({ n }: { n: number }) {
  return <span className={cx('inline-flex items-center gap-1.5 text-sm font-semibold tabular', n >= 80 ? 'text-miss' : n >= 50 ? 'text-gold-ink' : 'text-calm')}><span className={cx('size-2 rounded-full', n >= 80 ? 'bg-miss' : n >= 50 ? 'bg-gold' : 'bg-calm')} />{n}</span>
}

function UserSheet({ u, loading, canManage, onClose, onAct }: { u: AdminUser | UserDetail; loading: boolean; canManage: boolean; onClose: () => void; onAct: (a: Act) => void }) {
  const detail = u as UserDetail
  return <Sheet title={u.person.name} onClose={onClose} width={600}><div className="flex items-center gap-4"><Avatar person={u.person} size={56} /><div><div className="text-slate">@{u.person.handle}</div><div className="text-sm text-slate">{u.email}, joined {new Date(u.joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</div></div></div><dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line sm:grid-cols-4">{[['Level', u.level], ['Active', String(u.active)], ['Finished', String(u.completed)], ['Staked now', usd(u.staked)]].map(([k, v]) => <div key={k} className="bg-surface p-3.5"><dt className="text-xs text-slate">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl><div className="mt-5 flex items-center justify-between rounded-2xl bg-ground px-4 py-3"><span className="text-[15px]">Risk score</span><RiskPill n={u.risk} /></div><h3 className="mt-6 font-sans text-sm font-semibold text-slate">Connected for verification</h3><ul className="mt-2 flex flex-wrap gap-2">{u.accounts.map((account) => <li key={account} className="inline-flex items-center gap-2 rounded-full bg-ground px-3 py-1.5 text-sm font-semibold"><ProviderMark provider={providerLabel(account)} size={14} />{account}</li>)}</ul>{loading ? <div className="mt-6 h-32 animate-pulse rounded-2xl bg-ground" /> : <><h3 className="mt-6 font-sans text-sm font-semibold text-slate">Recent risk signals</h3><ul className="mt-2 space-y-2">{(detail.signals ?? []).slice(0, 8).map((signal, i) => <li key={`${signal.at}-${i}`} className="rounded-xl bg-ground p-3 text-sm">{signal.detail}<span className="mt-1 block text-xs text-slate">{signal.kind} · weight {signal.weight}</span></li>)}</ul><h3 className="mt-6 font-sans text-sm font-semibold text-slate">Challenges</h3><ul className="mt-2 space-y-2">{(detail.challenges ?? []).map((c) => <li key={c.id} className="flex justify-between gap-3 rounded-xl bg-ground p-3 text-sm"><span>{c.title} · {c.status}</span><span className="shrink-0 text-slate">{c.completed} verified · {c.missed} missed</span></li>)}</ul></>}<p className="mt-4 text-sm text-slate">No admin action can move this person’s escrowed money.</p>{canManage && <><h3 className="mt-6 font-sans text-sm font-semibold text-slate">Actions</h3><div className="mt-2 grid gap-2">{u.status === 'Active' ? <Button variant="secondary" className="text-[oklch(52%_0.19_23)]" onClick={() => onAct('suspend')}>Suspend account</Button> : <Button variant="secondary" onClick={() => onAct('reinstate')}>Reinstate account</Button>}</div></>}</Sheet>
}
