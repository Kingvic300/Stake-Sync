import { AlertTriangle, Lock } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ReasonSheet } from '../components/ReasonSheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Sheet } from '../components/Sheet'
import { Button, PageHeader, ProviderMark, Tag } from '../components/ui'
import type { AdminChallenge, AdminParticipant } from '../data/admin'
import { cr, cx, money, plural } from '../lib/format'
import { api } from '../lib/api'
import { useAdminApi } from '../lib/useAdminApi'
import { useCounts } from '../lib/useCounts'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

/** Credits staked now. Welcome credits are marked: they aren't cashable. Everything runs on credits, so anything else shows a dash. */
const held = (c: AdminChallenge) => (c.currency === 'credits' ? `${money(c.escrow, 'credits')}${c.creditPool === 'welcome' ? ' welcome' : ''}` : '–')
const pool = (c: AdminChallenge) => (c.sponsor && c.currency === 'credits' ? cr(c.sponsor) : '–')

type Filter = 'all' | 'live' | 'flagged' | 'settling' | 'ended'
type Act = 'pause' | 'cancel'
/** Bought credits are real money (cashable); welcome credits are free and can't be cashed out. Other = no stake. */
type Kind = 'any' | 'bought' | 'welcome' | 'other'

export function Challenges() {
  const [params, setParams] = useSearchParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [kind, setKind] = useState<Kind>('any')
  const [acting, setActing] = useState<Act | null>(null)
  // Filters run on the server, so every page of results matches them.
  const qs = new URLSearchParams({ ...(filter !== 'all' ? { filter } : {}), ...(kind !== 'any' ? { kind } : {}) }).toString()
  const page = usePaged<AdminChallenge>(`/admin/challenges${qs ? `?${qs}` : ''}`, { limit: 50, notify: true })
  const { data: challenges, loading, refresh } = page
  const wanted = params.get('c')
  const direct = useAdminApi<{ items: AdminChallenge[] }>(wanted && challenges && !challenges.some((c) => c.id === wanted) ? `/admin/challenges?q=${encodeURIComponent(wanted)}&limit=5` : null).data?.items
  const { data: counts, refresh: refreshCounts } = useCounts()
  const toast = useToast()
  const allChallenges = challenges ?? []
  const open = allChallenges.find((c) => c.id === wanted) ?? direct?.find((c) => c.id === wanted)

  const matches = (c: AdminChallenge, f: Filter) =>
    f === 'live' ? c.status === 'Live' || c.status === 'Open' : f === 'flagged' ? !!c.flagged : f === 'settling' ? c.status === 'Settling' : f === 'ended' ? c.status === 'Ended' : true
  const kindOf = (c: AdminChallenge): Kind => (c.currency !== 'credits' ? 'other' : c.creditPool === 'welcome' ? 'welcome' : 'bought')
  const isKind = (c: AdminChallenge, k: Kind) => k === 'any' || kindOf(c) === k
  // The server already filtered; this only keeps a paused challenge out of "running" while it reloads.
  const list = allChallenges.filter((c) => matches(c, filter) && isKind(c, kind))
  // Per-kind numbers would need a count per kind; only the selected kind shows how many are loaded.
  const kindCount = (k: Kind) => (challenges && k === kind ? allChallenges.length : undefined)
  const total = counts?.challenges.total
  // Chip counts come from the platform totals where they exist; the list itself stops at 300 rows.
  const chipCount: Record<Filter, number | undefined> = {
    all: total,
    live: counts ? counts.challenges.open + counts.challenges.live : undefined,
    flagged: counts?.challenges.paused,
    settling: counts?.challenges.settling,
    ended: counts?.challenges.ended,
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Challenges"
        intro={
          <>
            Every challenge on the platform. Rules are locked once people join, so admins can pause joining or unlist, never edit.
            {counts && (
              <span className="mt-2 block text-base tabular">
                {counts.challenges.total.toLocaleString('en-US')} in total: {counts.challenges.live.toLocaleString('en-US')} live, {counts.challenges.open.toLocaleString('en-US')} open,{' '}
                {counts.challenges.ended.toLocaleString('en-US')} ended{counts.challenges.paused ? `, ${counts.challenges.paused.toLocaleString('en-US')} with joining paused` : ''}.
              </span>
            )}
          </>
        }
      />
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['all', 'All'],
            ['live', 'Open or live'],
            ['flagged', 'Flagged'],
            ['settling', 'Settling'],
            ['ended', 'Ended'],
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
            {chipCount[k] !== undefined && <span className="ml-1.5 tabular opacity-70">{chipCount[k].toLocaleString('en-US')}</span>}
          </button>
        ))}
        <span aria-hidden className="mx-2 my-1 w-px bg-line" />
        {(
          [
            ['any', 'Any stake'],
            ['bought', 'Bought credits'],
            ['welcome', 'Welcome credits'],
            ['other', 'No stake'],
          ] as const
        )
          // The No stake chip shows only once there are such challenges.
          .filter(([k]) => k !== 'other' || kind === 'other' || allChallenges.some((c) => kindOf(c) === 'other'))
          .map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cx('h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', kind === k ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
            >
              {l}
              {kindCount(k) !== undefined && <span className="ml-1.5 tabular opacity-70">{kindCount(k)!.toLocaleString('en-US')}</span>}
            </button>
          ))}
      </div>

      <div className="mt-5 overflow-x-auto rounded-3xl bg-surface">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="px-5 py-3 font-normal">Challenge</th>
              <th className="py-3 font-normal">Status</th>
              <th className="py-3 text-right font-normal">People</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Staked</th>
              <th className="hidden py-3 text-right font-normal lg:table-cell">Sponsor pool</th>
              <th className="hidden py-3 text-right font-normal xl:table-cell">Auto-verified</th>
              <th className="px-5 py-3 text-right font-normal">Disputes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? <tr><td colSpan={7} className="px-5 py-4"><PanelSkeleton rows={5} /></td></tr> : list.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-ground" onClick={() => setParams({ c: c.id })}>
                <td className="px-5 py-3">
                  <button type="button" className="text-left" onClick={() => setParams({ c: c.id })}>
                    <span className="flex items-center gap-2 font-semibold">
                      {c.title}
                      {c.flagged && <AlertTriangle size={15} className="text-gold-ink" aria-label="Flagged" />}
                    </span>
                    <span className="flex items-center gap-1.5 text-sm text-slate">
                      {c.providers.map((p) => (
                        <ProviderMark key={p} provider={p} size={12} />
                      ))}
                      {c.host}
                    </span>
                  </button>
                </td>
                <td className="py-3">
                  <Tag tone={c.status === 'Paused' ? 'gold' : c.status === 'Live' ? 'cobalt' : 'plain'}>{c.status === 'Paused' ? 'Joining paused' : c.status}</Tag>
                </td>
                <td className="py-3 text-right tabular">{c.participants.toLocaleString('en-US')}</td>
                <td className="hidden py-3 text-right tabular md:table-cell">{held(c)}</td>
                <td className="hidden py-3 text-right text-gold-ink tabular lg:table-cell">{pool(c)}</td>
                <td className="hidden py-3 text-right tabular xl:table-cell">{c.verifyRate}%</td>
                <td className="px-5 py-3 text-right tabular">{c.disputes}</td>
              </tr>
            ))}
            {page.hasMore && <tr><td colSpan={99} className="py-3"><LoadMore list={page} className="" /></td></tr>}
          </tbody>
        </table>
        {!loading && list.length === 0 && (
          <p className="px-5 py-10 text-center text-slate">{allChallenges.length === 0 ? 'No challenges yet.' : 'No challenges in this list.'}</p>
        )}
      </div>
      {!loading && total !== undefined && total > allChallenges.length && (
        <p className="mt-3 text-sm text-slate tabular">
          Showing the newest {allChallenges.length.toLocaleString('en-US')} of {plural(total, 'challenge')}.
        </p>
      )}

      {open && !acting && <ChallengeSheet c={open} paused={open.status === 'Paused'} canCancel={open.status === 'Open' || open.status === 'Paused'} onClose={() => setParams({})} onAct={setActing} />}
      {open && acting && (
        <ReasonSheet
          title={acting === 'pause' ? (open.status === 'Paused' ? 'Resume new joins' : 'Pause new joins') : 'Cancel challenge'}
          confirm={acting === 'pause' ? (open.status === 'Paused' ? 'Resume joining' : 'Pause joining') : 'Cancel challenge'}
          presets={['Under risk review', 'Misleading description', 'Host asked us to']}
          effect={
            acting === 'pause'
              ? 'Nobody new can join. Everyone already in continues under the same rules, and their stakes are untouched.'
              : 'The challenge is cancelled before it starts. Participants are notified and stakes are returned under the challenge rules.'
          }
          onConfirm={(reason) => {
            const path = acting === 'pause' && open.status === 'Paused' ? `/admin/challenges/${open.id}/pause` : acting === 'pause' ? `/admin/challenges/${open.id}/pause` : `/admin/challenges/${open.id}/cancel`
            const method = acting === 'pause' && open.status === 'Paused' ? 'DELETE' : 'POST'
            void api(path, { method, ...(method === 'POST' ? { body: { reason } } : {}) }).then(() => {
              refresh()
              refreshCounts()
              toast({ title: acting === 'pause' ? (open.status === 'Paused' ? 'Joining resumed' : 'Joining paused') : 'Challenge cancelled', body: open.title })
            }).catch((e) => toast({ tone: 'error', title: 'Couldn’t update challenge', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setActing(null)}
        />
      )}
    </div>
  )
}

function ChallengeSheet({ c, paused, canCancel, onClose, onAct }: { c: AdminChallenge; paused: boolean; canCancel: boolean; onClose: () => void; onAct: (a: Act) => void }) {
  return (
    <Sheet title={c.title} onClose={onClose} width={560}>
      <p className="text-slate">Hosted by {c.host}</p>
      {c.flagged && (
        <p className="mt-4 flex items-start gap-2.5 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" /> {c.flagged}
        </p>
      )}
      <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line">
        {[
          ['Participants', c.participants.toLocaleString('en-US')],
          ['Staked', held(c)],
          ['Sponsor pool', pool(c) === '–' ? 'None' : pool(c)],
          ['Auto-verified', `${c.verifyRate}%`],
        ].map(([k, v]) => (
          <div key={k} className="bg-surface p-4">
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="font-display text-xl font-semibold tabular">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-start gap-2 text-sm text-slate">
        <Lock size={15} className="mt-0.5 shrink-0" /> Rules are locked once people join, and stakes pay out only by those rules. Admin tools can’t edit the rules or move credits.
      </p>
      <ChallengeParticipants slug={c.id} />
      <div className="mt-6 grid gap-2 sm:grid-cols-2">
        <Button variant="secondary" onClick={() => onAct('pause')}>
          {paused ? 'Resume new joins' : 'Pause new joins'}
        </Button>
        <Button variant="secondary" disabled={!canCancel} onClick={() => onAct('cancel')}>
          Cancel challenge
        </Button>
      </div>
    </Sheet>
  )
}

/** Everyone in the challenge with every field the admin can see: money, result, days, accounts. */
function ChallengeParticipants({ slug }: { slug: string }) {
  const { data } = useAdminApi<AdminParticipant[]>(`/admin/challenges/${encodeURIComponent(slug)}/participants`)
  if (!data) return null
  return (
    <>
      <h3 className="mt-6 font-sans text-sm font-semibold text-slate">Participants ({data.length})</h3>
      <ul className="mt-2 flex flex-col gap-3">
        {data.map((p) => (
          <li key={`${p.handle}-${p.rank}`} className="rounded-2xl bg-ground p-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <Link to={`/users?u=${encodeURIComponent(p.handle)}`} className="font-semibold hover:underline">
                {p.name || p.handle} <span className="font-normal text-slate">@{p.handle}</span>
              </Link>
              <span className="shrink-0 text-slate">#{p.rank ?? '–'}{p.previousRank ? ` (was #${p.previousRank})` : ''}</span>
            </div>
            <div className="mt-1 text-slate">
              {p.email ?? 'no email'}, joined {p.joined ?? '–'}, {p.accountStatus ?? '–'}{p.statusReason ? ` (${p.statusReason})` : ''}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-line sm:grid-cols-4">
              {[
                ['Status', p.status],
                ['Stake', cr(p.stake)],
                ['Join fee', cr(p.joinFee)],
                ['Penalty', cr(p.penalty)],
                ['Claimable', cr(p.claimable) + (p.claimed ? ' (claimed)' : '')],
                ['Leave fee', cr(p.leaveFee)],
                ['Done / missed', `${p.verified} / ${p.missed}`],
                ['Excused', String(p.excused)],
                ['Progress', String(p.progress)],
                ['Freeze', p.freezeUsed ? `used${p.freezeFrom !== null ? ` from day ${p.freezeFrom + 1}` : ''}` : 'not used'],
                ['Risk', p.risk === null ? '–' : String(p.risk)],
                ['Level', p.level ?? '–'],
              ].map(([k, v]) => (
                <div key={k} className="bg-surface p-2.5">
                  <dt className="text-xs text-slate">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 space-y-1 text-slate">
              <div>Accepted {new Date(p.acceptedAt).toLocaleString('en-US')}{p.activatedAt ? `, active from ${new Date(p.activatedAt).toLocaleString('en-US')}` : ''}</div>
              {p.leftAt && <div>Left {new Date(p.leftAt).toLocaleString('en-US')}</div>}
              {p.wallet && <div className="break-all font-mono">Wallet {p.wallet}{p.walletKind ? ` (${p.walletKind})` : ''}</div>}
              {p.connections.length > 0 && (
                <div className="text-ink">{p.connections.map((c) => `${c.provider}: ${c.username}`).join(' · ')}</div>
              )}
              {(p.socials?.x || p.socials?.linkedin || p.socials?.instagram) && (
                <div className="text-ink">
                  {[p.socials.x && `X: @${p.socials.x}`, p.socials.linkedin && `LinkedIn: ${p.socials.linkedin}`, p.socials.instagram && `Instagram: @${p.socials.instagram}`].filter(Boolean).join(' · ')}
                </div>
              )}
            </div>
            {p.days.length > 0 && (
              <ul className="mt-3 flex flex-col gap-1.5">
                {p.days.map((d) => (
                  <li key={d.period} className="flex items-start gap-3 rounded-lg bg-surface px-3 py-2">
                    <span className="w-14 shrink-0 font-semibold">Day {d.period + 1}</span>
                    <span className="w-20 shrink-0 font-semibold capitalize">{d.state}</span>
                    <span className="min-w-0 flex-1 text-slate">
                      {d.detail || '–'}
                      {d.attempts ? `, ${d.attempts} check${d.attempts === 1 ? '' : 's'}` : ''}
                      {d.decidedAt ? `, decided ${new Date(d.decidedAt).toLocaleString('en-US')}` : ''}
                      {Object.keys(d.evidence ?? {}).length > 0 && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-ink">Evidence</summary>
                          <pre className="mt-1 max-h-72 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-ground p-2 font-mono text-xs">{JSON.stringify(d.evidence, null, 2)}</pre>
                        </details>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
