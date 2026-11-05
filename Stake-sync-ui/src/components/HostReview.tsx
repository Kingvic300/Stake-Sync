import { Camera, Check, ExternalLink, Flag, ImageOff, Play, X, BookOpen } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import type { Person, ProofState } from '../data/types'
import { api, ApiError, BASE } from '../lib/api'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import { useToast } from '../toast/context'
import { RetryPanel } from './RetryPanel'
import { Sheet } from './Sheet'
import { Bone, PanelSkeleton } from './Skeleton'
import { Avatar, Button, Field, ProofChip, Tag } from './ui'

/** GET /verification/challenges/:id/submissions */
interface Submission {
  id: string
  kind: 'photo' | 'camera' | 'health' | 'reading'
  day: number
  submitted: string
  note?: string
  value: number | null
  reps?: number
  flags: string[]
  status: 'pending_review' | 'auto_approved' | 'approved' | 'rejected'
  reviewReason?: string | null
  hasFile: boolean
  /** For photo challenges: whether the proof is a photo or a video */
  media: 'photo' | 'video' | null
  /** A camera set with its recording attached */
  hasClip: boolean
  user: Person
  /** Your own submission: someone else has to review it */
  mine: boolean
  /** Clean: when the rule check runs if nobody reviews it. Held: when it's rejected if nobody confirms it. */
  reviewBy: string
  /** Our checks flagged it, so it never counts without a person approving it */
  held: boolean
  /** Fair-play photo challenges: the code the photo should show */
  code?: string
  /** Set when the host didn't review it and the rule check decided */
  autoReview: { passed: boolean; checks: { rule: string; ok: boolean; detail: string }[] } | null
}

/** An automatic daily check (GitHub, LeetCode…) and what it found. */
interface Check {
  id: string
  day: number
  provider: string
  state: ProofState
  detail: string
  evidence: { commits?: { sha: string; repo: string; message: string; changed?: number; largest?: number }[]; pullRequests?: { url: string; title?: string; repo?: string }[]; pushChecked?: boolean }
  /** Held for the host: why, and when it counts anyway */
  review?: { reason: string; by: string | null } | null
  user: Person
  mine: boolean
}

interface Queue {
  reviewDeadlineHours: number
  proofs: Submission[]
  checks: Check[]
}

const STATUS: Record<Submission['status'], { label: string; tone: 'plain' | 'gold' | 'cobalt' | 'ink' }> = {
  pending_review: { label: 'Waiting', tone: 'gold' },
  auto_approved: { label: 'Auto-approved', tone: 'plain' },
  approved: { label: 'Approved', tone: 'cobalt' },
  rejected: { label: 'Rejected', tone: 'ink' },
}

/** The host's queue: look through every proof sent to the challenge and decide the waiting ones. */
export function HostReview({ challengeId }: { challengeId: string }) {
  const src = useApiData<Queue>(`/verification/challenges/${encodeURIComponent(challengeId)}/submissions`)
  const [filter, setFilter] = useState<'waiting' | 'all'>('waiting')
  const [rejecting, setRejecting] = useState<Submission | null>(null)
  const [reporting, setReporting] = useState<Check | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const toast = useToast()

  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <PanelSkeleton rows={4} />
  const { proofs, checks, reviewDeadlineHours } = src.data
  const waiting = proofs.filter((s) => s.status === 'pending_review')
  const list = filter === 'waiting' ? waiting : proofs
  const setProofs = (fn: (all: Submission[]) => Submission[]) => src.setData((q) => q && { ...q, proofs: fn(q.proofs) })

  async function decide(s: Submission, approve: boolean, reason: string) {
    setBusy(s.id)
    const status = approve ? 'approved' : 'rejected'
    setProofs((all) => all.map((x) => (x.id === s.id ? { ...x, status, reviewReason: reason } : x)))
    try {
      await api(`/verification/submissions/${s.id}/review`, { method: 'POST', body: { approve, reason } })
      toast({
        title: approve ? 'Submission approved' : 'Submission rejected',
        body: approve ? `Day ${s.day} counts for ${s.user.name}.` : `${s.user.name} can resubmit or dispute it.`,
        inbox: false,
      })
      setRejecting(null)
    } catch (err) {
      setProofs((all) => all.map((x) => (x.id === s.id ? s : x)))
      toast({ tone: 'error', title: 'Decision not saved', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      if (err instanceof ApiError && err.status === 409) src.refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-10">
      {proofs.length > 0 && (
        <section>
          <h2 className="text-xl font-bold">Uploaded proofs</h2>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] text-slate">
              {waiting.length ? `${waiting.length} waiting for you.` : 'Nothing waiting.'} Anything you don’t review within {reviewDeadlineHours} hours of the
              day ending is checked against the challenge rules instead. Proofs our checks flagged always need a person.
            </p>
            <div className="flex gap-1 rounded-xl bg-ground p-1" role="group" aria-label="Show">
              {(['waiting', 'all'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setFilter(f)}
                  className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold', filter === f ? 'bg-surface text-ink shadow-sm' : 'text-slate hover:text-ink')}
                >
                  {f === 'waiting' ? `Waiting (${waiting.length})` : `All (${proofs.length})`}
                </button>
              ))}
            </div>
          </div>

          {list.length === 0 ? (
            <p className="mt-4 rounded-3xl bg-surface p-6 text-center text-slate ring-1 ring-line/70">
              {filter === 'waiting' ? 'You’re all caught up. New photos and flagged sets show up here.' : 'No submissions yet.'}
            </p>
          ) : (
            <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {list.map((s) => {
                const st = STATUS[s.status]
                const open = s.status === 'pending_review' && !s.mine
                return (
                  <li key={s.id} className="flex flex-col overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70">
                    {s.media === 'video' ? (
                      <Clip id={s.id} part="main" has={s.hasFile} />
                    ) : s.kind === 'photo' ? (
                      <Photo id={s.id} has={s.hasFile} />
                    ) : (
                      <RepsTile s={s} />
                    )}
                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar person={s.user} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{s.mine ? `${s.user.name} (you)` : s.user.name}</span>
                          <span className="block text-sm text-slate">
                            Day {s.day}, {new Date(s.submitted).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                          </span>
                        </span>
                        <Tag tone={st.tone}>{st.label}</Tag>
                      </div>
                      {s.note && <p className="mt-3 text-[15px]">“{s.note}”</p>}
                      {s.code && (
                        <p className="mt-3 inline-flex items-center gap-2 rounded-xl bg-cobalt-soft px-3 py-1.5 text-sm text-cobalt-deep">
                          Look for today’s code in it: <span className="font-display text-base font-bold tracking-widest tabular">{s.code}</span>
                        </p>
                      )}
                      {s.flags.length > 0 && (
                        <ul className="mt-3 space-y-1 text-sm text-gold-ink">
                          {s.flags.map((f) => (
                            <li key={f}>• {f}</li>
                          ))}
                        </ul>
                      )}
                      {s.status === 'pending_review' &&
                        (s.held ? (
                          <p className="mt-3 text-sm font-semibold text-gold-ink">
                            Flagged, so it won’t count until someone approves it. Rejected {until(s.reviewBy)} if nobody does.
                          </p>
                        ) : (
                          <p className="mt-3 text-sm text-slate">Checked against the challenge rules {until(s.reviewBy)} if you don’t review it</p>
                        ))}
                      {s.autoReview ? (
                        <RuleResults r={s.autoReview} />
                      ) : (
                        s.reviewReason && s.status !== 'pending_review' && <p className="mt-3 text-sm text-slate">Reason: {s.reviewReason}</p>
                      )}
                      {open && (
                        <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                          <Button size="sm" variant="secondary" disabled={busy === s.id} onClick={() => setRejecting(s)}>
                            <X size={15} /> Reject
                          </Button>
                          <Button size="sm" busy={busy === s.id} onClick={() => void decide(s, true, 'Approved by the host')}>
                            <Check size={15} /> Approve
                          </Button>
                        </div>
                      )}
                      {s.mine && s.status === 'pending_review' && <p className="mt-auto pt-4 text-sm text-slate">Someone else reviews your own submissions.</p>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      <section>
        <h2 className="text-xl font-bold">Automatic checks</h2>
        <p className="mt-2 text-[15px] text-slate">
          Results read from each person’s connected accounts. Days that look like a big paste or copied code wait for you to confirm. Any other result you think is gamed, report it and Stake-Sync will look into it.
        </p>
        {checks.length === 0 ? (
          <p className="mt-4 rounded-3xl bg-surface p-6 text-center text-slate ring-1 ring-line/70">
            {proofs.length ? 'This challenge is checked from uploads only.' : 'No days have been checked yet. Results show up here after each day ends.'}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70">
            {checks.map((v) => (
              <li key={v.id} className="flex flex-wrap items-start gap-3 px-4 py-4 sm:px-6">
                <Avatar person={v.user} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{v.mine ? `${v.user.name} (you)` : v.user.name}</span>
                    <span className="text-sm text-slate">Day {v.day}</span>
                    <ProofChip state={v.state} />
                  </div>
                  <p className="mt-1 text-sm text-slate">{v.detail}</p>
                  <Evidence e={v.evidence} />
                  {v.review && !v.mine && <HeldCheck v={v} onDone={src.refresh} />}
                </div>
                {!v.mine && v.state === 'verified' && (
                  <Button size="sm" variant="ghost" onClick={() => setReporting(v)}>
                    <Flag size={14} /> Report
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {reporting && <ReportSheet v={reporting} onClose={() => setReporting(null)} />}
      {rejecting && (
        <RejectSheet
          s={rejecting}
          busy={busy === rejecting.id}
          onClose={() => setRejecting(null)}
          onReject={(reason) => void decide(rejecting, false, reason)}
        />
      )}
    </div>
  )
}

const REASONS = ['The photo doesn’t show today’s progress', 'The photo looks reused or edited', 'The reps don’t look complete']

function RejectSheet({ s, busy, onClose, onReject }: { s: Submission; busy: boolean; onClose: () => void; onReject: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  return (
    <Sheet
      title={`Reject day ${s.day} for ${s.user.name}?`}
      onClose={onClose}
      footer={
        <Button className="w-full" disabled={reason.trim().length < 3} busy={busy} onClick={() => onReject(reason.trim())}>
          Reject submission
        </Button>
      }
    >
      <p className="text-[15px] text-slate">They’ll see your reason, can submit another proof today, and can dispute the day.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={cx('rounded-full px-3 py-1.5 text-sm ring-1 ring-inset', reason === r ? 'bg-cobalt-soft ring-cobalt' : 'ring-line hover:ring-slate/40')}
          >
            {r}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <Field label="Reason">
          <textarea rows={3} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={cx(inputClass, 'resize-y')} />
        </Field>
      </div>
    </Sheet>
  )
}

/** Proof files are private, so they're fetched with your session rather than linked. */
function useProofFile(id: string, part: 'main' | 'clip', load: boolean) {
  const { session } = useAuth()
  const [file, setFile] = useState<{ url: string; video: boolean } | null>(null)
  const [failed, setFailed] = useState(false)
  const token = session?.accessToken
  useEffect(() => {
    if (!load) return
    const ctrl = new AbortController()
    let made: string | null = null
    fetch(`${BASE}/verification/proofs/file/${id}${part === 'clip' ? '?part=clip' : ''}`, {
      signal: ctrl.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        made = URL.createObjectURL(b)
        setFile({ url: made, video: b.type.startsWith('video/') })
      })
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => {
      ctrl.abort()
      if (made) URL.revokeObjectURL(made)
    }
  }, [id, part, load, token])
  return { file, failed }
}

const Unavailable = ({ label }: { label: string }) => (
  <div className="grid aspect-[4/3] place-items-center bg-ground text-slate">
    <ImageOff size={24} aria-label={label} />
  </div>
)

function Photo({ id, has }: { id: string; has: boolean }) {
  const { file, failed } = useProofFile(id, 'main', has)
  if (!has || failed) return <Unavailable label="Photo unavailable" />
  if (!file) return <Bone className="aspect-[4/3] w-full rounded-none" />
  return (
    <a href={file.url} target="_blank" rel="noopener noreferrer" className="block bg-ground">
      <img src={file.url} alt="Submitted proof" className="aspect-[4/3] w-full object-contain" />
    </a>
  )
}

/** Videos are large, so they load when the host presses play. */
function Clip({ id, part, has, cover }: { id: string; part: 'main' | 'clip'; has: boolean; cover?: ReactNode }) {
  const [play, setPlay] = useState(false)
  const { file, failed } = useProofFile(id, part, has && play)
  if (!has) return <Unavailable label="Video deleted after review" />
  if (failed) return <Unavailable label="Video unavailable" />
  if (play && file) return <video src={file.url} controls autoPlay playsInline className="aspect-[4/3] w-full bg-ink object-contain" />
  return (
    <button
      type="button"
      onClick={() => setPlay(true)}
      aria-label="Play the video"
      className="group relative flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-ink text-white"
    >
      {cover}
      <span className={cx('grid size-14 place-items-center rounded-full bg-white/15 transition-colors group-hover:bg-white/25', play && 'is-busy')}>
        <Play size={24} className="translate-x-0.5" fill="currentColor" />
      </span>
      <span className="text-sm text-white/70">{play ? 'Loading the video' : 'Watch the video'}</span>
    </button>
  )
}

function RepsTile({ s }: { s: Submission }) {
  if (s.kind === 'reading') {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-ink text-white">
        <BookOpen size={22} className="text-white/60" />
        <span className="font-display text-4xl font-bold tabular">{s.value ?? 0}%</span>
        <span className="text-sm text-white/60">quiz score</span>
      </div>
    )
  }
  const count = (
    <span className="flex items-center gap-2">
      <Camera size={18} className="text-white/60" />
      <span className="font-display text-3xl font-bold tabular">{s.reps ?? s.value ?? 0}</span>
      <span className="text-sm text-white/60">reps counted</span>
    </span>
  )
  if (s.hasClip) return <Clip id={s.id} part="clip" has cover={count} />
  return (
    <div className="flex aspect-[4/3] flex-col items-center justify-center gap-1 bg-ink text-white">
      <Camera size={22} className="text-white/60" />
      <span className="font-display text-4xl font-bold tabular">{s.reps ?? s.value ?? 0}</span>
      <span className="text-sm text-white/60">{s.kind === 'camera' ? 'reps counted, no video' : 'recorded'}</span>
    </div>
  )
}

/** "in 5h", "in 40m", or "any minute now" */
function until(iso: string) {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'any minute now'
  const h = Math.floor(ms / 3600_000)
  return h >= 1 ? `in ${h}h` : `in ${Math.max(1, Math.round(ms / 60_000))}m`
}

/** Links to the work an automatic check found, so the host can look at it. */
function Evidence({ e }: { e: Check['evidence'] }) {
  const links = [
    ...(e.commits ?? []).slice(0, 3).map((c) => ({ href: `https://github.com/${c.repo}/commit/${c.sha}`, label: `${c.repo}: ${c.message.split('\n')[0]}${c.changed ? ` · ${c.changed} lines counted` : ''}` })),
    ...(e.pullRequests ?? []).slice(0, 3).map((p) => ({ href: p.url, label: p.title ?? p.url.replace('https://github.com/', '') })),
  ]
  if (!links.length) return null
  return (
    <ul className="mt-2 space-y-1">
      {links.map((l) => (
        <li key={l.href} className="min-w-0">
          <a
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 text-sm font-semibold text-cobalt hover:underline"
          >
            <span className="truncate">{l.label}</span> <ExternalLink size={12} className="shrink-0" />
          </a>
        </li>
      ))}
    </ul>
  )
}

function ReportSheet({ v, onClose }: { v: Check; onClose: () => void }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function send() {
    setBusy(true)
    try {
      await api(`/verification/checks/${v.id}/report`, { method: 'POST', body: { reason: reason.trim() } })
      toast({ title: 'Reported to Stake-Sync', body: 'Our risk team will look at it. The result stands unless they change it.', inbox: false })
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Report not sent', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={`Report day ${v.day} for ${v.user.name}`}
      onClose={onClose}
      footer={
        <Button className="w-full" disabled={reason.trim().length < 10} busy={busy} onClick={() => void send()}>
          Send report
        </Button>
      }
    >
      <p className="text-[15px] text-slate">Tell us what looks wrong, for example commits that only change whitespace or work copied from someone else.</p>
      <div className="mt-4">
        <Field label="What looks wrong?">
          <textarea rows={4} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} className={cx(inputClass, 'resize-y')} />
        </Field>
      </div>
    </Sheet>
  )
}

/** What the rule check found, rule by rule, when the host didn't review in time. */
function RuleResults({ r }: { r: NonNullable<Submission['autoReview']> }) {
  return (
    <div className="mt-3 rounded-2xl bg-ground p-3">
      <p className="text-sm font-semibold">{r.passed ? 'Checked against the rules: passed' : 'Checked against the rules: failed'}</p>
      <ul className="mt-2 space-y-1.5">
        {r.checks.map((x) => (
          <li key={x.rule} className="flex gap-2 text-sm">
            {x.ok ? <Check size={15} className="mt-0.5 shrink-0 text-calm" /> : <X size={15} className="mt-0.5 shrink-0 text-miss" />}
            <span>
              <span className="font-semibold">{x.rule}.</span> <span className="text-slate">{x.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A day held for the host: confirm it counts, or reject it (the member can dispute). Opens the diff on GitHub first. */
function HeldCheck({ v, onDone }: { v: Check; onDone: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null)
  const [why, setWhy] = useState('')
  async function decide(approve: boolean) {
    setBusy(approve ? 'yes' : 'no')
    try {
      await api(`/verification/checks/${v.id}/decide`, { method: 'POST', body: { approve, ...(why.trim() ? { reason: why.trim() } : {}) } })
      toast({ title: approve ? 'Day confirmed' : 'Day rejected', body: approve ? 'It counts for them.' : 'It counts as missed. They can dispute it.', inbox: false })
      onDone()
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t save that', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="mt-3 rounded-2xl bg-gold-soft p-3">
      <p className="text-sm font-semibold text-gold-ink">Waiting for you: {v.review!.reason}</p>
      {v.review!.by && <p className="text-sm text-gold-ink/80">Counts automatically after {new Date(v.review!.by).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} if you don’t decide.</p>}
      <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder="Reason, if you reject it (they see this)" className="mt-2 h-10 w-full rounded-xl bg-surface px-3 text-base outline-none ring-1 ring-line focus:ring-cobalt/50 sm:text-sm" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" busy={busy === 'yes'} disabled={Boolean(busy)} onClick={() => void decide(true)}>
          It counts
        </Button>
        <Button size="sm" variant="secondary" busy={busy === 'no'} disabled={Boolean(busy)} onClick={() => void decide(false)}>
          Reject the day
        </Button>
      </div>
    </div>
  )
}
