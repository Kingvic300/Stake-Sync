import { BadgeCheck, Clock, Copy, ExternalLink, KeyRound, LayoutDashboard, LogOut, MessageSquare, Pin, Users } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useAuth } from '../../auth/context'
import { ChallengeRow, ListHeader } from '../../components/ChallengeItem'
import { JoinCodeSheet } from '../../components/JoinCode'
import { AskSheet } from '../../components/JoinRequests'
import { RetryPanel } from '../../components/RetryPanel'
import { Sheet } from '../../components/Sheet'
import { Bone, ChallengeRowsSkeleton, PanelSkeleton } from '../../components/Skeleton'
import { Avatar, Button, Tag } from '../../components/ui'
import type { Challenge } from '../../data/types'
import { api, ApiError } from '../../lib/api'
import { usd } from '../../lib/format'
import { gsap, motionOK, useGSAP } from '../../lib/gsap'
import { rememberNext } from '../../lib/next'
import { canManage, refreshMyOrgs, type ApiOrg } from '../../lib/useMyOrgs'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'

interface Announcement {
  id: string
  challengeId: string | null
  body: string
  at: string
  pinned: boolean
}

/** An organization's own page: who they are and what they run. Members also see announcements. */
export function OrgProfile() {
  const { slug = '' } = useParams()
  const src = useApiData<ApiOrg>(`/orgs/${encodeURIComponent(slug)}`)

  if (src.status === 404) {
    return (
      <div className="mx-auto max-w-lg px-4 py-24 text-center">
        <h1 className="text-4xl font-bold">Organization not found</h1>
        <p className="mt-3 text-lg text-slate">The link may be mistyped, or the organization is no longer on Stake-Sync.</p>
        <Button to="/organizations" variant="secondary" className="mt-8">
          See organizations
        </Button>
      </div>
    )
  }
  if (src.error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24">
        <RetryPanel onRetry={src.refresh} />
      </div>
    )
  }
  if (!src.data) return <ProfileSkeleton />
  return <Profile o={src.data} onLeft={src.refresh} />
}

function Profile({ o, onLeft }: { o: ApiOrg; onLeft: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const role = o.role
  const challenges = useApiData(`/challenges?org=${encodeURIComponent(o.slug)}&limit=50`, (r: { items: Challenge[] }) => r.items)
  const news = useApiData<Announcement[]>(role ? `/orgs/${encodeURIComponent(o.slug)}/announcements` : null)

  useGSAP(
    () => {
      gsap.matchMedia().add(motionOK, () => {
        gsap.from('[data-hero] > *', { y: 16, autoAlpha: 0, duration: 0.55, stagger: 0.07, ease: 'power3.out', clearProps: 'all' })
      })
    },
    { scope: root },
  )

  const list = challenges.data ?? []
  const active = list.filter((c) => c.status !== 'ended')
  const past = list.filter((c) => c.status === 'ended')
  const [allNews, setAllNews] = useState(false)
  const ordered = (news.data ?? []).filter((a) => a.pinned).concat((news.data ?? []).filter((a) => !a.pinned))
  // Pinned first. The latest few show; members can open the rest.
  const pinned = allNews ? ordered : ordered.slice(0, 4)
  const title = (id: string | null) => (id ? (list.find((c) => c.id === id)?.title ?? 'A challenge') : 'Everyone')

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-10 sm:px-6 sm:py-14 lg:px-12 2xl:px-16">
      <section data-hero className="flex flex-col gap-8 border-b border-line pb-10 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
          <span className="shrink-0">
            <Avatar person={o.person} size={96} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-4xl font-bold sm:text-5xl">{o.name}</h1>
              {o.verification === 'verified' && <BadgeCheck size={28} className="shrink-0 text-cobalt" aria-label="Verified organization" />}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Tag>{o.kind}</Tag>
              {role && <Tag tone="cobalt">{role}</Tag>}
            </div>
            {o.about && <p className="mt-3 max-w-2xl text-lg text-slate">{o.about}</p>}
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-slate">
              <div className="inline-flex items-center gap-1.5">
                <Users size={16} />
                <dt className="sr-only">Members</dt>
                <dd>
                  <span className="font-semibold text-ink tabular">{o.members.toLocaleString('en-US')}</span> {o.members === 1 ? 'member' : 'members'}
                </dd>
              </div>
              <div>
                <dt className="sr-only">Challenges</dt>
                <dd>
                  <span className="font-semibold text-ink tabular">{o.challenges.length}</span> {o.challenges.length === 1 ? 'challenge' : 'challenges'}
                </dd>
              </div>
              {o.sponsored > 0 && (
                <div>
                  <dt className="sr-only">Sponsored</dt>
                  <dd>
                    <span className="font-semibold text-gold-ink tabular">{usd(o.sponsored)}</span> sponsored
                  </dd>
                </div>
              )}
              {o.website && (
                <div>
                  <dt className="sr-only">Website</dt>
                  <dd>
                    <a href={o.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-cobalt hover:underline">
                      {o.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} <ExternalLink size={14} />
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
        <Actions o={o} onLeft={onLeft} />
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]">
        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="text-2xl font-bold">Challenges</h2>
            {!challenges.data ? (
              challenges.error ? <RetryPanel className="mt-4" onRetry={challenges.refresh} /> : <ChallengeRowsSkeleton className="mt-4" rows={3} />
            ) : active.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-surface p-6 text-slate">
                {role ? 'Nothing running right now.' : `${o.name} has no open challenges right now. Members can see private ones.`}
              </p>
            ) : (
              <div className="mt-4">
                <ListHeader />
                <ul className="divide-y divide-line">
                  {active.map((c) => (
                    <ChallengeRow key={c.id} c={c} />
                  ))}
                </ul>
              </div>
            )}
          </section>
          {past.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">Past challenges</h2>
              <div className="mt-4">
                <ListHeader />
                <ul className="divide-y divide-line">
                  {past.map((c) => (
                    <ChallengeRow key={c.id} c={c} />
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>

        {role && (
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <h2 className="text-2xl font-bold">Announcements</h2>
            {!news.data ? (
              news.error ? <RetryPanel className="mt-4" onRetry={news.refresh} /> : <PanelSkeleton className="mt-4" rows={2} />
            ) : pinned.length === 0 ? (
              <p className="mt-4 rounded-3xl bg-surface p-6 text-slate">No announcements yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {pinned.map((a) => (
                  <li key={a.id} className="rounded-3xl bg-surface p-5">
                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate">
                      <span className="font-semibold text-ink">{title(a.challengeId)}</span>
                      {a.pinned && (
                        <Tag tone="gold">
                          <Pin size={11} /> Pinned
                        </Tag>
                      )}
                      <span className="ml-auto">{new Date(a.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                    </div>
                    <p className="mt-2 text-[15px] whitespace-pre-line">{a.body}</p>
                  </li>
                ))}
                {ordered.length > pinned.length && (
                  <li>
                    <button type="button" onClick={() => setAllNews(true)} className="w-full rounded-2xl py-2.5 text-sm font-semibold text-cobalt hover:bg-surface">
                      Show all {ordered.length} announcements
                    </button>
                  </li>
                )}
              </ul>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}

/** What you can do here depends on who you are: admin, member, signed in or not. */
function Actions({ o, onLeft }: { o: ApiOrg; onLeft: () => void }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [code, setCode] = useState(false)
  const [asking, setAsking] = useState(false)
  // Where your request to join stands; updated here after you send or withdraw one.
  const [request, setRequest] = useState((o as ApiOrg & { request?: string | null }).request ?? null)
  const [leaving, setLeaving] = useState(false)
  const [busy, setBusy] = useState(false)
  const role = o.role

  async function leave() {
    setBusy(true)
    try {
      await api(`/orgs/${encodeURIComponent(o.slug)}/leave`, { method: 'POST' })
      await refreshMyOrgs()
      toast({ title: `You left ${o.name}` })
      setLeaving(false)
      onLeft()
    } catch (err) {
      toast({ tone: 'error', title: 'You’re still a member', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  if (!session) {
    const go = (to: string) => {
      rememberNext(`/orgs/${o.slug}`)
      navigate(to)
    }
    return (
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <Button size="lg" onClick={() => go('/signup')}>
          Create an account
        </Button>
        <Button size="lg" variant="secondary" onClick={() => go('/login')}>
          Log in
        </Button>
      </div>
    )
  }

  if (!role) {
    return (
      <div className="shrink-0">
        <div className="flex flex-col gap-2 sm:flex-row">
          {request === 'pending' ? (
            <Button
              size="lg"
              variant="secondary"
              busy={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await api(`/orgs/${encodeURIComponent(o.slug)}/requests/mine`, { method: 'DELETE' })
                  setRequest(null)
                } catch (err) {
                  toast({ tone: 'error', title: 'Couldn’t withdraw it', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Clock size={18} /> Requested · withdraw
            </Button>
          ) : (
            <Button size="lg" onClick={() => setAsking(true)}>
              {request === 'declined' ? 'Ask again' : 'Ask to join'}
            </Button>
          )}
          <Button size="lg" variant="secondary" onClick={() => setCode(true)}>
            <KeyRound size={18} /> I have a code
          </Button>
        </div>
        <p className="mt-2 text-sm text-slate">{request === 'pending' ? 'An owner or admin will look at your request.' : `Ask to join, or use the invite code from an admin of ${o.name}.`}</p>
        {code && <JoinCodeSheet onClose={() => setCode(false)} />}
        {asking && (
          <AskSheet
            title={`Ask to join ${o.name}`}
            intro="An owner or admin looks at your request. You’ll get a notification when they decide."
            path={`/orgs/${encodeURIComponent(o.slug)}/requests`}
            onClose={() => setAsking(false)}
            onSent={() => {
              setAsking(false)
              setRequest('pending')
            }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
      {canManage(role) && (
        <Button size="lg" to={`/org/${o.slug}`}>
          <LayoutDashboard size={18} /> Open workspace
        </Button>
      )}
      {o.inviteCode && (
        <Button
          size="lg"
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(`${window.location.origin}/join/${o.inviteCode}`)
            toast({ title: 'Invite link copied', inbox: false })
          }}
        >
          <Copy size={17} /> Invite link
        </Button>
      )}
      {!canManage(role) && (
        <Button size="lg" variant="secondary" to={`/messages/new/${o.slug}`}>
          <MessageSquare size={17} /> Message
        </Button>
      )}
      {!canManage(role) && (
        <Button size="lg" variant="ghost" onClick={() => setLeaving(true)}>
          <LogOut size={17} /> Leave
        </Button>
      )}
      {leaving && (
        <Sheet
          title={`Leave ${o.name}?`}
          onClose={() => setLeaving(false)}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setLeaving(false)}>
                Stay
              </Button>
              <Button onClick={() => void leave()} busy={busy}>
                Leave
              </Button>
            </div>
          }
        >
          <p className="text-[15px] text-slate">Challenges you joined keep running. You can rejoin later with an invite code.</p>
        </Sheet>
      )}
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div role="status" aria-busy="true" className="mx-auto max-w-[120rem] px-4 py-10 sm:px-6 sm:py-14 lg:px-12 2xl:px-16">
      <span className="sr-only">Loading organization</span>
      <div className="flex flex-col gap-5 border-b border-line pb-10 sm:flex-row sm:items-center">
        <Bone className="size-24 shrink-0 rounded-full" />
        <div className="flex-1">
          <Bone className="h-10 w-72 max-w-full" />
          <Bone className="mt-3 h-5 w-24" />
          <Bone className="mt-4 h-4 w-full max-w-xl" />
          <Bone className="mt-2 h-4 w-80 max-w-full" />
        </div>
      </div>
      <Bone className="mt-10 h-7 w-40" />
      <ChallengeRowsSkeleton className="mt-4" rows={3} />
    </div>
  )
}
