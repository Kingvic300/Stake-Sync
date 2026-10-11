import { ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { ReasonSheet } from '../components/ReasonSheet'
import { Select } from '../components/Select'
import { Button, Field, PageHeader, ProviderMark } from '../components/ui'
import type { Provider } from '../data/types'
import { useAdminAuth } from '../auth/context'
import { OUTAGE_ROLES } from '../auth/roles'
import { statusStyle } from '../lib/adminStyles'
import { cx } from '../lib/format'
import { providerLabel } from '../lib/providers'
import { inputClass } from '../lib/styles'
import { stamp } from '../lib/time'
import { useAdmin } from '../state/context'
import { useToast } from '../toast/context'

const PROVIDERS: Provider[] = ['GitHub', 'Solana', 'LeetCode', 'Codeforces', 'WakaTime', 'Camera', 'Health', 'Photo']
const localInput = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function Health() {
  const { providers, outages, declareOutage, endOutage, loading } = useAdmin()
  const { session } = useAdminAuth()
  const canDeclare = Boolean(session && OUTAGE_ROLES.includes(session.role))
  const toast = useToast()
  const [provider, setProvider] = useState<Provider>('Solana')
  const [from, setFrom] = useState(() => localInput(new Date(Date.now() - 60 * 60_000)))
  const [to, setTo] = useState(() => localInput(new Date()))
  const [confirming, setConfirming] = useState(false)
  const [ending, setEnding] = useState<string | null>(null)
  const hours = (new Date(to).getTime() - new Date(from).getTime()) / 3_600_000
  const valid = hours > 0 && hours <= 72

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Verification health" intro="Current provider health and recorded incidents. Declare an outage when an external provider failure could affect user results." />
      {loading ? <div className="h-48 rounded-3xl bg-surface ring-1 ring-line/70" /> : providers.length === 0 ? <div className="rounded-3xl bg-surface px-6 py-12 text-center text-slate ring-1 ring-line/70">No provider health data yet.</div> : <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{providers.map((p) => {
        const name = providerLabel(p.provider)
        const st = statusStyle[p.status]
        return <li key={p.provider} className={cx('rounded-3xl bg-surface p-5 ring-1', p.status === 'operational' ? 'ring-line/70' : 'ring-gold/50')}><div className="flex items-center justify-between"><span className="flex items-center gap-2.5 font-semibold"><ProviderMark provider={name} size={20} />{name}</span><span className={cx('inline-flex items-center gap-1.5 text-xs font-bold', st.text)}><span className={cx('size-2 rounded-full', st.dot)} />{st.label}</span></div><dl className="mt-4 grid grid-cols-3 gap-2 text-sm"><div><dt className="text-slate">Verified</dt><dd className="font-display text-lg font-semibold tabular">{p.calls ? `${p.success}%` : '–'}</dd></div><div><dt className="text-slate">Latency</dt><dd className="font-display text-lg font-semibold tabular">{p.calls && p.latency ? `${(p.latency / 1000).toFixed(1)}s` : '–'}</dd></div><div><dt className="text-slate">Retrying</dt><dd className="font-display text-lg font-semibold tabular">{p.retrying}</dd></div></dl><p className="mt-3 text-sm text-slate">{p.incident?.reason ?? (p.calls ? `${p.calls} checks recorded in the last hour.` : 'No checks recorded in the last hour.')}</p></li>
      })}</ul>}

      <div className="mt-8 grid gap-5 xl:grid-cols-2">
        <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7"><h2 className="text-xl font-bold">Declare an outage</h2><p className="mt-1 text-[15px] text-slate">Affected unsettled checks are marked as protected so a provider failure does not count as a miss.</p><div className="mt-5 space-y-4"><Field label="Source"><Select label="Source" value={provider} onChange={setProvider} options={PROVIDERS.map((p) => ({ value: p, label: p, icon: <ProviderMark provider={p} size={16} /> }))} /></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="From"><input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} /></Field><Field label="To"><input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} /></Field></div><p className={cx('rounded-2xl p-4 text-[15px]', valid ? 'bg-calm-soft text-calm' : 'bg-miss-soft text-miss')}>{valid ? <span className="flex items-center gap-2"><ShieldCheck size={18} /> Choose a specific provider incident window up to 72 hours.</span> : 'Choose a window between a few minutes and 72 hours.'}</p>{!canDeclare && <p className="text-sm text-slate">Declaring outages is limited to super admins and risk analysts.</p>}<Button className="w-full" disabled={!valid || !canDeclare} onClick={() => setConfirming(true)}>Declare outage</Button></div></section>

        <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7"><h2 className="text-xl font-bold">Outage history</h2>{outages.length ? <ul className="mt-4 divide-y divide-line">{outages.map((o) => <li key={o.id} className="flex flex-wrap items-center gap-3 py-3"><ProviderMark provider={providerLabel(o.provider)} size={18} /><div className="min-w-0 flex-1"><div className="font-semibold">{providerLabel(o.provider)} · {o.status}</div><div className="text-sm text-slate">{stamp(o.startsAt)} to {o.endsAt ? stamp(o.endsAt) : 'ongoing'} · {o.protectedCount} checks protected</div><div className="text-sm text-slate">{o.reason}</div></div>{!o.endsAt && canDeclare && <Button size="sm" variant="secondary" onClick={() => setEnding(o.id)}>End outage</Button>}</li>)}</ul> : <p className="mt-4 text-sm text-slate">No outages recorded.</p>}</section>
      </div>
      {confirming && canDeclare && <ReasonSheet title={`Declare a ${provider} outage`} confirm="Declare outage" presets={['Provider status page reports an incident', 'Error rate above threshold', 'Users reporting missing data']} effect={`Checks from ${provider} between ${from.replace('T', ' ')} and ${to.replace('T', ' ')} will be protected from penalties where they have not settled.`} onConfirm={(reason) => void declareOutage({ provider, from: new Date(from).toISOString(), to: new Date(to).toISOString(), reason }).then((ok) => ok && toast({ title: `${provider} outage declared`, body: 'Affected unsettled checks are protected.' }))} onClose={() => setConfirming(false)} />}
      {ending && canDeclare && <ReasonSheet title="End this outage" confirm="End outage" effect="New checks will use the provider’s current health status. The incident remains in the history." onConfirm={(reason) => void endOutage(ending, reason).then((ok) => ok && toast({ title: 'Outage ended' }))} onClose={() => setEnding(null)} />}
    </div>
  )
}
