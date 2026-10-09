import { AlertTriangle, Check, Copy, Download, Mail, Megaphone, Pin, Plus, Search, ShieldAlert, UserPlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Strikes } from '../../components/DayGrid'
import { Sheet } from '../../components/Sheet'
import { Tabs } from '../../components/Tabs'
import { Avatar, Button, Field, Tag, Toggle } from '../../components/ui'
import { announcements as seedAnnouncements, atRisk, getChallenge, getOrg, orgMembers, reports as seedReports, type OrgInfo, type OrgRole } from '../../data/mock'
import { canManage, useMyOrgs } from '../../lib/useMyOrgs'
import { FEES } from '../../lib/fees'
import { cx, usd } from '../../lib/format'
import { gsap, prefersMotion, useMotion } from '../../lib/gsap'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'
import { Select } from '../../components/Select'

type Tab = 'overview' | 'challenges' | 'members' | 'announcements' | 'moderation'

export function OrgDashboard() {
  const { slug = '' } = useParams()
  const mine = useMyOrgs()
  const managed = mine.filter((m) => canManage(m.role))
  const membership = mine.find((m) => m.slug === slug)
  const o = membership ?? getOrg(slug)
  const [tab, setTab] = useState<Tab>('overview')
  const [sheet, setSheet] = useState<'invite' | 'export' | null>(null)
  const [reports, setReports] = useState(seedReports)

  if (!o || !membership || !canManage(membership.role)) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-4xl font-bold">You’re not an admin here</h1>
        <p className="mt-3 text-slate">Only organization admins can open this dashboard. Ask an admin to change your role.</p>
        <Button to="/overview" className="mt-8">
          Back to overview
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <div className="flex flex-col gap-5 pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <span className="shrink-0">
            <Avatar person={o.person} size={56} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <OrgSwitcher current={o} managed={managed} />
              <Tag tone="cobalt">{membership.role}</Tag>
            </div>
            <p className="mt-1 text-slate">
              {o.members.toLocaleString('en-US')} members, {o.challenges.length} {o.challenges.length === 1 ? 'challenge' : 'challenges'}
              {o.sponsored > 0 && `, ${usd(o.sponsored)} sponsored to date`}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button to={`/create?host=${o.slug}`} className="col-span-2 sm:order-3">
            <Plus size={18} /> New challenge
          </Button>
          <Button variant="secondary" onClick={() => setSheet('export')}>
            <Download size={17} /> Export
          </Button>
          <Button variant="secondary" onClick={() => setSheet('invite')}>
            <UserPlus size={17} /> Invite
          </Button>
        </div>
      </div>

      <Tabs
        label="Organization sections"
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'challenges', label: 'Challenges', count: o.challenges.length },
          { id: 'members', label: 'Members', count: o.members },
          { id: 'announcements', label: 'Announcements' },
          { id: 'moderation', label: 'Moderation', count: reports.length },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="pt-6">
        {tab === 'overview' && <Overview o={o} onModeration={() => setTab('moderation')} reports={reports.length} />}
        {tab === 'challenges' && <Challenges o={o} />}
        {tab === 'members' && <Members o={o} onInvite={() => setSheet('invite')} />}
        {tab === 'announcements' && <Announcements o={o} />}
        {tab === 'moderation' && <Moderation reports={reports} onResolve={(id) => setReports((r) => r.filter((x) => x.id !== id))} />}
      </div>

      {sheet === 'invite' && <InviteSheet o={o} onClose={() => setSheet(null)} />}
      {sheet === 'export' && <ExportSheet o={o} onClose={() => setSheet(null)} />}
    </div>
  )
}

/* -------------------------------------------------------------- Overview */

function Overview(props: { o: OrgInfo; onModeration: () => void; reports: number }) {
  return props.o.challenges.length ? <OrgOverview {...props} /> : <FirstChallenge o={props.o} />
}

function OrgOverview({ o, onModeration, reports }: { o: OrgInfo; onModeration: () => void; reports: number }) {
  const [nudging, setNudging] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const s = o.stats
  const c = getChallenge(o.challenges.find((id) => getChallenge(id)?.status !== 'ended') ?? o.challenges[0])!
  const finishers = Math.round(s.onTrack * 0.9)

  useMotion(() => {
    gsap.from('[data-bar]', { scaleY: 0, transformOrigin: 'center bottom', duration: 0.7, stagger: 0.06, ease: 'power3.out' })
    gsap.from('[data-health] > span', { scaleX: 0, transformOrigin: 'left center', duration: 0.9, stagger: 0.12, ease: 'power3.out' })
  }, root)

  return (
    <div ref={root} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface px-5 py-3 ring-1 ring-line/70">
        <span className="text-[15px]">
          Showing <span className="font-semibold">{c.title}</span>, day 6 of 30
        </span>
        <Link to={`/c/${c.id}`} className="text-sm font-semibold text-cobalt hover:underline">
          Open challenge page
        </Link>
      </div>

      <dl className="grid grid-cols-2 overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70 lg:grid-cols-4">
        {[
          ['Participants', s.active.toLocaleString('en-US'), `of ${c.limit} spots`],
          ['On track today', `${Math.round((s.onTrack / s.active) * 100)}%`, `${s.onTrack} builders`],
          ['Sponsor pool', usd(c.sponsorPool), 'Held in escrow'],
          ['Est. per finisher', usd((c.sponsorPool / finishers) * (1 - FEES.rewardPct / 100), { cents: true }), `If ~${finishers} finish, after the ${FEES.rewardPct}% reward fee`],
        ].map(([k, v, sub], i) => (
          <div key={k} className={cx('p-5 sm:p-6', i % 2 === 1 && 'border-l border-line', i >= 2 && 'border-t border-line lg:border-t-0', i === 2 && 'lg:border-l')}>
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular">{v}</dd>
            <dd className="text-sm text-slate">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-xl font-bold">Daily completion</h2>
            <span className="text-sm text-slate">% of participants verified</span>
          </div>
          <div className="mt-6 flex h-52 items-end gap-2 sm:gap-4">
            {s.dailyCompletion.map((d, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center gap-2">
                <span className="text-xs font-semibold tabular">{d}%</span>
                <span className="relative w-full flex-1">
                  <span data-bar className="absolute inset-x-0 bottom-0 rounded-t-lg bg-cobalt" style={{ height: `${d}%` }} />
                </span>
                <span className="text-xs text-slate">Day {i + 1}</span>
              </div>
            ))}
            {Array.from({ length: 4 }, (_, i) => (
              <div key={`f${i}`} className="hidden h-full flex-1 flex-col items-center gap-2 sm:flex">
                <span className="text-xs text-transparent">0</span>
                <span className="w-full flex-1 rounded-t-lg border-2 border-dashed border-line" />
                <span className="text-xs text-slate/60">Day {s.dailyCompletion.length + i + 1}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7">
          <h2 className="text-xl font-bold">Participant health</h2>
          <div data-health className="mt-5 flex h-3 overflow-hidden rounded-full bg-tile">
            <span className="bg-cobalt" style={{ width: `${(s.onTrack / s.active) * 100}%` }} />
            <span className="bg-gold" style={{ width: `${(s.atRisk / s.active) * 100}%` }} />
            <span className="bg-miss" style={{ width: `${(s.out / s.active) * 100}%` }} />
          </div>
          <ul className="mt-5 space-y-3 text-[15px]">
            {(
              [
                ['On track', s.onTrack, 'bg-cobalt'],
                ['At risk, 2 or more strikes used', s.atRisk, 'bg-gold'],
                ['Out of strikes', s.out, 'bg-miss'],
              ] as const
            ).map(([k, v, dot]) => (
              <li key={k} className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2">
                  <span className={cx('size-2.5 rounded-full', dot)} />
                  {k}
                </span>
                <span className="font-semibold tabular">{v}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-3xl bg-surface ring-1 ring-line/70">
          <div className="flex items-center justify-between gap-4 p-5 sm:px-7">
            <div>
              <h2 className="text-xl font-bold">Needs a nudge</h2>
              <p className="text-sm text-slate">Participants close to running out of strikes</p>
            </div>
            <Button size="sm" variant="secondary" onClick={() => setNudging(true)}>
              <Mail size={15} /> Message all
            </Button>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {atRisk.map((r) => (
              <li key={r.person.handle} className="flex items-center gap-3 px-5 py-3.5 sm:px-7">
                <Avatar person={r.person} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.person.name}</span>
                  <span className="block text-sm text-slate">
                    Last verified {new Date(r.lastVerified).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                </span>
                <Strikes total={3} used={r.strikesUsed} size={16} />
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col rounded-3xl bg-ink p-5 text-white sm:p-7">
          <ShieldAlert size={24} className="text-gold" />
          <h2 className="mt-4 text-xl font-bold">{reports} items need review</h2>
          <p className="mt-1 flex-1 text-white/65">Reported messages and accounts flagged by risk checks. Nothing is removed until a moderator decides.</p>
          <Button variant="gold" className="mt-6 self-start" onClick={onModeration}>
            Review queue
          </Button>
        </section>
      </div>
      {nudging && <NudgeSheet count={atRisk.length} onClose={() => setNudging(false)} />}
    </div>
  )
}

/* ------------------------------------------------------------ Challenges */

function Challenges({ o }: { o: OrgInfo }) {
  const rows = o.challenges.map((id) => {
    const c = getChallenge(id)!
    const live = c.status === 'live'
    return { c, live, completion: live ? '84%' : '71%' }
  })
  return (
    <>
      {/* Phones: one card per challenge so nothing is cut off */}
      <ul className="space-y-3 md:hidden">
        {rows.map(({ c, live, completion }) => (
          <li key={c.id} className="rounded-3xl bg-surface p-5 ring-1 ring-line/70">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link to={`/c/${c.id}`} className="font-semibold hover:text-cobalt">
                  {c.title}
                </Link>
                <div className="text-sm text-slate">
                  {c.durationDays} days, {c.providers.join(' + ')}
                </div>
              </div>
              <Tag tone={live ? 'cobalt' : 'plain'}>{live ? 'Live' : 'Ended'}</Tag>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-slate">People</dt>
                <dd className="font-display text-lg font-semibold tabular">{c.participants}</dd>
              </div>
              <div>
                <dt className="text-slate">Completion</dt>
                <dd className="font-display text-lg font-semibold tabular">{completion}</dd>
              </div>
              <div>
                <dt className="text-slate">Pool</dt>
                <dd className="font-display text-lg font-semibold text-gold-ink tabular">{usd(c.sponsorPool)}</dd>
              </div>
            </dl>
            <Button size="sm" variant="secondary" to={`/c/${c.id}`} className="mt-4 w-full">
              {live ? 'Manage' : 'See results'}
            </Button>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70 md:block">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="px-6 py-3 font-normal">Challenge</th>
              <th className="py-3 font-normal">Status</th>
              <th className="py-3 text-right font-normal">People</th>
              <th className="py-3 text-right font-normal">Completion</th>
              <th className="py-3 text-right font-normal">Pool</th>
              <th className="px-6 py-3 text-right font-normal">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ c, live, completion }) => (
              <tr key={c.id}>
                <td className="px-6 py-4">
                  <Link to={`/c/${c.id}`} className="font-semibold hover:text-cobalt">
                    {c.title}
                  </Link>
                  <div className="text-sm text-slate">
                    {c.durationDays} days, {c.providers.join(' + ')}
                  </div>
                </td>
                <td className="py-4">
                  <Tag tone={live ? 'cobalt' : 'plain'}>{live ? 'Live' : 'Ended'}</Tag>
                </td>
                <td className="py-4 text-right tabular">{c.participants}</td>
                <td className="py-4 text-right tabular">{completion}</td>
                <td className="py-4 text-right font-display font-semibold text-gold-ink tabular">{usd(c.sponsorPool)}</td>
                <td className="px-6 py-4 text-right">
                  <Button size="sm" variant="ghost" to={`/c/${c.id}`}>
                    {live ? 'Manage' : 'Results'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/* --------------------------------------------------------------- Members */

function Members({ o, onInvite }: { o: OrgInfo; onInvite: () => void }) {
  const [q, setQ] = useState('')
  const toast = useToast()
  const [roles, setRoles] = useState<Record<string, OrgRole>>(Object.fromEntries(orgMembers.map((m) => [m.person.handle, m.role])))
  const list = orgMembers.filter((m) => m.person.name.toLowerCase().includes(q.toLowerCase()))

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative max-w-sm flex-1">
          <span className="sr-only">Search members</span>
          <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className={cx(inputClass, 'pl-11')} />
        </label>
        <Button variant="secondary" onClick={onInvite}>
          <UserPlus size={17} /> Invite members
        </Button>
      </div>
      <div className="mt-4 overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70">
        <table className="w-full text-[15px]">
          <thead>
            <tr className="border-b border-line text-left text-sm text-slate">
              <th className="px-6 py-3 font-normal">Member</th>
              <th className="py-3 font-normal">Role</th>
              <th className="hidden py-3 text-right font-normal md:table-cell">Challenges</th>
              <th className="hidden py-3 text-right font-normal sm:table-cell">Completion</th>
              <th className="hidden px-6 py-3 text-right font-normal lg:table-cell">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((m) => (
              <tr key={m.person.handle}>
                <td className="px-4 py-3.5 sm:px-6">
                  <span className="flex items-center gap-3">
                    <Avatar person={m.person} size={34} />
                    <span>
                      <span className="block font-semibold">{m.person.handle === 'ladipo' ? `${m.person.name} (you)` : m.person.name}</span>
                      <span className="block text-sm text-slate">@{m.person.handle}</span>
                    </span>
                  </span>
                </td>
                <td className="py-3.5">
                  {m.role === 'Owner' ? (
                    <Tag tone="ink">Owner</Tag>
                  ) : (
                    <Select
                      look="compact"
                      label={`Role for ${m.person.name}`}
                      value={roles[m.person.handle]}
                      onChange={(v) => {
                        setRoles({ ...roles, [m.person.handle]: v })
                        toast({ title: 'Role updated', body: `${m.person.name} is now ${v === 'Admin' ? 'an' : 'a'} ${v.toLowerCase()}.` })
                      }}
                      options={(['Admin', 'Moderator', 'Member'] as const).map((r) => ({ value: r, label: r }))}
                    />
                  )}
                </td>
                <td className="hidden py-3.5 text-right tabular md:table-cell">{m.challenges}</td>
                <td className="hidden py-3.5 text-right tabular sm:table-cell">{m.completion}%</td>
                <td className="hidden px-6 py-3.5 text-right text-slate lg:table-cell">{new Date(m.joined).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="border-t border-line px-6 py-3 text-sm text-slate">
          Showing {list.length} of {o.members.toLocaleString('en-US')} members
        </p>
      </div>
    </div>
  )
}

/* --------------------------------------------------------- Announcements */

function Announcements({ o }: { o: OrgInfo }) {
  const [items, setItems] = useState(() => seedAnnouncements.filter((a) => o.challenges.includes(a.challengeId)))
  const [body, setBody] = useState('')
  const [pin, setPin] = useState(false)
  const toast = useToast()
  const [target, setTarget] = useState(o.challenges[0])
  const list = useRef<HTMLUListElement>(null)

  function post() {
    if (!body.trim()) return
    setItems((v) => [{ id: `an${v.length + 1}`, challengeId: target, body: body.trim(), at: new Date().toISOString(), pinned: pin, reach: 0 }, ...v])
    setBody('')
    setPin(false)
    toast({ title: 'Announcement posted', body: 'Everyone in the challenge has been notified.' })
    requestAnimationFrame(() => {
      const first = list.current?.firstElementChild
      if (first && prefersMotion()) gsap.from(first, { y: -10, autoAlpha: 0, duration: 0.4, ease: 'power2.out' })
    })
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
      <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7 lg:self-start">
        <h2 className="text-xl font-bold">New announcement</h2>
        <p className="mt-1 text-sm text-slate">Posts to the challenge chat and notifies every participant.</p>
        <div className="mt-5 space-y-4">
          <Field label="Challenge">
            <Select
              label="Challenge"
              value={target}
              onChange={setTarget}
              options={o.challenges.map((id) => ({ value: id, label: getChallenge(id)?.title ?? id }))}
            />
          </Field>
          <Field label="Message">
            <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Share an update, a deadline or some encouragement" className={cx(inputClass, 'resize-y')} />
          </Field>
          <div className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 text-[15px] font-semibold">
              <Pin size={16} /> Pin to the top of chat
            </span>
            <Toggle checked={pin} onChange={setPin} label="Pin to the top of chat" />
          </div>
          <Button className="w-full" onClick={post} disabled={!body.trim()}>
            <Megaphone size={17} /> Post announcement
          </Button>
        </div>
      </section>
      <ul ref={list} className="space-y-3">
        {items.map((a) => (
          <li key={a.id} className="rounded-3xl bg-surface p-5 ring-1 ring-line/70">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate">
              <span className="font-semibold text-ink">{getChallenge(a.challengeId)?.title}</span>
              {a.pinned && (
                <Tag tone="gold">
                  <Pin size={11} /> Pinned
                </Tag>
              )}
              <span className="ml-auto">{new Date(a.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
            </div>
            <p className="mt-2 text-[15px]">{a.body}</p>
            <p className="mt-3 text-sm text-slate">{a.reach ? `Seen by ${a.reach} participants` : 'Just posted'}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------ Moderation */

function Moderation({ reports, onResolve }: { reports: typeof seedReports; onResolve: (id: string) => void }) {
  const [done, setDone] = useState<string[]>([])
  const toast = useToast()

  if (!reports.length) {
    return (
      <div className="rounded-3xl bg-surface px-6 py-16 text-center ring-1 ring-line/70">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-calm-soft text-calm">
          <Check size={22} strokeWidth={3} />
        </span>
        <h2 className="mt-4 text-2xl font-bold">The queue is clear</h2>
        <p className="mt-1 text-slate">New reports and risk flags will show up here.</p>
      </div>
    )
  }

  const act = (id: string, label: string) => {
    toast({ title: label })
    setDone((d) => [...d, `${label}`])
    onResolve(id)
  }

  return (
    <div>
      {done.length > 0 && (
        <p role="status" className="mb-4 text-sm text-slate">
          {done[done.length - 1]}
        </p>
      )}
      <ul className="space-y-3">
        {reports.map((r) => (
          <li key={r.id} className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-6">
            <div className="flex flex-wrap items-start gap-4">
              <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', r.kind === 'account' ? 'bg-gold-soft text-gold-ink' : 'bg-miss-soft text-miss')}>
                {r.kind === 'account' ? <AlertTriangle size={18} /> : <Megaphone size={18} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.reason}</span>
                  <Tag>{r.source}</Tag>
                </div>
                <p className="mt-1 text-[15px]">
                  <span className="font-semibold">@{r.subject.handle}</span>: {r.detail}
                </p>
                <p className="mt-1 text-sm text-slate">{new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 sm:pl-14">
              {r.kind === 'message' ? (
                <Button size="sm" variant="ink" onClick={() => act(r.id, `Message from @${r.subject.handle} removed.`)}>
                  Remove message
                </Button>
              ) : (
                <Button size="sm" variant="ink" onClick={() => act(r.id, `@${r.subject.handle} sent to the Stake-Sync safety team for review.`)}>
                  Escalate to Stake-Sync
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => act(r.id, `Report on @${r.subject.handle} dismissed.`)}>
                Dismiss
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-slate">Moderators can remove messages and escalate accounts. Only Stake-Sync can restrict an account’s funds, and only through a dispute.</p>
    </div>
  )
}

/* ---------------------------------------------------------------- Sheets */

function InviteSheet({ o, onClose }: { o: OrgInfo; onClose: () => void }) {
  const link = `${window.location.origin}/join/${o.inviteCode}`
  const code = o.inviteCode
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const [emails, setEmails] = useState('')
  const [sent, setSent] = useState(0)
  const toast = useToast()
  const valid = emails.split(/[\s,]+/).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))

  const copy = (what: 'link' | 'code', text: string) => {
    void navigator.clipboard?.writeText(text)
    setCopied(what)
  }

  return (
    <Sheet title="Invite members" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl bg-ground p-2 pl-4">
          <span className="min-w-0 flex-1 truncate text-[15px]">{link}</span>
          <Button size="sm" variant="secondary" onClick={() => copy('link', link)}>
            <Copy size={15} /> {copied === 'link' ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-ground p-2 pl-4">
          <span className="flex-1 text-[15px] text-slate">
            Invite code <span className="ml-2 font-display text-lg font-bold tracking-wider text-ink">{code}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => copy('code', code)}>
            <Copy size={15} /> {copied === 'code' ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
      <div className="mt-6">
        <Field label="Or invite by email" hint="Separate addresses with commas or new lines">
          <textarea rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="ada@example.com, tunde@example.com" className={cx(inputClass, 'resize-y')} />
        </Field>
        <Button
          className="mt-4 w-full"
          disabled={!valid.length}
          onClick={() => {
            setSent(valid.length)
            toast({ title: `${valid.length} ${valid.length === 1 ? 'invite' : 'invites'} sent` })
            setEmails('')
          }}
        >
          Send {valid.length || ''} {valid.length === 1 ? 'invite' : 'invites'}
        </Button>
        {sent > 0 && (
          <p role="status" className="mt-3 text-sm text-calm">
            {sent} {sent === 1 ? 'invite' : 'invites'} sent.
          </p>
        )}
      </div>
    </Sheet>
  )
}

function ExportSheet({ o, onClose }: { o: OrgInfo; onClose: () => void }) {
  const toast = useToast()
  const [target, setTarget] = useState(o.challenges[0])
  const [fields, setFields] = useState({ progress: true, strikes: true, rewards: true, emails: false })

  function download() {
    const c = getChallenge(target)!
    const header = ['name', 'username', ...(fields.emails ? ['email'] : []), ...(fields.progress ? ['completion_pct'] : []), ...(fields.strikes ? ['strikes_used'] : []), ...(fields.rewards ? ['reward_usdc'] : [])]
    const rows = orgMembers.map((m, i) => [
      m.person.name,
      m.person.handle,
      ...(fields.emails ? [`${m.person.handle}@example.com`] : []),
      ...(fields.progress ? [String(m.completion)] : []),
      ...(fields.strikes ? [String(i % 3)] : []),
      ...(fields.rewards ? [m.completion === 100 ? (c.sponsorPool / 400).toFixed(2) : '0.00'] : []),
    ])
    const csv = [header, ...rows].map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${c.id}-results.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast({ title: 'Results downloaded', body: `${c.id}-results.csv` })
    onClose()
  }

  return (
    <Sheet
      title="Export results"
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={download}>
          <Download size={17} /> Download CSV
        </Button>
      }
    >
      <div className="space-y-5">
        <Field label="Challenge">
          <Select
            label="Challenge"
            value={target}
            onChange={setTarget}
            options={o.challenges.map((id) => ({ value: id, label: getChallenge(id)?.title ?? id }))}
          />
        </Field>
        <fieldset>
          <legend className="text-sm font-semibold">Include</legend>
          <ul className="mt-2 divide-y divide-line rounded-2xl bg-ground px-4">
            {(
              [
                ['progress', 'Verified progress', 'Completion percentage per person'],
                ['strikes', 'Strikes used', 'How many free strikes each person used'],
                ['rewards', 'Rewards', 'USDC paid out from the sponsor pool'],
                ['emails', 'Email addresses', 'Only for members who allowed it'],
              ] as const
            ).map(([k, t, s]) => (
              <li key={k} className="flex items-center justify-between gap-4 py-3">
                <span>
                  <span className="block font-semibold">{t}</span>
                  <span className="text-sm text-slate">{s}</span>
                </span>
                <Toggle checked={fields[k]} onChange={(v) => setFields({ ...fields, [k]: v })} label={t} />
              </li>
            ))}
          </ul>
        </fieldset>
      </div>
    </Sheet>
  )
}

/** Switch between organizations you manage. */
function OrgSwitcher({ current, managed }: { current: OrgInfo; managed: OrgInfo[] }) {
  const navigate = useNavigate()
  if (managed.length < 2) return <h1 className="text-2xl font-bold sm:text-4xl">{current.name}</h1>
  return (
    <Select
      look="title"
      label="Organization"
      value={current.slug}
      onChange={(slug) => navigate(`/org/${slug}`)}
      options={managed.map((m) => ({ value: m.slug, label: m.name, hint: `${m.members.toLocaleString('en-US')} members` }))}
    />
  )
}

/** A brand-new organization: one clear next step instead of empty charts. */
function FirstChallenge({ o }: { o: OrgInfo }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="rounded-3xl bg-surface p-8 ring-1 ring-line/70">
        <h2 className="text-3xl font-bold">Launch your first challenge</h2>
        <p className="mt-2 max-w-lg text-slate">
          Pick a goal for your members, how it’s verified and whether there’s a stake. Progress, completion and health will show up here once people join.
        </p>
        <Button to={`/create?host=${o.slug}`} className="mt-6">
          <Plus size={18} /> Create a challenge
        </Button>
      </div>
      <div className="rounded-3xl bg-ink p-8 text-white">
        <h3 className="text-xl font-bold">Invite your members</h3>
        <p className="mt-2 text-white/65">Share this code or the invite link from the Invite button above.</p>
        <div className="mt-5 font-display text-3xl font-bold tracking-wider">{o.inviteCode}</div>
      </div>
    </div>
  )
}

function NudgeSheet({ count, onClose }: { count: number; onClose: () => void }) {
  const toast = useToast()
  const [body, setBody] = useState('You’re close to running out of strikes. Two more verified days and you’re back on track. You’ve got this, and office hours are Friday at 5 pm if you’re stuck.')
  return (
    <Sheet
      title={`Message ${count} participants`}
      onClose={onClose}
      footer={
        <Button
          className="w-full"
          disabled={body.trim().length < 10}
          onClick={() => {
            toast({ title: `Message sent to ${count} participants`, body: 'They’ll get it as a notification and in their inbox.' })
            onClose()
          }}
        >
          Send message
        </Button>
      }
    >
      <p className="text-[15px] text-slate">Sent privately to everyone who has used two or more strikes. Encouragement works better than warnings.</p>
      <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={cx(inputClass, 'mt-4 resize-y')} aria-label="Message" />
    </Sheet>
  )
}
