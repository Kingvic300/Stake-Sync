import { ArrowUpRight, ChevronRight, Globe, Mail } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Avatar, Button, PageHeader, Tag } from '../components/ui'
import type { AdminOrg } from '../data/admin'
import { api } from '../lib/api'
import { cr, cx, plural } from '../lib/format'
import { stamp, timeAgo } from '../lib/time'
import { useAdminApi } from '../lib/useAdminApi'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Org = AdminOrg & { avatarUrl?: string | null; website?: string | null; about?: string }

interface OrgDetail {
  slug: string
  name: string
  kind: string
  about: string
  website: string | null
  avatarUrl: string | null
  hue: number
  plan: string
  verification: 'Verified' | 'Pending' | 'Rejected'
  verificationReason: string | null
  createdAt: string
  inviteCode: string
  publicUrl: string | null
  createdBy: { name: string; handle: string; email: string | null } | null
  members: { name: string; handle: string; email: string | null; hue: number; avatarUrl: string | null; role: string; joined: string }[]
  challenges: {
    slug: string
    title: string
    status: string
    privacy: string
    currency: string
    creditPool: 'bought' | 'welcome' | null
    participants: number
    stake: number
    pool: number
    startsAt: string
    url: string | null
  }[]
  sponsorships: { id: string; challenge: string; amount: number; fee: number; by: string; at: string; inCredits: boolean; reclaimed: boolean }[]
  totals: { sponsored: number; fees: number; live: number }
}

const STATUS: Record<string, string> = { pending_chain: 'Setting up', open: 'Open', live: 'Live', settling: 'Settling', ended: 'Ended', cancelled: 'Cancelled' }
const PRIVACY: Record<string, string> = { public: 'Public', private: 'Invite only', org: 'Members only' }

/** The organization's logo, or its initials on its colour. */
function Logo({ o, size }: { o: { name: string; slug: string; hue: number; avatarUrl?: string | null }; size: number }) {
  return <Avatar person={{ name: o.name, handle: o.slug, hue: o.hue }} size={size} src={o.avatarUrl ?? undefined} />
}

export function Orgs() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const page = usePaged<Org>('/admin/orgs', { limit: 50, notify: true })
  const { data: orgs, loading, refresh } = page
  const [acting, setActing] = useState<{ o: Pick<Org, 'name' | 'slug'>; approve: boolean } | null>(null)
  const pending = (orgs ?? []).filter((o) => o.verification === 'Pending')
  const rest = (orgs ?? []).filter((o) => o.verification !== 'Pending')
  const openSlug = params.get('o')
  const open = (slug: string) => setParams({ o: slug })

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Organizations" intro="Communities, universities, companies and brands. New organizations need approval before they can create challenges or sponsor rewards." />

      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="text-xl font-bold">Waiting for approval</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2">
            {pending.map((o) => (
              <li key={o.slug} className="flex flex-col rounded-3xl bg-surface p-5 ring-1 ring-gold/40">
                <div className="flex items-center gap-3">
                  <Logo o={o} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{o.name}</div>
                    <div className="text-sm text-slate">
                      {o.kind}, applied {timeAgo(o.applied)}. Wants the {o.plan} plan
                    </div>
                  </div>
                </div>
                {o.about && <p className="mt-3 line-clamp-3 text-[15px]">{o.about}</p>}
                {o.website && (
                  <a href={o.website} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt hover:underline">
                    <Globe size={14} /> {o.website.replace(/^https?:\/\//, '')}
                  </a>
                )}
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button size="sm" onClick={() => setActing({ o, approve: true })}>
                    Approve
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setActing({ o, approve: false })}>
                    Reject
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => open(o.slug)}>
                    View details
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="overflow-x-auto rounded-3xl bg-surface">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="px-5 py-3 font-normal">Organization</th>
              <th className="hidden py-3 font-normal lg:table-cell">Plan</th>
              <th className="py-3 text-right font-normal">Members</th>
              <th className="hidden py-3 text-right font-normal xl:table-cell">Challenges</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Sponsored</th>
              <th className="py-3 pl-6 font-normal">Status</th>
              <th className="px-5 py-3">
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-5 py-4">
                  <PanelSkeleton rows={4} />
                </td>
              </tr>
            ) : (
              rest.map((o) => (
                <tr key={o.slug} className="cursor-pointer transition-colors hover:bg-ground" onClick={() => open(o.slug)}>
                  <td className="px-5 py-3">
                    <span className="flex items-center gap-3">
                      <Logo o={o} size={36} />
                      <span className="min-w-0">
                        <span className="block font-semibold">{o.name}</span>
                        <span className="block text-sm text-slate">
                          {o.kind}
                          {o.website ? ` · ${o.website.replace(/^https?:\/\//, '')}` : ''}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden py-3 lg:table-cell">{o.plan}</td>
                  <td className="py-3 text-right tabular">{o.members.toLocaleString('en-US')}</td>
                  <td className="hidden py-3 text-right tabular xl:table-cell">{o.challenges}</td>
                  <td className="hidden py-3 text-right tabular md:table-cell">{o.sponsored ? `${o.sponsored.toLocaleString('en-US')} cr` : '–'}</td>
                  <td className="py-3 pl-6">
                    <Tag tone={o.verification === 'Verified' ? 'cobalt' : 'plain'}>{o.verification}</Tag>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        open(o.slug)
                      }}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-cobalt hover:underline"
                    >
                      Details <ChevronRight size={15} />
                    </button>
                  </td>
                </tr>
              ))
            )}
            {!loading && !rest.length && (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-slate">
                  No approved organizations yet.
                </td>
              </tr>
            )}
            {page.hasMore && <tr><td colSpan={99} className="py-3"><LoadMore list={page} className="" /></td></tr>}
          </tbody>
        </table>
      </div>

      {openSlug && !acting && <OrgSheet slug={openSlug} onClose={() => setParams({})} onDecide={(o, approve) => setActing({ o, approve })} />}

      {acting && (
        <ReasonSheet
          title={acting.approve ? `Approve ${acting.o.name}` : `Reject ${acting.o.name}`}
          confirm={acting.approve ? 'Approve' : 'Reject'}
          tone={acting.approve ? 'primary' : 'danger'}
          presets={acting.approve ? ['Business documents verified', 'Known community partner'] : ['Documents don’t match', 'Couldn’t verify the organization']}
          effect={
            acting.approve
              ? `${acting.o.name} can create challenges, invite members and sponsor rewards.`
              : `${acting.o.name} is told why and can reapply with new documents.`
          }
          onConfirm={(reason) => {
            void api(`/admin/orgs/${acting.o.slug}/decision`, { method: 'POST', body: { approve: acting.approve, reason } })
              .then(() => {
                refresh()
                toast({ title: acting.approve ? 'Organization approved' : 'Application rejected', body: acting.o.name })
              })
              .catch((e) => toast({ tone: 'error', title: 'Couldn’t update organization', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setActing(null)}
        />
      )}
    </div>
  )
}

function OrgSheet({ slug, onClose, onDecide }: { slug: string; onClose: () => void; onDecide: (o: { name: string; slug: string }, approve: boolean) => void }) {
  const { data: o, loading } = useAdminApi<OrgDetail>(`/admin/orgs/${encodeURIComponent(slug)}`)
  const [tab, setTab] = useState<'challenges' | 'members' | 'sponsorships'>('challenges')

  return (
    <Sheet
      title={o?.name ?? 'Organization'}
      onClose={onClose}
      width={760}
      footer={
        o && (
          <div className="flex flex-wrap gap-2">
            {o.verification !== 'Verified' && <Button onClick={() => onDecide(o, true)}>Approve</Button>}
            {o.verification !== 'Rejected' && (
              <Button variant="secondary" onClick={() => onDecide(o, false)}>
                {o.verification === 'Verified' ? 'Revoke verification' : 'Reject'}
              </Button>
            )}
            {o.publicUrl && (
              <Button variant="ghost" href={o.publicUrl}>
                Public page <ArrowUpRight size={16} />
              </Button>
            )}
          </div>
        )
      }
    >
      {loading && !o ? (
        <PanelSkeleton rows={6} />
      ) : !o ? (
        <p className="text-slate">Couldn’t load this organization. Close this and try again.</p>
      ) : (
        <div>
          <div className="flex items-start gap-4">
            <Logo o={o} size={64} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold">{o.name}</h2>
                <Tag tone={o.verification === 'Verified' ? 'cobalt' : o.verification === 'Pending' ? 'gold' : 'plain'}>{o.verification}</Tag>
              </div>
              <p className="text-sm text-slate">
                {o.kind} · {o.plan} plan · created {stamp(o.createdAt)}
              </p>
              {o.website && (
                <a href={o.website} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt hover:underline">
                  <Globe size={14} /> {o.website.replace(/^https?:\/\//, '')}
                </a>
              )}
            </div>
          </div>

          {o.about && <p className="mt-4 text-[15px] whitespace-pre-line">{o.about}</p>}

          {o.verificationReason && (
            <p className="mt-4 rounded-2xl bg-ground p-4 text-sm">
              <span className="font-semibold">Last decision:</span> {o.verificationReason}
            </p>
          )}

          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
            {[
              ['Members', o.members.length.toLocaleString('en-US')],
              ['Challenges', `${o.challenges.length} (${o.totals.live} running)`],
              ['Sponsored', `${o.totals.sponsored.toLocaleString('en-US')} cr`],
              ['Fees paid', `${o.totals.fees.toLocaleString('en-US', { maximumFractionDigits: 2 })} cr`],
            ].map(([k, v]) => (
              <div key={k} className="bg-surface p-4">
                <dt className="text-xs text-slate">{k}</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold tabular">{v}</dd>
              </div>
            ))}
          </dl>

          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate">Created by</dt>
              <dd className="font-semibold">
                {o.createdBy ? `${o.createdBy.name}${o.createdBy.handle ? ` (@${o.createdBy.handle})` : ''}` : 'Unknown'}
                {o.createdBy?.email && (
                  <a href={`mailto:${o.createdBy.email}`} className="ml-2 inline-flex items-center gap-1 font-normal text-cobalt hover:underline">
                    <Mail size={13} /> {o.createdBy.email}
                  </a>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-slate">Invite code</dt>
              <dd className="font-mono font-semibold">{o.inviteCode}</dd>
            </div>
          </dl>

          <div className="mt-6 inline-flex rounded-full bg-ground p-1" role="tablist">
            {(
              [
                ['challenges', `Challenges ${o.challenges.length}`],
                ['members', `Members ${o.members.length}`],
                ['sponsorships', `Sponsorships ${o.sponsorships.length}`],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={cx('rounded-full px-3.5 py-1.5 text-sm font-semibold', tab === k ? 'bg-surface text-ink shadow-sm' : 'text-slate hover:text-ink')}
              >
                {l}
              </button>
            ))}
          </div>

          {tab === 'challenges' && (
            <ul className="mt-3 divide-y divide-line">
              {o.challenges.map((c) => (
                <li key={c.slug} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">
                      {c.url ? (
                        <a href={c.url} target="_blank" rel="noreferrer" className="hover:text-cobalt">
                          {c.title}
                        </a>
                      ) : (
                        c.title
                      )}
                    </div>
                    <div className="text-sm text-slate">
                      {STATUS[c.status] ?? c.status} · {PRIVACY[c.privacy] ?? c.privacy} · {plural(c.participants, 'person', 'people')} · starts {stamp(c.startsAt)}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm">
                    <div className="font-semibold tabular">{c.stake ? cr(c.stake) : 'No stake'}</div>
                    {c.creditPool && <div className={c.creditPool === 'bought' ? 'text-cobalt-deep' : 'text-gold-ink'}>{c.creditPool === 'bought' ? 'Bought credits' : 'Welcome credits'}</div>}
                    {c.pool > 0 && <div className="text-gold-ink tabular">{c.pool} cr pool</div>}
                  </div>
                </li>
              ))}
              {!o.challenges.length && <li className="py-6 text-center text-slate">No challenges yet.</li>}
            </ul>
          )}

          {tab === 'members' && (
            <ul className="mt-3 divide-y divide-line">
              {o.members.map((m) => (
                <li key={`${m.handle}-${m.joined}`} className="flex items-center gap-3 py-3">
                  <Avatar person={{ name: m.name, handle: m.handle, hue: m.hue }} size={36} src={m.avatarUrl ?? undefined} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">
                      {m.name} {m.handle && <span className="font-normal text-slate">@{m.handle}</span>}
                    </div>
                    <div className="truncate text-sm text-slate">
                      {m.email ?? 'No email'} · joined {stamp(m.joined)}
                    </div>
                  </div>
                  <Tag tone={m.role === 'Owner' ? 'ink' : m.role === 'Admin' ? 'cobalt' : 'plain'}>{m.role}</Tag>
                </li>
              ))}
            </ul>
          )}

          {tab === 'sponsorships' && (
            <ul className="mt-3 divide-y divide-line">
              {o.sponsorships.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{s.challenge || 'Challenge'}</div>
                    <div className="text-sm text-slate">
                      By {s.by} · {stamp(s.at)}
                      {s.reclaimed ? ' · returned' : ''}
                    </div>
                  </div>
                  <div className="shrink-0 text-right text-sm tabular">
                    <div className="font-semibold text-gold-ink">{cr(s.amount)}</div>
                    {s.fee > 0 && <div className="text-slate">+{cr(s.fee)} fee</div>}
                  </div>
                </li>
              ))}
              {!o.sponsorships.length && <li className="py-6 text-center text-slate">No sponsorships yet.</li>}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  )
}
