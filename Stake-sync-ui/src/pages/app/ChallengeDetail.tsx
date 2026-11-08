import { ArrowLeft, BookOpen, CalendarPlus, Check, ClipboardCheck, Lock, MessageCircle, MessageCircleOff, ScrollText, Settings2, TrendingUp, Trophy, UserPlus, Users } from 'lucide-react'
import { TodayProblems } from '../../components/TodayProblems'
import { ChallengeChat } from '../../components/ChallengeChat'
import { AskSheet, RequestsPanel } from '../../components/JoinRequests'
import { AtStake, RulesMatrix } from '../../components/RulesMatrix'
import { matrixFor, matrixRows, outcomes } from '../../lib/matrix'
import { Fragment, lazy, Suspense, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Strikes } from '../../components/DayGrid'
import { CalendarReminderSheet } from '../../components/CalendarReminder'
import { CheckinSheet, FriendsSheet, HealthAppSheet, PhotoProofSheet, PostProofSheet } from '../../components/ProofSheets'
import { AddMoneySheet } from '../../components/AddMoneySheet'
import { ShareSheet } from '../../components/ShareSheet'
import { Sheet } from '../../components/Sheet'
import { Tabs } from '../../components/Tabs'
import { network } from '../../lib/network'
import { Bone } from '../../components/Skeleton'
import { HostReview } from '../../components/HostReview'
import { LeaveChallengeSheet } from '../../components/LeaveChallenge'
import { useAuth } from '../../auth/context'
import { ConnectProviderSheet } from '../../components/ConnectProvider'
import { CONNECTABLE, isLinked, postPlatformLabels } from '../../lib/connections'
import { RetryPanel } from '../../components/RetryPanel'
import { DetailPageSkeleton, PanelSkeleton } from '../../components/Skeleton'
import { Avatar, Button, Providers, ProviderMark } from '../../components/ui'
import type { Challenge, FeedItem, LeaderRow, Participation, Person, Provider } from '../../data/types'
import { api, ApiError } from '../../lib/api'
import { cx, daysUntil, shortDate, usd, plural } from '../../lib/format'
import { FEES, feesText, joinFee } from '../../lib/fees'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
import { creditKind, howChecked, stakeLabel } from '../../lib/styles'
import { CreditKindTag } from '../../components/ChallengeItem'
import { SponsorCard } from '../../components/SponsorCard'
import { useApiData } from '../../lib/useApiData'
import { useCountdown } from '../../lib/useCountdown'
import { useLedger } from '../../state/ledger-context'
import { useToast } from '../../toast/context'
import { signAndSubmit, type SignBytes } from '../../wallet/sendUsdc'

const SignButton = lazy(() => import('../../wallet/SignButton'))
const PayWithSol = lazy(() => import('../../wallet/PayWithSol'))

type Tab = 'overview' | 'leaderboard' | 'chat' | 'progress' | 'submissions' | 'requests'

function endDate(c: Challenge) {
  const d = new Date(c.startsAt)
  d.setDate(d.getDate() + c.durationDays - 1)
  return d.toISOString()
}

/** What the API adds to a challenge for the person viewing it. */
type ViewedChallenge = Challenge & { joined?: boolean; inviteCode?: string; canManage?: boolean; locked?: undefined }
/** A private challenge you haven't been let into: enough to ask the host. */
type LockedChallenge = { locked: true; id: string; title: string; category: string; durationDays: number; startsAt: string; creator: Person; request: 'pending' | 'approved' | 'declined' | null }

export function ChallengeDetail() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const code = params.get('code')
  const src = useApiData<ViewedChallenge | LockedChallenge | null>(`/challenges/${encodeURIComponent(id)}${code ? `?code=${encodeURIComponent(code)}` : ''}`)
  if (!src.data && !src.error) return <DetailPageSkeleton />
  if (src.error && src.status !== 404) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24">
        <RetryPanel onRetry={src.refresh} />
      </div>
    )
  }
  if (!src.data) return <NotAvailable />
  if (src.data.locked) return <Locked c={src.data} onChanged={src.refresh} />
  return <ChallengeBody c={src.data} accessCode={code} onChanged={src.refresh} />
}

/** A private challenge: ask the host to let you in, or use their invite code. */
function Locked({ c, onChanged }: { c: LockedChallenge; onChanged: () => void }) {
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const navigate = useNavigate()
  return (
    <div className="mx-auto max-w-xl px-4 py-16 sm:py-24">
      <div className="rounded-3xl bg-surface p-6 sm:p-8">
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-semibold text-slate">
          <Lock size={13} /> Private challenge
        </span>
        <h1 className="mt-4 text-3xl font-bold sm:text-4xl">{c.title}</h1>
        <div className="mt-3 flex items-center gap-2.5 text-[15px]">
          <Avatar person={c.creator} size={28} />
          <span>
            by <span className="font-semibold">{c.creator.name}</span> · {plural(c.durationDays, 'day')} · starts {new Date(c.startsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          </span>
        </div>
        <p className="mt-5 text-[15px] text-slate">
          {c.request === 'pending'
            ? 'You asked to join. The host will accept or decline, and you’ll get a notification either way.'
            : c.request === 'declined'
              ? 'The host didn’t accept your last request. You can ask again.'
              : 'Only people the host lets in can see and join it. Ask to join, or enter their invite code.'}
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {c.request === 'pending' ? (
            <Button
              variant="secondary"
              busy={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await api(`/challenges/${encodeURIComponent(c.id)}/requests/mine`, { method: 'DELETE' })
                  onChanged()
                } catch (err) {
                  toast({ tone: 'error', title: 'Couldn’t withdraw it', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
                } finally {
                  setBusy(false)
                }
              }}
            >
              Withdraw request
            </Button>
          ) : (
            <Button onClick={() => setAsking(true)}>{c.request === 'declined' ? 'Ask again' : 'Ask to join'}</Button>
          )}
        </div>
        <form
          className="mt-6 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (code.trim()) navigate(`/c/${c.id}?code=${encodeURIComponent(code.trim().toUpperCase())}`)
          }}
        >
          <label htmlFor="locked-code" className="text-sm font-semibold">
            Have an invite code?
          </label>
          <div className="mt-2 flex gap-2">
            <input id="locked-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABC123" autoCapitalize="characters" className="h-11 min-w-0 flex-1 rounded-xl bg-ground px-4 text-base outline-none focus:ring-2 focus:ring-cobalt/40 sm:text-[15px]" />
            <Button type="submit" variant="secondary" disabled={!code.trim()}>
              Open
            </Button>
          </div>
        </form>
      </div>
      {asking && (
        <AskSheet
          title={`Ask to join ${c.title}`}
          intro={`${c.creator.name} decides who joins. Once they accept, you can open the challenge, read the rules and join.`}
          path={`/challenges/${encodeURIComponent(c.id)}/requests`}
          onClose={() => setAsking(false)}
          onSent={() => {
            setAsking(false)
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function NotAvailable() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-4xl font-bold">This challenge isn’t available</h1>
      <p className="mt-3 text-slate">It may have ended, or the link may be private. Check with whoever shared it.</p>
      <Button to="/explore" className="mt-8">
        Browse challenges
      </Button>
    </div>
  )
}

/** The chat tab with chat switched off: the host can turn it back on; members just see that it's off. */
function ChatOff({ host, busy, onTurnOn }: { host: boolean; busy: boolean; onTurnOn: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-3xl bg-surface px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-ground text-slate">
        <MessageCircleOff size={22} />
      </span>
      <p className="mt-3 font-semibold">Chat is off</p>
      <p className="mt-1 max-w-sm text-[15px] text-slate">
        {host ? 'Members can’t see or post in the chat. Earlier messages are kept and come back if you turn it on.' : 'The host turned off chat for this challenge.'}
      </p>
      {host && (
        <Button className="mt-5" busy={busy} onClick={onTurnOn}>
          Turn chat on
        </Button>
      )}
    </div>
  )
}

function ChallengeBody({ c, accessCode, onChanged }: { c: ViewedChallenge; accessCode: string | null; onChanged: () => void }) {
  // Hosts can look through every participant's submissions and checks.
  const reviewable = Boolean(c.canManage)
  const [params, setParams] = useSearchParams()
  // Host notifications ("Check a photo…") link here with ?tab=submissions; mentions and replies with ?tab=chat.
  const linkedTab = params.get('tab')
  const [tab, setTab] = useState<Tab>(() => ((linkedTab === 'submissions' || linkedTab === 'requests') && reviewable ? linkedTab : linkedTab === 'chat' ? 'chat' : 'overview'))
  // A notification opened while already on this page changes only the query, so follow it.
  const [seenLink, setSeenLink] = useState(linkedTab)
  if (linkedTab !== seenLink) {
    setSeenLink(linkedTab)
    if (linkedTab === 'chat') setTab('chat')
  }
  // Invite links land here with ?join=1, which opens the join flow straight away.
  const [joining, setJoining] = useState(() => params.get('join') === '1' && !c.joined)
  const [sharing, setSharing] = useState(false)

  // The API only returns challenges this person may see, so nothing is gated here.
  const joined = Boolean(c.joined)
  const toast = useToast()
  const chatOn = c.chatEnabled !== false
  const [savingChat, setSavingChat] = useState(false)
  async function setChat(on: boolean) {
    setSavingChat(true)
    try {
      await api(`/challenges/${encodeURIComponent(c.id)}`, { method: 'PATCH', body: { chat: on } })
      toast({ title: on ? 'Chat is on' : 'Chat is off', body: on ? 'Members can message each other again.' : 'Members no longer see the chat. Messages are kept if you turn it back on.', inbox: false })
      onChanged()
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t change the chat setting', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setSavingChat(false)
    }
  }
  const status = { open: 'Open for joining', live: 'In progress', settling: 'Settling', ended: 'Ended' }[c.status]
  // Open and live challenges get a pulsing dot; ended ones sit quiet.
  const statusTone = {
    open: { dot: 'bg-cobalt' },
    live: { dot: 'bg-calm' },
    settling: { dot: 'bg-gold' },
    ended: { dot: 'bg-slate' },
  }[c.status]

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/explore"
          className="group inline-flex h-10 items-center gap-2 rounded-full bg-surface pr-4 pl-1 text-[15px] font-semibold text-slate ring-1 ring-line transition-colors hover:text-ink hover:ring-slate"
        >
          <span className="grid size-8 place-items-center rounded-full bg-ground transition-transform group-hover:-translate-x-0.5">
            <ArrowLeft size={16} />
          </span>
          Explore
        </Link>
        <div className="flex flex-wrap gap-2">
          {c.canManage && c.status === 'open' && c.participants === 0 && (
            <Button size="sm" variant="ghost" to={`/create?edit=${encodeURIComponent(c.id)}`}>
              <Settings2 size={16} /> Edit<span className="hidden sm:inline"> settings</span>
            </Button>
          )}
          {c.canManage && c.providers.includes('Reading') && (
            <Button size="sm" variant="ghost" to={`/read/${c.id}`}>
              <BookOpen size={16} /> Preview<span className="hidden sm:inline"> the book</span>
            </Button>
          )}
          {c.status !== 'ended' && (
            <Button size="sm" variant="secondary" onClick={() => setSharing(true)}>
              <UserPlus size={16} /> Invite<span className="hidden sm:inline"> people</span>
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-slate">
            <span className="inline-flex items-center gap-2 font-semibold text-ink">
              <span className={cx('size-2 rounded-full', statusTone.dot)} />
              {status}
            </span>
            <CreditKindTag c={c} />
            {c.sponsorPool > 0 && <span className="font-semibold text-gold-ink">Sponsored</span>}
            {c.privacy !== 'public' && (
              <span className="inline-flex items-center gap-1.5">
                <Lock size={13} /> {c.privacy === 'org' ? 'Members only' : 'Invite only'}
              </span>
            )}
            <span>{c.category}</span>
          </p>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{c.title}</h1>
          <div className="mt-4 flex items-center gap-2.5 text-[15px]">
            <Avatar person={c.org ? { ...c.creator, name: c.org.name } : c.creator} size={28} />
            <span>
              by <span className="font-semibold">{c.org?.name ?? c.creator.name}</span>
              {c.org && <span className="text-slate"> · created by {c.creator.name}</span>}
            </span>
          </div>
          <p className="mt-4 max-w-2xl text-lg text-slate">{c.summary}</p>

          <dl className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
            {[
              ['Stake', stakeLabel(c), ''],
              ['Sponsor pool', c.sponsorPool ? usd(c.sponsorPool) : 'None', c.sponsorPool ? 'text-gold-ink' : ''],
              ['Length', plural(c.durationDays, 'day'), ''],
              c.format === 'duel' ? ['Format', `1 on 1 · ${c.participants} of 2 in`, ''] : ['People', `${c.participants.toLocaleString('en-US')}${c.limit ? ` / ${c.limit}` : ''}`, ''],
            ].map(([k, v, tone]) => (
              <div key={k} className="bg-surface p-4">
                <dt className="text-sm text-slate">{k}</dt>
                <dd className={cx('mt-0.5 font-display text-xl font-semibold tabular', tone)}>{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-10">
            <Tabs
              label="Challenge sections"
              tabs={[
                { id: 'overview', label: 'Rules', icon: <ScrollText size={16} /> },
                { id: 'leaderboard', label: 'Leaderboard', icon: <Trophy size={16} /> },
                // With chat switched off, only the host still sees the tab, to turn it back on.
                ...(chatOn || c.canManage ? [{ id: 'chat' as const, label: 'Chat', icon: <MessageCircle size={16} /> }] : []),
                // Private challenges: people asking to join, for the host to accept or decline.
                ...(c.canManage && c.privacy !== 'public' ? [{ id: 'requests' as const, label: 'Requests', icon: <UserPlus size={16} /> }] : []),
                { id: 'progress', label: 'Progress', icon: <TrendingUp size={16} /> },
                // Hosts review photos and flagged camera sets for their own challenge.
                ...(reviewable ? [{ id: 'submissions' as const, label: 'Submissions', icon: <ClipboardCheck size={16} /> }] : []),
              ]}
              active={tab}
              onChange={setTab}
            />
            <div className="pt-6">
              {tab === 'overview' && <Rules c={c} />}
              {tab === 'leaderboard' && <Leaderboard id={c.id} />}
              {tab === 'chat' &&
                (chatOn ? (
                  <ChallengeChat id={c.id} joined={joined} canModerate={c.canManage} onTurnOff={c.canManage ? () => void setChat(false) : undefined} onSettingsChanged={onChanged} />
                ) : (
                  <ChatOff host={Boolean(c.canManage)} busy={savingChat} onTurnOn={() => void setChat(true)} />
                ))}
              {tab === 'progress' && <Progress id={c.id} />}
              {tab === 'requests' && c.canManage && <RequestsPanel path={`/challenges/${encodeURIComponent(c.id)}/requests`} kind="challenge" onDecided={onChanged} />}
              {tab === 'submissions' && reviewable && <HostReview challengeId={c.id} />}
            </div>
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          {joined ? (
            <>
              <InCard c={c} />
              {c.verification?.leetcode?.assigned && <TodayProblems challengeId={c.id} />}
            </>
          ) : (
            <JoinCard c={c} onJoin={() => setJoining(true)} />
          )}
          <SponsorCard c={c} onSponsored={onChanged} />
        </aside>
      </div>

      {!joined && c.status !== 'ended' && <div aria-hidden className="h-20 lg:hidden" />}
      {!joined && c.status !== 'ended' && (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-surface px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm text-slate">Stake</div>
              <div className="font-display text-lg font-semibold tabular">{stakeLabel(c)}</div>
              {joinBlockedReason(c) && <div role="status" className="text-xs text-slate">{joinBlockedReason(c)}</div>}
            </div>
            <Button onClick={() => setJoining(true)} disabled={!!joinBlockedReason(c)}>
              {c.stakeMode === 'none' ? 'Join for free' : `Join for ${usd(c.stakeMode === 'range' ? (c.stakeRange?.[0] ?? c.stake) : c.stake)}`}
            </Button>
          </div>
        </div>
      )}

      {joining && (
        <JoinSheet
          c={c}
          accessCode={accessCode}
          onJoined={onChanged}
          onClose={() => {
            setJoining(false)
            if (params.has('join')) setParams({}, { replace: true })
          }}
        />
      )}
      {sharing && (
        <ShareSheet
          title={`Invite people to ${c.title}`}
          intro={
            c.privacy === 'public'
              ? 'Anyone with the link can see the rules and join.'
              : 'This challenge is invite only. People need this link or code to join.'
          }
          link={c.inviteCode ? `${window.location.origin}/i/${c.inviteCode}` : `${window.location.origin}/c/${c.id}`}
          code={c.inviteCode}
          message={`Join me in ${c.title} on Stake-Sync. ${c.summary}`}
          challengeId={c.id}
          onClose={() => setSharing(false)}
        />
      )}
    </div>
  )
}

/* ----------------------------------------------------------------- Rules */

/** PRD §7: everything a challenge must show before anyone stakes. The API supplies exact wording. */
type RulesChallenge = Challenge & { disputeRules?: string; eligibility?: string; endsAt?: string }

function Rules({ c }: { c: RulesChallenge }) {
  const finishers = Math.max(1, Math.round(c.participants * 0.62))
  // Sponsor prizes go entirely to finishers; their share of forfeits is added at settlement.
  const share = c.sponsorPool / finishers
  const penalties = c.penalties.length
    ? c.penalties.map((p, i) => `${i === 0 ? '' : 'another '}${p}%`).join(', then ')
    : 'None. Missing the requirement forfeits the stake'
  const privacy = c.privacy === 'public' ? 'Public: anyone can find and join it' : c.privacy === 'org' ? `Members of ${c.org?.name ?? 'the organization'} only` : 'Private: invite only'
  const rows: [string, string][] = [
    ['Created by', c.org ? `${c.creator.name}, for ${c.org.name}` : c.creator.name],
    ['Requirement', c.requirement],
    ['Dates', `${shortDate(c.startsAt)} to ${shortDate(endDate(c))}. Join by ${shortDate(c.joinBy)}`],
    ['Ends', `After day ${c.durationDays}. Results settle once the dispute window closes and every day has a result`],
    ['Stake', c.stakeMode === 'none' ? 'No stake' : c.stakeMode === 'range' ? `Choose ${stakeLabel(c)}` : `${stakeLabel(c)}, the same for everyone`],
    ['Sponsor reward', c.sponsorPool ? `${usd(c.sponsorPool)} from ${c.org?.name ?? 'the sponsor'}` : 'None'],
    ['Reward split', c.distribution],
    ['Fees', c.fees?.summary ?? feesText(c.stakeMode !== 'none', c.currency === 'credits')],
    ['Free strikes', c.freeStrikes ? `${c.freeStrikes} missed ${c.mode === 'days' ? 'days' : 'checkpoints'} cost nothing` : 'None'],
    ['Penalties after that', penalties],
    ['Emergency freeze', c.freeze.allowed ? `One freeze of up to ${plural(c.freeze.days, 'day')}` : 'Not allowed'],
    ['Verification', howChecked(c.providers)],
    ['Disputes', c.disputeRules ?? 'Open within 48 hours of a result. Affected money stays locked until resolved'],
    ['Who can join', c.eligibility ?? `${c.verificationLevel} level. ${c.privacy === 'public' ? 'Open to everyone' : c.privacy === 'org' ? 'Organization members only' : 'Invite only'}`],
    ['Privacy', privacy],
    ['Participants', `${c.participants.toLocaleString('en-US')}${c.limit ? ` of ${c.limit} places` : ', no limit'}`],
  ]
  return (
    <div className="space-y-8">
      <p className="max-w-2xl text-[17px]">{c.description}</p>

      {c.stakeMode !== 'none' && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 rounded-3xl bg-ink p-6 text-white sm:grid-cols-3 sm:p-7">
          <div className="sm:col-span-3">
            <h2 className="text-xl font-semibold">If you finish</h2>
          </div>
          <div>
            <div className="text-sm text-white/70">Your stake back</div>
            <div className="font-display text-3xl font-bold tabular">{usd(c.stake)}</div>
          </div>
          <div>
            <div className="text-sm text-white/70">Estimated reward</div>
            <div className="font-display text-3xl font-bold text-gold tabular">{c.sponsorPool ? `+${usd(share, { cents: true })}` : '+ share of forfeits'}</div>
          </div>
          <p className="text-sm text-white/70 sm:self-end">
            Estimate assumes about {plural(finishers, 'finisher')}, plus{' '}
            {100 - (c.fees?.platformSharePercent ?? FEES.platformSharePct)}% of forfeited {c.currency === 'credits' ? 'credits' : 'stakes'} shared at settlement.
          </p>
        </div>
      )}

      <section>
        <h2 className="text-2xl font-bold">What’s checked</h2>
        <p className="mt-1 text-slate">Every rule below is checked {c.mode === 'days' ? 'for each day' : 'over the challenge'}. Optional rules never cost you a day.</p>
        <div className="mt-4">
          <RulesMatrix rows={matrixRows(matrixFor(c))} />
        </div>
        <div className="mt-4">
          <AtStake o={outcomes({ ...matrixFor(c), freeStrikes: c.freeStrikes, penalties: c.penalties, staked: c.stakeMode !== 'none', duel: c.format === 'duel' })} />
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-2xl font-bold">The rules</h2>
          <span className="inline-flex items-center gap-1.5 text-sm text-slate">
            <Lock size={14} /> Locked once people join
          </span>
        </div>
        <dl className="mt-4 divide-y divide-line border-y border-line">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3.5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
              <dt className="text-[15px] text-slate">{k}</dt>
              <dd className="text-[15px] font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}

/* ----------------------------------------------------------- Leaderboard */

function Leaderboard({ id }: { id: string }) {
  const src = useApiData<LeaderRow[]>(`/challenges/${encodeURIComponent(id)}/leaderboard`)
  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <PanelSkeleton rows={5} />
  const rows = src.data
  if (!rows.length) return <p className="rounded-2xl bg-ground p-6 text-center text-slate">The leaderboard fills in once people start verifying days.</p>
  return (
    <div>
      <p className="text-[15px] text-slate">Ranked by verified days, then consistency. How much someone staked never affects rank.</p>
      <table className="mt-4 w-full text-[15px]">
        <thead>
          <tr className="border-b border-line text-left text-sm text-slate">
            <th className="w-14 py-2 font-normal">Rank</th>
            <th className="py-2 font-normal">Participant</th>
            <th className="py-2 text-right font-normal">Verified</th>
            <th className="hidden py-2 text-right font-normal sm:table-cell">Consistency</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <Fragment key={r.rank}>
              {i > 0 && r.rank - rows[i - 1].rank > 1 && (
                <tr aria-hidden>
                  <td colSpan={4} className="py-1 text-center text-slate">
                    ⋯
                  </td>
                </tr>
              )}
              <tr className={cx('border-b border-line', r.you && 'bg-cobalt-soft')}>
                <td className={cx('py-3 pl-2 font-display font-semibold tabular', r.rank <= 3 && 'text-gold-ink')}>{r.rank}</td>
                <td className="py-3">
                  <span className="flex items-center gap-2.5">
                    <Avatar person={r.person} size={30} />
                    <span className="font-medium">{r.you ? 'You' : r.person.name}</span>
                  </span>
                </td>
                <td className="py-3 text-right tabular">{plural(r.completed, 'day')}</td>
                <td className="hidden py-3 pr-2 text-right tabular sm:table-cell">{r.consistency}%</td>
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ------------------------------------------------------------------ Chat */



/* -------------------------------------------------------------- Progress */

function Progress({ id }: { id: string }) {
  const src = useApiData<FeedItem[]>(`/challenges/${encodeURIComponent(id)}/feed`)
  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <PanelSkeleton rows={4} />
  if (!src.data.length) return <p className="rounded-2xl bg-ground p-6 text-center text-slate">Progress from everyone in the challenge shows up here.</p>
  return (
    <ul className="space-y-3">
      {src.data.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-surface p-4">
          <span className={cx('size-2.5 rounded-full', f.kind === 'milestone' ? 'bg-gold' : f.kind === 'rank' ? 'bg-calm' : 'bg-cobalt')} />
          <span className="flex-1 text-[15px]">
            {f.text}
            {f.kind === 'day' && ' 🔥'}
          </span>
          <span className="text-xs text-slate">{new Date(f.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
        </li>
      ))}
    </ul>
  )
}

/* ----------------------------------------------------------- Side cards */

/** Why joining is blocked, or null when the challenge can be joined. */
function joinBlockedReason(c: Challenge): string | null {
  if (c.status === 'ended') return 'This challenge has ended.'
  if (c.status === 'settling') return 'This challenge is wrapping up and paying out, so it can’t take new people.'
  if (c.status === 'live' && daysUntil(c.joinBy) < 0) return `Joining closed on ${shortDate(c.joinBy)}. The challenge is already underway.`
  if (c.limit && c.limit - c.participants <= 0) return 'Every spot is taken.'
  return null
}


function JoinCard({ c, onJoin }: { c: Challenge; onJoin: () => void }) {
  const ledger = useLedger()
  const closes = useCountdown(`${c.joinBy}T23:59:00+01:00`)
  const spots = c.limit ? c.limit - c.participants : null
  const blocked = joinBlockedReason(c)
  const open = !blocked
  const credits = c.currency === 'credits'
  const kind = creditKind(c)

  return (
    <div className="hidden rounded-3xl bg-surface p-6 shadow-(--shadow-lift) lg:block">
      <div className="text-sm text-slate">Stake to join</div>
      <div className="mt-0.5 font-display text-4xl font-bold tabular">{stakeLabel(c, { amountOnly: true })}</div>
      {kind && (
        <span
          className={cx(
            'mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
            kind.kind === 'bought' ? 'bg-cobalt-soft text-cobalt-deep' : 'bg-gold-soft text-gold-ink',
          )}
        >
          {kind.label} · {kind.note}
        </span>
      )}
      <p className="mt-2 text-sm text-slate">
        {kind
          ? `Paid from your ${kind.kind} credits and returned when you finish.${kind.kind === 'welcome' ? ' Bought credits can’t be used here.' : ' Welcome credits can’t be used here.'}`
          : 'Returned when you finish. Held in escrow, not by us.'}
      </p>
      <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-[15px]">
        <li className="flex justify-between">
          <span className="text-slate">{credits ? (c.creditPool === 'bought' ? 'Your bought credits' : 'Your welcome credits') : 'Your balance'}</span>
          <span className="font-semibold tabular">{usd(credits ? (c.creditPool === 'bought' ? ledger.creditsBought : ledger.creditsWelcome) : ledger.available, { cents: true })}</span>
        </li>
        <li className="flex justify-between">
          <span className="text-slate">Joining closes</span>
          <span className="font-semibold">{open ? closes.label.replace(' left', '') : 'Closed'}</span>
        </li>
        {spots !== null && (
          <li className="flex justify-between">
            <span className="text-slate">Spots left</span>
            <span className="font-semibold tabular">{spots}</span>
          </li>
        )}
      </ul>
      <Button className="mt-6 w-full" size="lg" onClick={onJoin} disabled={!open}>
        {c.stakeMode === 'none' ? 'Join for free' : 'Review rules and join'}
      </Button>
      {blocked && (
        <p role="status" className="mt-2 text-center text-sm text-slate">
          {blocked}
        </p>
      )}
      <div className="mt-4">
        <Providers providers={c.providers} />
      </div>
    </div>
  )
}

function InCard({ c }: { c: Challenge }) {
  const src = useApiData<Participation | null>(`/challenges/${encodeURIComponent(c.id)}/progress`)
  const p = src.data
  const [remind, setRemind] = useState(false)
  const [proof, setProof] = useState<'photo' | 'health' | 'post' | 'friends' | 'checkin' | null>(null)
  const toast = useToast()
  const [submitted, setSubmitted] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const ledger = useLedger()
  // Proof can only be captured once day 1 has begun.
  const started = Boolean(p && p.today >= 1 && p.nextDeadline)
  // USDC stakes sit in escrow, and the program has no way to leave yet. Once it's over there's nothing to leave.
  const running = Boolean(p && (p.today === 0 || p.nextDeadline))
  const canLeave = running && (c.currency === 'credits' || c.stakeMode === 'none')
  if (p?.leftAt) {
    return (
      <div className="rounded-3xl bg-ink p-6 text-white">
        <div className="flex items-center gap-2 text-sm font-semibold text-white/70">
          <span className="size-2 rounded-full bg-white/40" /> You left on {shortDate(p.leftAt)}
        </div>
        <p className="mt-3 text-white/70">
          {p.stake > 0 ? `Your ${usd(p.stake)} stake${c.currency === 'credits' ? ` in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits` : ''} was forfeited.` : 'Your checks have stopped.'} You’re listed as not finished.
        </p>
        <Button to="/explore" variant="gold" className="mt-6 w-full">
          Find another challenge
        </Button>
      </div>
    )
  }
  return (
    <div className="rounded-3xl bg-ink p-6 text-white">
      <div className="flex items-center gap-2 text-sm font-semibold text-calm">
        <span className="size-2 rounded-full bg-calm" /> You’re in
      </div>
      {p ? (
        <>
          <div className="mt-2 font-display text-4xl font-bold tabular">
            {c.mode === 'count' ? `${p.count} / ${c.targetCount}` : `Day ${p.today} / ${c.durationDays}`}
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
            <span className="text-sm text-white/70">Strikes left</span>
            <Strikes total={c.freeStrikes} used={p.strikesUsed} size={18} className="[&_.heart.text-line]:text-white/70" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-white/70">Your stake</span>
            <span className="font-semibold tabular">
              {usd(p.stake)}
              {c.currency === 'credits' && ' credits'}
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-sm text-white/70">Position</span>
            <span className="font-semibold tabular">{p.position ? `#${p.position}` : '—'}</span>
          </div>
        </>
      ) : (
        <p className="mt-2 text-white/70">Day 1 starts {shortDate(c.startsAt)}. We’ll remind you the day before.</p>
      )}
      {started && c.providers.includes('Reading') && (
        <Button to={`/read/${c.id}`} variant="gold" className="mt-6 w-full">
          <BookOpen size={18} /> Read today’s pages
        </Button>
      )}
      {started && c.providers.includes('Camera') && (
        <Button to={`/workout/${c.id}`} variant="gold" className="mt-6 w-full">
          Start today’s set
        </Button>
      )}
      {started && c.providers.includes('Photo') && (
        <Button variant="gold" className="mt-6 w-full" disabled={submitted} onClick={() => setProof('photo')}>
          {submitted ? 'Today’s photo is being reviewed' : 'Submit today’s photo'}
        </Button>
      )}
      {started && c.providers.includes('Friends') && (
        <Button variant="gold" className="mt-6 w-full" onClick={() => setProof('friends')}>
          Post my day · confirm others
        </Button>
      )}
      {started && c.providers.includes('Check-in') && (
        <Button variant="gold" className="mt-6 w-full" onClick={() => setProof('checkin')}>
          Check in
        </Button>
      )}
      {started && c.providers.includes('Post') && (
        <Button variant="gold" className="mt-6 w-full" onClick={() => setProof('post')}>
          Share today’s post
        </Button>
      )}
      {started && c.providers.includes('Health') && (
        <Button variant="gold" className="mt-6 w-full" onClick={() => setProof('health')}>
          Sync steps from my phone
        </Button>
      )}
      <Button to="/dashboard" variant="secondary" className={cx('w-full ring-0', started && ['Camera', 'Photo', 'Health', 'Post', 'Friends', 'Check-in', 'Reading'].some((x) => c.providers.includes(x as never)) ? 'mt-2' : 'mt-6')}>
        Open my progress
      </Button>
      <Button variant="ghost" className="mt-2 w-full text-white hover:bg-white/10" onClick={() => setRemind(true)}>
        <CalendarPlus size={17} /> Daily calendar reminder
      </Button>
      {canLeave && (
        <button type="button" onClick={() => setLeaving(true)} className="mt-4 w-full rounded-lg py-2 text-sm font-semibold text-white/70 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
          Leave challenge
        </button>
      )}
      {leaving && p && (
        <LeaveChallengeSheet
          c={c}
          stake={p.stake}
          onClose={() => setLeaving(false)}
          onLeft={() => {
            src.refresh()
            ledger.refresh()
          }}
        />
      )}
      {remind && <CalendarReminderSheet challenges={[c]} onClose={() => setRemind(false)} />}
      {proof === 'photo' && <PhotoProofSheet c={c} onClose={() => setProof(null)} onSubmitted={() => {
            setSubmitted(true)
            toast({ title: 'Photo sent for review', body: 'Today counts as checking until a reviewer approves it.' })
          }} />}
      {proof === 'health' && <HealthAppSheet onClose={() => setProof(null)} />}
      {proof === 'friends' && <FriendsSheet c={c} onClose={() => setProof(null)} />}
      {proof === 'checkin' && <CheckinSheet c={c} onClose={() => setProof(null)} />}
      {proof === 'post' && <PostProofSheet c={c} onClose={() => setProof(null)} onSubmitted={() => toast({ title: 'Post counted', body: 'Today is done.' })} />}
    </div>
  )
}

/* ------------------------------------------------------------- Join flow */

type JoinStep = 'rules' | 'accounts' | 'stake' | 'done'

function JoinSheet({ c, accessCode, onJoined, onClose }: { c: Challenge; accessCode?: string | null; onJoined?: () => void; onClose: () => void }) {
  const ledger = useLedger()
  const toast = useToast()
  const { session } = useAuth()
  const steps: JoinStep[] = c.stakeMode === 'none' ? ['rules', 'accounts', 'done'] : ['rules', 'accounts', 'stake', 'done']
  const [step, setStep] = useState<JoinStep>('rules')
  const [accepted, setAccepted] = useState(false)
  const [linked, setLinked] = useState<string[]>(session?.connected ?? [])
  const [amount, setAmount] = useState(c.stakeMode === 'range' ? (c.stakeRange?.[0] ?? c.stake) : c.stake)
  const [paying, setPaying] = useState(false)
  const [remind, setRemind] = useState(false)
  const [topUp, setTopUp] = useState(false)
  const [connecting, setConnecting] = useState<Provider | null>(null)
  // GitHub challenges where each member pushes to their own repository: which one is theirs.
  const ownRepo = Boolean(c.verification?.github?.ownRepo)
  const [repo, setRepo] = useState('')
  const repoName = repo.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '').replace(/\.git$|\/+$/g, '')
  const repoOk = !ownRepo || /^[\w.-]+\/[\w.-]+$/.test(repoName)
  const body = useRef<HTMLDivElement>(null)
  const idx = steps.indexOf(step)
  const allLinked = c.providers.every((p) => isLinked(p, linked, c.verification))
  // Credit stakes come from credits with no wallet to sign, and pay the same joining fee.
  const credits = c.currency === 'credits'
  // Each challenge keeps the fee it was created with.
  const joinPct = c.fees?.joinPercent ?? FEES.joinPct
  const fee = c.stakeMode === 'none' ? 0 : joinFee(amount, joinPct)
  const total = amount + fee
  // A credit challenge takes one kind of credits only: welcome or bought, never both.
  const balance = credits ? (c.creditPool === 'bought' ? ledger.creditsBought : ledger.creditsWelcome) : ledger.available
  const enough = balance >= total

  useGSAP(
    () => {
      if (!prefersMotion()) return
      if (step === 'done') {
        gsap.from('[data-done-mark]', { scale: 0, rotate: -40, duration: 0.6, ease: 'back.out(2.4)' })
        gsap.from('[data-done-copy] > *', { y: 10, autoAlpha: 0, stagger: 0.08, duration: 0.4, delay: 0.25 })
      } else {
        gsap.from('[data-join-step] > *', { x: 20, autoAlpha: 0, duration: 0.35, stagger: 0.04, ease: 'power3.out', clearProps: 'all' })
      }
    },
    { scope: body, dependencies: [step] },
  )

  const q = accessCode ? `?code=${encodeURIComponent(accessCode)}` : ''
  const path = `/challenges/${encodeURIComponent(c.id)}`

  /**
   * The real join: accept the exact rules document (by its hash), then, for a stake, the person's
   * wallet signs the escrow deposit and we confirm it. Backing out of the signature undoes the join.
   */
  async function joinLive(sign?: SignBytes) {
    try {
      const rules = await api<{ hash: string }>(`${path}/rules${q}`)
      const r = await api<{ status: 'active' | 'needs_signature'; transaction?: string }>(`${path}/join`, {
        method: 'POST',
        body: { acceptedRulesHash: rules.hash, ...(c.stakeMode !== 'none' ? { stake: amount } : {}), ...(accessCode ? { code: accessCode } : {}), ...(ownRepo ? { repo: repoName } : {}) },
      })
      if (r.status === 'needs_signature') {
        if (!sign || !r.transaction) throw new ApiError('Connect your wallet to join this challenge.', 'needs_wallet', 0)
        try {
          const signature = await signAndSubmit(r.transaction, sign)
          await api(`${path}/join/confirm`, { method: 'POST', body: { signature } })
        } catch (e) {
          void api(`${path}/join`, { method: 'DELETE' }).catch(() => {})
          throw e
        }
      }
      ledger.refresh()
      onJoined?.()
      toast({
        title: `You’re in ${c.title}`,
        body:
          c.stakeMode === 'none'
            ? 'No stake needed. Good luck.'
            : credits
              ? `${usd(amount)} in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits is staked${fee > 0 ? `, plus a ${usd(fee, { cents: true })} joining fee` : ''}. Good luck.`
              : `${usd(amount)} is in escrow, plus a ${usd(fee, { cents: true })} joining fee.`,
      })
      setStep('done')
    } catch (err) {
      const code = err instanceof ApiError ? err.code : ''
      const declined = /reject|declin|cancel/i.test(String(err))
      if (code === 'insufficient_balance') setTopUp(true)
      if (['repo_required', 'repo_not_found', 'repo_not_yours'].includes(code)) setStep('accounts')
      if (credits) ledger.refresh() // undo the optimistic spend
      toast({
        tone: 'error',
        title: declined ? 'Join cancelled' : 'Couldn’t join',
        body: err instanceof ApiError ? err.message : declined ? 'You declined it in your wallet, so nothing was taken.' : 'Nothing was taken. Please try again.',
        inbox: false,
      })
    }
  }

  /** No stake, or a credit stake: nothing for a wallet to sign. */
  async function joinUnsigned() {
    setPaying(true)
    if (credits) ledger.spendCredits(total, c.creditPool ?? 'welcome')
    await joinLive()
    setPaying(false)
  }

  // Optimistic: you're in immediately; the escrow transaction confirms in the background.

  const footer =
    step === 'rules' ? (
      <Button className="w-full" disabled={!accepted} onClick={() => setStep('accounts')}>
        Continue
      </Button>
    ) : step === 'accounts' ? (
      <Button className="w-full" disabled={!allLinked || !repoOk} busy={paying} onClick={() => (c.stakeMode === 'none' ? void joinUnsigned() : setStep('stake'))}>
        {c.stakeMode === 'none' ? 'Join challenge' : 'Continue'}
      </Button>
    ) : step === 'stake' && credits ? (
      <Button className="w-full" disabled={!enough} busy={paying} onClick={() => void joinUnsigned()}>
        {enough ? `Stake ${usd(total, { cents: true })} in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits and join` : `Not enough ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits`}
      </Button>
    ) : step === 'stake' && !ledger.realMoney ? (
      <Button className="w-full" disabled>
        Real-money stakes are coming soon
      </Button>
    ) : step === 'stake' ? (
      enough ? (
        <Suspense fallback={<Button className="w-full" busy>Pay {usd(total, { cents: true })} and join</Button>}>
          <SignButton label={`Pay ${usd(total, { cents: true })} and join`} busyLabel="Waiting for your wallet" onSign={joinLive} />
        </Suspense>
      ) : (
        // Short on USDC: pay the difference from SOL if the wallet has enough (Solana mainnet), else add money.
        network.chain === 'stellar' ? (
          <Button className="w-full" onClick={() => setTopUp(true)}>
            Add {usd(total - ledger.available, { cents: true })} to continue
          </Button>
        ) : (
        <Suspense fallback={<Bone className="h-12 w-full rounded-xl" />}>
          <PayWithSol
            shortfall={total - ledger.available}
            label={`Pay with SOL and join`}
            onPay={joinLive}
            fallback={
              <Button className="w-full" onClick={() => setTopUp(true)}>
                Add {usd(total - ledger.available, { cents: true })} to continue
              </Button>
            }
            alternative={
              <Button variant="ghost" className="w-full" onClick={() => setTopUp(true)}>
                Or add {usd(total - ledger.available, { cents: true })}
              </Button>
            }
          />
        </Suspense>
        )
      )
    ) : (
      <Button className="w-full" to="/dashboard">
        Go to my progress
      </Button>
    )

  return (
    <>
    <Sheet title={step === 'done' ? 'You’re in' : `Join ${c.title}`} onClose={onClose} footer={footer}>
      <div ref={body}>
        {step !== 'done' && (
          <div className="mb-5 flex gap-1.5" aria-label={`Step ${idx + 1} of ${steps.length - 1}`}>
            {steps.slice(0, -1).map((s, i) => (
              <span key={s} className={cx('h-1 flex-1 rounded-full', i <= idx ? 'bg-cobalt' : 'bg-tile')} />
            ))}
          </div>
        )}

        {step === 'rules' && (
          <div data-join-step>
            <p className="text-[15px] text-slate">These rules are locked for everyone once the challenge starts.</p>
            <h3 className="mt-4 font-sans text-sm font-semibold">What’s checked</h3>
            <div className="mt-2">
              <RulesMatrix rows={matrixRows(matrixFor(c))} compact />
            </div>
            <h3 className="mt-5 font-sans text-sm font-semibold">What’s at stake</h3>
            <div className="mt-2">
              <AtStake o={outcomes({ ...matrixFor(c), freeStrikes: c.freeStrikes, penalties: c.penalties, staked: c.stakeMode !== 'none', duel: c.format === 'duel' })} stacked />
            </div>
            <ul className="mt-4 divide-y divide-line rounded-2xl bg-ground px-4 text-[15px]">
              {[c.distribution, `Fees: ${c.fees?.summary ?? feesText(c.stakeMode !== 'none', credits)}`].map((r) => (
                <li key={r} className="flex items-start gap-2.5 py-3">
                  <Check size={17} strokeWidth={3} className="mt-0.5 shrink-0 text-cobalt" />
                  {r}
                </li>
              ))}
            </ul>
            <label className="mt-5 flex cursor-pointer items-start gap-3 text-[15px]">
              <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 size-4 accent-[var(--color-cobalt)]" />
              I’ve read the full rules and accept them, including how penalties and rewards work.
            </label>
          </div>
        )}

        {step === 'accounts' && (
          <div data-join-step>
            <p className="text-[15px] text-slate">This challenge checks your progress with these.</p>
            <ul className="mt-4 space-y-2">
              {c.providers.map((p) => {
                const on = isLinked(p, linked, c.verification)
                const needs = CONNECTABLE.includes(p)
                return (
                  <li key={p} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5">
                    <ProviderMark provider={p} size={22} />
                    <span className="flex-1">
                      <span className="block font-semibold">{p === 'Post' ? `A public post on ${postPlatformLabels(c.verification).join(', ').replace(/, ([^,]*)$/, ' or $1')}` : p}</span>
                      {!needs && <span className="block text-sm text-slate">Nothing to connect. You’ll send proof from this page each day.</span>}
                    </span>
                    {!needs ? null : on ? (
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-calm">
                        <Check size={16} strokeWidth={3} /> Connected
                      </span>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setConnecting(p)}>
                        Connect
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
            {ownRepo && (
              <label className="mt-4 block rounded-2xl bg-surface p-4 ring-1 ring-line">
                <span className="block font-semibold">Your repository</span>
                <span className="block text-sm text-slate">
                  Each member pushes to their own. Only commits to this one count, and it must be on your connected GitHub account.
                </span>
                <span className="mt-3 flex items-center rounded-xl bg-ground ring-1 ring-transparent focus-within:ring-cobalt/40">
                  <span className="pl-3 text-[15px] text-slate">github.com/</span>
                  <input
                    id="join-repo"
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="your-name/leetcode"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-base outline-none sm:text-[15px]"
                  />
                </span>
                {repo && !repoOk && <span className="mt-1.5 block text-sm text-miss">Use owner/name, like your-name/leetcode.</span>}
              </label>
            )}
            {connecting && (
              <ConnectProviderSheet provider={connecting} onClose={() => setConnecting(null)} onConnected={(x) => setLinked((v) => [...v, x])} />
            )}
          </div>
        )}

        {step === 'stake' && (
          <div data-join-step>
            {c.stakeMode === 'range' && c.stakeRange && (
              <label className="block">
                <span className="text-sm font-semibold">Choose your stake</span>
                <div className="mt-3 flex items-center gap-4">
                  <input
                    type="range"
                    min={c.stakeRange[0]}
                    max={c.stakeRange[1]}
                    step={1}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value))}
                    className="flex-1 accent-[var(--color-cobalt)]"
                  />
                  <span className="w-16 text-right font-display text-xl font-semibold tabular">{usd(amount)}</span>
                </div>
                <span className="mt-1 block text-sm text-slate">A bigger stake doesn’t change your rank or reward share.</span>
              </label>
            )}
            <dl className="mt-5 space-y-2.5 rounded-2xl bg-ground p-4 text-[15px]">
              <div className="flex justify-between">
                <dt className="text-slate">{credits ? 'Your credits' : 'Available balance'}</dt>
                <dd className="tabular">{usd(balance, { cents: true })}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate">{credits ? `Stake, in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits` : 'Stake, held in escrow'}</dt>
                <dd className="tabular">−{usd(amount, { cents: true })}</dd>
              </div>
              {fee > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate">Joining fee ({joinPct}%, refunded if cancelled)</dt>
                  <dd className="tabular">−{usd(fee, { cents: true })}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-2.5 font-semibold">
                <dt>{credits ? 'Credits after' : 'Balance after'}</dt>
                <dd className={cx('tabular', !enough && 'text-miss')}>{usd(balance - total, { cents: true })}</dd>
              </div>
            </dl>
            {!enough && (
              <p className="mt-3 text-sm text-miss">
                {credits
                  ? `You have ${usd(balance, { cents: true })} in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits${fee > 0 ? ` and need ${usd(total, { cents: true })} with the joining fee` : ''}.${c.stakeMode === 'range' ? ' Choose a smaller stake.' : ''}`
                  : `You need ${usd(total - ledger.available, { cents: true })} more to join.${network.chain === 'solana' && network.cluster === 'mainnet-beta' ? ' If your wallet has SOL, we can convert it for you.' : ''}`}
              </p>
            )}
            <p className="mt-4 text-sm text-slate">
              {credits
                ? `Your staked credits come back when you finish (less any penalties), plus your share of the ${100 - (c.fees?.platformSharePercent ?? FEES.platformSharePct)}% of forfeited credits that finishers split. Credits can’t be withdrawn.`
                : 'Your stake comes back when you finish (less any penalties), plus your share of the rewards. You can see it under “In challenges” in your wallet the whole time.'}
            </p>
          </div>
        )}

        {step === 'done' && (
          <div className="flex flex-col items-center py-4 text-center">
            <span data-done-mark className="grid size-16 place-items-center rounded-full bg-calm text-white">
              <Check size={30} strokeWidth={3} />
            </span>
            <div data-done-copy>
              <h3 className="mt-5 text-2xl font-bold">Welcome to {c.title}</h3>
              <p className="mt-2 text-slate">
                {c.stakeMode === 'none' ? 'No stake needed.' : credits ? `${usd(amount)} in ${c.creditPool === 'bought' ? 'bought' : 'welcome'} credits is staked.` : `${usd(amount)} is going into escrow.`}{' '}
                {c.status === 'open' ? `Day 1 starts ${shortDate(c.startsAt)}.` : 'Your first check runs tonight.'}
              </p>
              {c.stakeMode !== 'none' && !credits && (
                <p role="status" className={cx('mx-auto mt-3 w-fit rounded-full px-3 py-1 text-sm font-semibold', paying ? 'is-busy bg-tile text-slate' : 'bg-calm-soft text-calm')}>
                  {paying ? 'Confirming your stake' : 'Stake confirmed and locked in escrow'}
                </p>
              )}
              <p className="mt-4 inline-flex items-center gap-1.5 text-sm text-slate">
                <Users size={15} /> {c.participants.toLocaleString('en-US')} others are in. Say hi in the chat.
              </p>
              <button
                type="button"
                onClick={() => setRemind(true)}
                className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-ground p-4 text-left transition-colors hover:bg-tile"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cobalt text-white">
                  <CalendarPlus size={19} />
                </span>
                <span>
                  <span className="block font-semibold">Add a daily reminder to your calendar</span>
                  <span className="text-sm text-slate">Get an alert before each day’s deadline</span>
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
    {remind && <CalendarReminderSheet challenges={[c]} onClose={() => setRemind(false)} />}
    {topUp && <AddMoneySheet need={amount - ledger.available} onClose={() => setTopUp(false)} />}
    </>
  )
}
