import { Check, Image as ImageIcon, Smartphone, Video } from 'lucide-react'
import { useState } from 'react'
import type { Challenge } from '../data/types'
import { api, ApiError } from '../lib/api'
import { useFieldError, useToast } from '../toast/context'
import { postPlatformLabels } from '../lib/connections'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { clipSeconds, VIDEO_KEEP_DAYS } from '../lib/video'
import { ImageDrop, type EvidenceImage } from './ImageDrop'
import { Sheet } from './Sheet'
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
