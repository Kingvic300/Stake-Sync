import { AlertTriangle, Check, Clock, Lock } from 'lucide-react'
import { PageHeader, Tag } from '../components/ui'
import { cx, usd } from '../lib/format'
import { timeAgo } from '../lib/time'
import { useAdminResource } from '../lib/useAdminResource'

interface EscrowData {
  challenges: {
    id: string
    title: string
    vault: string
    onChain: number | null
    expected: number
    matches: boolean | null
    settlement: null | { status: 'Ready to settle' | 'Waiting for disputes' | 'Settled'; finishers: number; returned: number; rewards: number; forfeited: number; checks: string[] }
  }[]
  alerts: { id: string; at: string; kind: string; detail: string; amount: number; severity: 'High' | 'Medium' | 'Low'; signature: string | null }[]
  program: { id: string; cluster: string; adminCanWithdraw: boolean }
}

const EMPTY_ESCROW: EscrowData = { challenges: [], alerts: [], program: { id: '', cluster: '', adminCanWithdraw: false } }

/** Read-only by design: admins can see escrow and settlement state, but cannot move funds. */
export function Escrow() {
  const { data, loading } = useAdminResource<EscrowData>('/admin/escrow', EMPTY_ESCROW)
  const expected = data.challenges.reduce((sum, c) => sum + c.expected, 0)
  const onChain = data.challenges.reduce((sum, c) => sum + (c.onChain ?? 0), 0)
  const settlements = data.challenges.filter((c) => c.settlement)
  const ready = settlements.filter((c) => c.settlement?.status === 'Ready to settle').length

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Escrow and settlements" intro="Money held by the escrow program, read from the chain. This page is view only." />
      <div className="flex items-start gap-3 rounded-2xl bg-ink p-5 text-white"><Lock size={20} className="mt-0.5 shrink-0 text-gold" /><p className="text-[15px] text-white/80"><span className="font-semibold text-white">No admin role can move escrowed funds.</span> Stakes and sponsor pools are released by the program using the rules locked when each challenge started.</p></div>
      {loading ? <div className="mt-6 h-32 rounded-3xl bg-surface ring-1 ring-line/70" /> : <dl className="mt-6 grid grid-cols-2 overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70 lg:grid-cols-4">{[['Expected in vaults', usd(expected)], ['Read on chain', usd(onChain)], ['Vaults tracked', String(data.challenges.length)], ['Ready to settle', String(ready)]].map(([label, value], i) => <div key={label} className={cx('p-5', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line lg:border-t-0', i === 2 && 'lg:border-l')}><dt className="text-sm text-slate">{label}</dt><dd className="mt-1 font-display text-3xl font-bold tabular">{value}</dd></div>)}</dl>}
      <h2 className="mt-10 text-2xl font-bold">Settlement queue</h2>
      {loading ? <div className="mt-4 h-48 rounded-3xl bg-surface ring-1 ring-line/70" /> : settlements.length === 0 ? <div className="mt-4 rounded-3xl bg-surface px-6 py-12 text-center text-slate ring-1 ring-line/70">No challenges are ready for settlement.</div> : <ul className="mt-4 grid gap-4 lg:grid-cols-3">{settlements.map(({ id, title, settlement }) => settlement && <li key={id} className="rounded-3xl bg-surface p-5 ring-1 ring-line/70"><div className="flex items-start justify-between gap-3"><h3 className="font-sans text-lg font-semibold">{title}</h3><Tag tone={settlement.status === 'Ready to settle' ? 'cobalt' : settlement.status === 'Settled' ? 'plain' : 'gold'}>{settlement.status}</Tag></div><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-slate">Finishers</dt><dd className="font-display text-lg font-semibold tabular">{settlement.finishers}</dd></div><div><dt className="text-slate">Stakes returned</dt><dd className="font-display text-lg font-semibold tabular">{usd(settlement.returned)}</dd></div><div><dt className="text-slate">Rewards</dt><dd className="font-display text-lg font-semibold text-gold-ink tabular">{usd(settlement.rewards)}</dd></div><div><dt className="text-slate">Forfeited</dt><dd className="font-display text-lg font-semibold tabular">{usd(settlement.forfeited)}</dd></div></dl><ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">{settlement.checks.map((check) => <li key={check} className="flex items-start gap-2">{settlement.status === 'Waiting for disputes' ? <Clock size={15} className="mt-0.5 text-gold-ink" /> : <Check size={15} strokeWidth={3} className="mt-0.5 text-calm" />}{check}</li>)}</ul></li>)}</ul>}
      <div className="mt-10 grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <section className="overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70"><h2 className="p-5 text-xl font-bold sm:px-6">Vault balances</h2><table className="w-full text-[15px]"><thead><tr className="border-y border-line text-left text-sm text-slate"><th className="px-5 py-3 font-normal sm:px-6">Challenge</th><th className="hidden py-3 font-normal md:table-cell">Vault</th><th className="py-3 text-right font-normal">On chain</th><th className="px-5 py-3 text-right font-normal sm:px-6">Expected</th></tr></thead><tbody className="divide-y divide-line">{data.challenges.map((c) => <tr key={c.id}><td className="px-5 py-3 font-semibold sm:px-6">{c.title}</td><td className="hidden py-3 text-slate tabular md:table-cell">{c.vault}</td><td className="py-3 text-right tabular">{c.onChain === null ? 'Unavailable' : usd(c.onChain)}</td><td className="px-5 py-3 text-right tabular sm:px-6"><span className="inline-flex items-center gap-2">{usd(c.expected)}{c.matches === false && <AlertTriangle size={15} className="text-miss" aria-label="Balance mismatch" />}</span></td></tr>)}</tbody></table>{data.challenges.length === 0 && !loading && <p className="px-5 py-10 text-center text-slate">No on-chain escrow vaults found.</p>}</section>
        <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-6"><h2 className="text-xl font-bold">Recent alerts</h2>{data.alerts.length ? <ul className="mt-4 space-y-3">{data.alerts.map((alert) => <li key={alert.id} className="rounded-2xl bg-ground p-4"><div className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} className={alert.severity === 'High' ? 'text-miss' : alert.severity === 'Medium' ? 'text-gold-ink' : 'text-slate'} />{alert.kind}</span><span className="text-xs text-slate">{timeAgo(alert.at)}</span></div><p className="mt-1 text-[15px] text-slate">{alert.detail}</p>{alert.signature && <p className="mt-2 truncate text-xs text-slate">Signature: {alert.signature}</p>}</li>)}</ul> : <p className="mt-4 text-sm text-slate">No recent escrow alerts.</p>}</section>
      </div>
      <p className="mt-6 text-sm text-slate">Program {data.program.id || 'unavailable'} · {data.program.cluster || 'cluster unavailable'} · Admin can withdraw: {data.program.adminCanWithdraw ? 'yes' : 'no'}</p>
    </div>
  )
}
