import { AlertTriangle, Lock } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { Button, PageHeader, ProviderMark, Tag } from '../components/ui'
import type { AdminChallenge } from '../data/admin'
import { useAdminAuth } from '../auth/context'
import { CHALLENGE_ROLES } from '../auth/roles'
import { api } from '../lib/api'
import { cx, usd } from '../lib/format'
import { useAdminResource } from '../lib/useAdminResource'
import { useToast } from '../toast/context'

type Filter = 'all' | 'live' | 'flagged' | 'settling'
const EMPTY_CHALLENGES: AdminChallenge[] = []

export function Challenges() {
  const { session } = useAdminAuth()
  const canManage = Boolean(session && CHALLENGE_ROLES.includes(session.role))
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [pauseTarget, setPauseTarget] = useState<AdminChallenge | null>(null)
  const { data: challenges, loading, refresh } = useAdminResource<AdminChallenge[]>('/admin/challenges', EMPTY_CHALLENGES)
  const toast = useToast()
  const selected = challenges.find((c) => c.id === params.get('c'))
  const list = challenges.filter((c) =>
    filter === 'live' ? c.status === 'Live' || c.status === 'Open' : filter === 'flagged' ? Boolean(c.flagged) : filter === 'settling' ? c.status === 'Settling' : true,
  )

  async function resume(c: AdminChallenge) {
    try {
      await api(`/admin/challenges/${c.id}/pause`, { method: 'DELETE' })
      toast({ title: 'Joining resumed', body: c.title })
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t resume joining', body: e instanceof Error ? e.message : 'Please try again.' })
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Challenges" intro="Every challenge on the platform. Rules are locked once people join, so admins can pause new joins but never edit them." />
      <div className="flex flex-wrap gap-1">
        {([['all', 'All'], ['live', 'Open or live'], ['flagged', `Flagged (${challenges.filter((c) => c.flagged).length})`], ['settling', 'Settling']] as const).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', filter === key ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate/40')}>
            {label}
          </button>
        ))}
      </div>
      {loading ? <div className="mt-5 h-64 rounded-3xl bg-surface ring-1 ring-line/70" /> : list.length === 0 ? (
        <div className="mt-5 rounded-3xl bg-surface px-6 py-12 text-center text-slate ring-1 ring-line/70">No challenges found.</div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70">
          <table className="w-full text-[15px]">
            <thead><tr className="border-b border-line text-left text-sm text-slate"><th className="px-5 py-3 font-normal">Challenge</th><th className="py-3 font-normal">Status</th><th className="py-3 text-right font-normal">People</th><th className="hidden py-3 text-right font-normal md:table-cell">In escrow</th><th className="hidden py-3 text-right font-normal lg:table-cell">Sponsor pool</th><th className="hidden py-3 text-right font-normal xl:table-cell">Auto-verified</th><th className="px-5 py-3 text-right font-normal">Disputes</th></tr></thead>
            <tbody className="divide-y divide-line">
              {list.map((c) => (
                <tr key={c.id} className="cursor-pointer hover:bg-ground/60" onClick={() => setParams({ c: c.id })}>
                  <td className="px-5 py-3"><button type="button" className="text-left"><span className="flex items-center gap-2 font-semibold">{c.title}{c.flagged && <AlertTriangle size={15} className="text-gold-ink" aria-label="Flagged" />}</span><span className="flex items-center gap-1.5 text-sm text-slate">{c.providers.map((p) => <ProviderMark key={p} provider={p as never} size={12} />)}{c.host}</span></button></td>
                  <td className="py-3"><Tag tone={c.status === 'Paused' ? 'gold' : c.status === 'Live' ? 'cobalt' : 'plain'}>{c.status === 'Paused' ? 'Joining paused' : c.status}</Tag></td>
                  <td className="py-3 text-right tabular">{c.participants.toLocaleString('en-US')}</td><td className="hidden py-3 text-right tabular md:table-cell">{usd(c.escrow)}</td><td className="hidden py-3 text-right text-gold-ink tabular lg:table-cell">{c.sponsor ? usd(c.sponsor) : '–'}</td><td className="hidden py-3 text-right tabular xl:table-cell">{c.verifyRate}%</td><td className="px-5 py-3 text-right tabular">{c.disputes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {selected && <ChallengeSheet c={selected} canManage={canManage} onClose={() => setParams({})} onPause={() => setPauseTarget(selected)} onResume={() => void resume(selected)} />}
      {pauseTarget && <ReasonSheet title="Pause new joins" confirm="Pause joining" presets={['Under risk review', 'Misleading description', 'Host asked us to']} effect="Nobody new can join. Everyone already in continues under the same rules, and their stakes are untouched." onConfirm={(reason) => void api(`/admin/challenges/${pauseTarget.id}/pause`, { method: 'POST', body: { reason } }).then(() => { toast({ title: 'Joining paused', body: pauseTarget.title }); refresh() }).catch((e) => toast({ tone: 'error', title: 'Couldn’t pause joining', body: e instanceof Error ? e.message : 'Please try again.' }))} onClose={() => setPauseTarget(null)} />}
    </div>
  )
}

function ChallengeSheet({ c, canManage, onClose, onPause, onResume }: { c: AdminChallenge; canManage: boolean; onClose: () => void; onPause: () => void; onResume: () => void }) {
  const paused = c.status === 'Paused'
  return (
    <Sheet title={c.title} onClose={onClose} width={560}>
      <p className="text-slate">Hosted by {c.host}</p>
      {c.flagged && <p className="mt-4 flex items-start gap-2.5 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{c.flagged}</p>}
      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line ring-1 ring-line">{[['Participants', c.participants.toLocaleString('en-US')], ['In escrow', usd(c.escrow)], ['Sponsor pool', c.sponsor ? usd(c.sponsor) : 'None'], ['Auto-verified', `${c.verifyRate}%`]].map(([k, v]) => <div key={k} className="bg-surface p-4"><dt className="text-sm text-slate">{k}</dt><dd className="font-display text-xl font-semibold tabular">{v}</dd></div>)}</dl>
      <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-ground px-4 py-3"><span className="flex items-center gap-2 text-[15px]"><Lock size={16} className="text-slate" /> Escrow account</span><span className="font-display font-semibold tabular">{c.address}</span></div>
      <p className="mt-3 text-sm text-slate">The rules and money are controlled by the program. Admin tools can’t edit either.</p>
      {canManage && <Button variant="secondary" className="mt-6 w-full" onClick={paused ? onResume : onPause}>{paused ? 'Resume joining' : 'Pause new joins'}</Button>}
    </Sheet>
  )
}
