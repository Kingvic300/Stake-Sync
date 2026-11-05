import { Check, Crosshair, Image as ImageIcon, MapPin, Smartphone, Video, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Challenge } from '../data/types'
import { useApiData } from '../lib/useApiData'
import { api, ApiError } from '../lib/api'
import { useFieldError, useToast } from '../toast/context'
import { postPlatformLabels } from '../lib/connections'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { clipSeconds, VIDEO_KEEP_DAYS } from '../lib/video'
import { ImageDrop, type EvidenceImage } from './ImageDrop'
import { Sheet } from './Sheet'
import { Tabs } from './Tabs'
import { Bone } from './Skeleton'
import { Button, ProviderMark } from './ui'

/** Daily photo or video proof for challenges without an integration. The host reviews it before it counts. */
export function PhotoProofSheet({ c, onClose, onSubmitted }: { c: Challenge; onClose: () => void; onSubmitted: () => void }) {
  const [media, setMedia] = useState<'photo' | 'video'>('photo')
  const [images, setImages] = useState<EvidenceImage[]>([])
  const [clip, setClip] = useState<Clip | null>(null)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  // Fair-play challenges: today's code has to be visible in the photo.
  const code = useApiData<{ day: number; code: string | null }>(c.verification?.strict ? `/verification/proofs/${encodeURIComponent(c.id)}/code` : null).data?.code ?? null
  const ready = media === 'photo' ? images.length > 0 : Boolean(clip)

  async function submit() {
    setBusy(true)
    const form = new FormData()
    form.append('challengeId', c.id)
    if (media === 'photo') form.append('file', images[0].file)
    else {
      form.append('file', clip!.file)
      form.append('durationSec', String(Math.max(1, Math.round(clip!.seconds))))
    }
    if (note.trim()) form.append('note', note.trim())
    try {
      await api(media === 'photo' ? '/verification/proofs/photo' : '/verification/proofs/video', { method: 'POST', body: form })
      setSent(true)
      onSubmitted()
    } catch (err) {
      toast({ tone: 'error', title: 'Proof not sent', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={sent ? 'Sent for review' : 'Submit today’s proof'}
      onClose={() => {
        if (!sent) {
          images.forEach((i) => URL.revokeObjectURL(i.url))
          if (clip) URL.revokeObjectURL(clip.url)
        }
        onClose()
      }}
      footer={
        sent ? (
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        ) : (
          <Button className="w-full" disabled={!ready} busy={busy} onClick={() => void submit()}>
            Submit for review
          </Button>
        )
      }
    >
      {sent ? (
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-calm text-white">
            <Check size={20} strokeWidth={3} />
          </span>
          <p className="text-[15px] text-slate">
            Today is marked <span className="font-semibold text-ink">checking</span>. The host reviews it, and a pending review never counts as a miss.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-[15px] text-slate">
            {c.requirement}. Take it today; older or edited {media === 'photo' ? 'photos' : 'videos'} are rejected.
          </p>
          {code && (
            <div className="flex items-center gap-4 rounded-2xl bg-cobalt-soft p-4">
              <span className="font-display text-3xl font-bold tracking-[0.2em] text-cobalt-deep tabular">{code}</span>
              <span className="text-sm text-cobalt-deep">
                Today’s code. Write it on paper, or show it on another screen, so it’s in the {media === 'photo' ? 'photo' : 'video'}. Without it the day isn’t approved.
              </span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-ground p-1" role="group" aria-label="Proof type">
            {(['photo', 'video'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={media === m}
                onClick={() => setMedia(m)}
                className={cx('inline-flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold', media === m ? 'bg-surface text-ink shadow-sm' : 'text-slate hover:text-ink')}
              >
                {m === 'photo' ? <ImageIcon size={16} /> : <Video size={16} />} {m === 'photo' ? 'Photo' : 'Video'}
              </button>
            ))}
          </div>
          {media === 'photo' ? (
            <ImageDrop value={images} onChange={setImages} max={1} label="Photo" hint="PNG, JPG or WebP. Taken today." />
          ) : (
            <VideoPick value={clip} onChange={setClip} />
          )}
          <label className="block">
            <span className="text-sm font-semibold">Note for the host</span>
            <span className="mt-0.5 block text-sm text-slate">Optional</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Finished chapter 6, page 142" className={cx(inputClass, 'mt-2 resize-none')} />
          </label>
          {media === 'video' && <p className="text-sm text-slate">Only the host and Stake-Sync reviewers can watch it. It’s deleted {VIDEO_KEEP_DAYS} days after it’s reviewed.</p>}
        </div>
      )}
    </Sheet>
  )
}

const MAX_SECONDS = 60
const MAX_BYTES = 30 * 1024 * 1024

interface Clip {
  file: File
  url: string
  seconds: number
}

/** Record a clip on the phone, or pick one. Checked for length and size before upload. */
function VideoPick({ value, onChange }: { value: Clip | null; onChange: (c: Clip | null) => void }) {
  const toast = useToast()
  async function pick(file: File | undefined) {
    if (!file) return
    if (!/^video\/(mp4|webm|quicktime)$/.test(file.type)) {
      toast({ tone: 'error', title: 'Use an MP4, MOV or WebM video', inbox: false })
      return
    }
    if (file.size > MAX_BYTES) {
      toast({ tone: 'error', title: 'That video is too large', body: 'Keep it under 30 MB, about a minute from a phone.', inbox: false })
      return
    }
    const url = URL.createObjectURL(file)
    const seconds = await clipSeconds(url).catch(() => NaN)
    // Browser recordings sometimes report Infinity until played; the server re-checks the length rule.
    if (Number.isFinite(seconds) && seconds > MAX_SECONDS + 1) {
      URL.revokeObjectURL(url)
      toast({ tone: 'error', title: 'That video is too long', body: `Keep it to ${MAX_SECONDS} seconds.`, inbox: false })
      return
    }
    if (value) URL.revokeObjectURL(value.url)
    onChange({ file, url, seconds: Number.isFinite(seconds) ? seconds : MAX_SECONDS })
  }
  if (value) {
    return (
      <div>
        <video src={value.url} controls playsInline className="aspect-video w-full rounded-2xl bg-ink object-contain" />
        <div className="mt-2 flex items-center justify-between text-sm text-slate">
          <span>{Math.round(value.seconds)} seconds</span>
          <button
            type="button"
            className="font-semibold text-cobalt hover:underline"
            onClick={() => {
              URL.revokeObjectURL(value.url)
              onChange(null)
            }}
          >
            Choose another
          </button>
        </div>
      </div>
    )
  }
  return (
    <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line px-4 py-8 text-center hover:border-slate/50">
      <Video size={26} className="text-slate" />
      <span className="font-semibold">Record or choose a video</span>
      <span className="text-sm text-slate">Up to {MAX_SECONDS} seconds and 30 MB. Recorded today.</span>
      <input type="file" accept="video/mp4,video/webm,video/quicktime" capture="environment" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
    </label>
  )
}

/** Phone health data needs the native app: HealthKit and Health Connect have no web API. */
export function HealthAppSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Sync steps from your phone" onClose={onClose} width={480}>
      <div className="flex items-start gap-3 rounded-2xl bg-ground p-4">
        <ProviderMark provider="Health" size={22} />
        <p className="text-[15px]">
          Steps and distance come from <span className="font-semibold">Apple Health</span> on iPhone or{' '}
          <span className="font-semibold">Health Connect</span> on Android. Phones only share this data with installed apps, so it
          syncs through the Stake-Sync mobile app.
        </p>
      </div>
      <ol className="mt-5 space-y-3 text-[15px]">
        {['Install the Stake-Sync app and log in with this account', 'Allow it to read steps and walking distance', 'Your daily total syncs automatically every evening'].map(
          (t, i) => (
            <li key={t} className="flex gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-cobalt-soft text-xs font-bold text-cobalt-deep tabular">{i + 1}</span>
              {t}
            </li>
          ),
        )}
      </ol>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="secondary" disabled>
          <Smartphone size={16} /> App Store
        </Button>
        <Button variant="secondary" disabled>
          <Smartphone size={16} /> Google Play
        </Button>
      </div>
      <p className="mt-3 text-center text-sm text-slate">The mobile app is coming soon. We’ll email you when it’s ready.</p>
    </Sheet>
  )
}

/** Today's public post, checked from its link straight away: no waiting for a reviewer. */
export function PostProofSheet({ c, onClose, onSubmitted }: { c: Challenge; onClose: () => void; onSubmitted: () => void }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useFieldError()
  const toast = useToast()
  const cfg = c.verification?.post
  const where = postPlatformLabels(c.verification).join(', ').replace(/, ([^,]*)$/, ' or $1')

  async function submit() {
    if (!/^https?:\/\//.test(url.trim())) return setError('Paste the link to your post, starting with https://')
    setError('')
    setBusy(true)
    try {
      await api('/verification/proofs/post', { method: 'POST', body: { challengeId: c.id, url: url.trim() } })
      setSent(true)
      onSubmitted()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'We couldn’t check that post. Please try again.')
      toast({ tone: 'error', title: 'Post not counted', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={sent ? 'Today counts' : 'Share today’s post'}
      onClose={onClose}
      footer={
        sent ? (
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        ) : (
          <Button className="w-full" busy={busy} disabled={!url.trim()} onClick={() => void submit()}>
            {busy ? 'Checking your post' : 'Check my post'}
          </Button>
        )
      }
    >
      {sent ? (
        <p className="flex items-start gap-2 text-[15px]">
          <Check size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-calm" /> Your post checks out. See you tomorrow.
        </p>
      ) : (
        <>
          <p className="text-[15px] text-slate">Post on {where}, then paste the link here. We check it right away.</p>
          <ul className="mt-4 space-y-1.5 text-[15px]">
            <li className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-calm" /> Public, from your connected account</li>
            <li className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-calm" /> Posted today</li>
            {cfg?.tag && <li className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-calm" /> Includes {cfg.tag}</li>}
            {cfg?.dayNumber && <li className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-calm" /> Says which day it is, like “Day 12”</li>}
          </ul>
          <label className="mt-5 block">
            <span className="text-sm font-semibold">Link to your post</span>
            <input
              type="url"
              inputMode="url"
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://x.com/you/status/…"
              aria-invalid={error}
              className={cx(inputClass, 'mt-1.5', error && 'ring-miss')}
            />
          </label>
          <p className="mt-2 text-sm text-slate">On the post, tap Share, then Copy link.</p>
        </>
      )}
    </Sheet>
  )
}

interface ClaimRow {
  id: string
  day: number
  note: string
  status: 'pending_review' | 'approved' | 'rejected' | 'auto_approved'
  person: { name: string; handle: string }
  mine: boolean
  confirms: number
  denies: number
  needed: number
  myVote: 'confirm' | 'deny' | null
}

/** Friend check: post what you did today, and confirm (or question) other members' days. */
export function FriendsSheet({ c, onClose }: { c: Challenge; onClose: () => void }) {
  const toast = useToast()
  const [tab, setTab] = useState<'mine' | 'others'>('mine')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<ClaimRow[] | null>(null)
  const [denying, setDenying] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useFieldError()

  useEffect(() => {
    api<ClaimRow[]>(`/verification/challenges/${encodeURIComponent(c.id)}/claims`)
      .then(setRows)
      .catch(() => setRows([]))
  }, [c.id])

  const others = (rows ?? []).filter((r) => !r.mine)
  const toVote = others.filter((r) => r.status === 'pending_review' && !r.myVote).length

  async function post() {
    if (note.trim().length < 10) return setError('Say what you did in a sentence or two (10 characters or more).')
    setError('')
    setBusy(true)
    try {
      await api('/verification/proofs/claim', { method: 'POST', body: { challengeId: c.id, note: note.trim() } })
      toast({ title: 'Posted', body: 'Other members can confirm it now.', inbox: false })
      setNote('')
      setRows((r) => [{ id: `new-${Date.now()}`, day: 0, note: note.trim(), status: 'pending_review', person: { name: 'You', handle: '' }, mine: true, confirms: 0, denies: 0, needed: 1, myVote: null }, ...(r ?? [])])
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That didn’t send. Please try again.')
      toast({ tone: 'error', title: 'Not posted', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  async function vote(row: ClaimRow, confirm: boolean) {
    if (!confirm && reason.trim().length < 3) return toast({ tone: 'error', title: 'Say briefly why. They’ll see it.', inbox: false })
    const before = rows
    // Show the vote straight away; put it back if the server says no.
    setRows((rs) => (rs ?? []).map((r) => (r.id === row.id ? { ...r, myVote: confirm ? 'confirm' : 'deny', confirms: r.confirms + Number(confirm), denies: r.denies + Number(!confirm) } : r)))
    setDenying(null)
    try {
      const res = await api<{ status: ClaimRow['status'] }>(`/verification/claims/${row.id}/vote`, { method: 'POST', body: { confirm, ...(confirm ? {} : { reason: reason.trim() }) } })
      setRows((rs) => (rs ?? []).map((r) => (r.id === row.id ? { ...r, status: res.status } : r)))
      setReason('')
    } catch (err) {
      setRows(before)
      toast({ tone: 'error', title: 'Vote not saved', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    }
  }

  return (
    <Sheet title="Friend check" onClose={onClose}>
      <Tabs
        label="Friend check"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'mine', label: 'My day' },
          { id: 'others', label: 'Confirm others', count: toVote || undefined },
        ]}
      />
      {tab === 'mine' ? (
        <div className="mt-5">
          <label className="block">
            <span className="text-sm font-semibold">What did you do today?</span>
            <textarea
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Went to the gym at 7, did legs. Ask Tobi, he was there."
              aria-invalid={error}
              className={cx(inputClass, 'mt-1.5 resize-none', error && 'ring-miss')}
            />
          </label>
          <p className="mt-2 text-sm text-slate">Other members confirm it. Be specific so they can.</p>
          <Button className="mt-4 w-full" busy={busy} onClick={() => void post()}>
            {busy ? 'Posting' : 'Post my day'}
          </Button>
          {(rows ?? []).filter((r) => r.mine).slice(0, 2).map((r) => (
            <div key={r.id} className="mt-4 rounded-2xl bg-ground p-3 text-sm">
              <p className="line-clamp-2">{r.note}</p>
              <p className="mt-1 font-semibold text-slate">
                {r.status === 'pending_review' ? `${r.confirms} of ${r.needed} confirmed so far` : r.status === 'rejected' ? 'Not confirmed' : 'Confirmed'}
              </p>
            </div>
          ))}
        </div>
      ) : rows === null ? (
        <ul className="mt-5 space-y-2">
          {[0, 1, 2].map((i) => (
            <li key={i} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
              <Bone className="h-4 w-1/3" />
              <Bone className="mt-2 h-4 w-full" />
            </li>
          ))}
        </ul>
      ) : others.length === 0 ? (
        <p className="mt-5 text-[15px] text-slate">Nobody else has posted yet today. Check back later.</p>
      ) : (
        <ul className="mt-5 space-y-2">
          {others.map((r) => (
            <li key={r.id} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
              <p className="text-sm font-semibold">
                {r.person.name} <span className="font-normal text-slate">· day {r.day}</span>
              </p>
              <p className="mt-1 text-[15px]">{r.note}</p>
              {r.status !== 'pending_review' ? (
                <p className={cx('mt-2 text-sm font-semibold', r.status === 'rejected' ? 'text-miss' : 'text-calm')}>{r.status === 'rejected' ? 'Not confirmed' : 'Confirmed'}</p>
              ) : r.myVote ? (
                <p className="mt-2 text-sm text-slate">You {r.myVote === 'confirm' ? 'confirmed' : 'questioned'} this · {r.confirms} of {r.needed} confirmed</p>
              ) : denying === r.id ? (
                <div className="mt-3">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Why don’t you think it happened?" className={inputClass} autoFocus />
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void vote(r, false)}>
                      Send
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDenying(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex gap-2">
                  <Button size="sm" onClick={() => void vote(r, true)}>
                    <Check size={15} strokeWidth={3} /> Confirm
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setDenying(r.id)}>
                    <X size={15} strokeWidth={3} /> Didn’t happen
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

/** Where the phone is right now, as the browser reports it. */
function locate(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This browser can’t share your location.'))
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('Allow location for this site in your browser settings, then try again.')), { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 })
  })
}

/** Location check-in. For "own place" challenges the first visit saves the place, which then locks. */
export function CheckinSheet({ c, onClose }: { c: Challenge; onClose: () => void }) {
  const toast = useToast()
  const [step, setStep] = useState<'checkin' | 'place' | 'done'>('checkin')
  const [busy, setBusy] = useState(false)
  const [placeName, setPlaceName] = useState('')
  const [result, setResult] = useState<{ place: string; distanceM: number; checkOutAfter: string | null; status: string } | null>(null)
  const [error, setError] = useFieldError()
  const host = c.verification?.checkin?.place

  async function checkIn() {
    setBusy(true)
    setError('')
    try {
      const pos = await locate()
      const r = await api<{ place: string; distanceM: number; checkOutAfter: string | null; status: string }>('/verification/proofs/checkin', {
        method: 'POST',
        body: { challengeId: c.id, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy },
      })
      setResult(r)
      setStep('done')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'no_place') {
        setStep('place')
      } else {
        const msg = err instanceof Error ? err.message : 'Please try again.'
        setError(msg)
        toast({ tone: 'error', title: 'Not checked in', body: msg, inbox: false })
      }
    } finally {
      setBusy(false)
    }
  }

  async function savePlace() {
    if (placeName.trim().length < 2) return setError('Give the place a name, like “Fitness Hub Yaba”.')
    setBusy(true)
    setError('')
    try {
      const pos = await locate()
      await api('/verification/checkin/place', { method: 'POST', body: { challengeId: c.id, name: placeName.trim(), lat: pos.coords.latitude, lng: pos.coords.longitude } })
      toast({ title: 'Place saved', body: 'Now check in.', inbox: false })
      setStep('checkin')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Please try again.'
      setError(msg)
      toast({ tone: 'error', title: 'Place not saved', body: msg, inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title={step === 'place' ? 'Save your place' : step === 'done' ? 'Checked in' : 'Check in'}
      onClose={onClose}
      footer={
        step === 'done' ? (
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        ) : step === 'place' ? (
          <Button className="w-full" busy={busy} onClick={() => void savePlace()}>
            <MapPin size={16} /> {busy ? 'Saving' : 'I’m here: save this place'}
          </Button>
        ) : (
          <Button className="w-full" busy={busy} onClick={() => void checkIn()}>
            <Crosshair size={16} /> {busy ? 'Finding you' : 'Check in now'}
          </Button>
        )
      }
    >
      {step === 'place' ? (
        <>
          <p className="text-[15px] text-slate">
            Go to the place you’ll check in at, like your gym, and save it. It locks after your first check-in, so pick the real one.
          </p>
          <label className="mt-5 block">
            <span className="text-sm font-semibold">Place name</span>
            <input value={placeName} onChange={(e) => setPlaceName(e.target.value)} maxLength={80} placeholder="e.g. Fitness Hub Yaba" aria-invalid={error} className={cx(inputClass, 'mt-1.5', error && 'ring-miss')} />
          </label>
        </>
      ) : step === 'done' && result ? (
        <div>
          <p className="flex items-start gap-2 text-[15px]">
            <Check size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-calm" />
            {result.status === 'pending_review' ? `Checked in at ${result.place}. Our checks want a second look, so it’s being reviewed.` : `You’re ${result.distanceM} m from ${result.place}. That counts.`}
          </p>
          {result.checkOutAfter && (
            <p className="mt-3 rounded-2xl bg-gold-soft p-3 text-sm text-gold-ink">
              Check in again after {new Date(result.checkOutAfter).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} to finish today.
            </p>
          )}
        </div>
      ) : (
        <>
          <p className="text-[15px] text-slate">
            {host ? `Be within ${c.verification?.checkin?.radiusM ?? 150} m of ${host.name}.` : `Be at your saved place (within ${c.verification?.checkin?.radiusM ?? 150} m).`} We use your phone’s location once, only when you tap the button.
          </p>
          {c.verification?.checkin?.minMinutes ? (
            <p className="mt-3 text-sm text-slate">Check in when you arrive and again when you leave, at least {c.verification.checkin.minMinutes} minutes later.</p>
          ) : null}
          {error && <p className="sr-only">{error}</p>}
        </>
      )}
    </Sheet>
  )
}
