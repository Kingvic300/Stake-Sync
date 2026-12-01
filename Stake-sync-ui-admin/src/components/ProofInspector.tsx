import { AlertTriangle, Check, Copy, Download, Maximize, Minus, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ProofReview } from '../data/admin'
import { api, apiBlob } from '../lib/api'
import { cx } from '../lib/format'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'
import { Bone } from './Skeleton'
import { Button } from './ui'

interface PhotoMeta {
  hasExif: boolean
  takenAt: string | null
  modifiedAt: string | null
  offset: string | null
  software: string | null
  make: string | null
  model: string | null
  lens: string | null
  exposure: string | null
  aperture: number | null
  iso: number | null
  focalLength: number | null
  flash: string | null
  hadLocation: boolean
  format: string | null
  width: number | null
  height: number | null
  bytes: number
  sha256: string
}

interface ProofDetails {
  id: string
  kind: string
  media: 'photo' | 'video' | null
  day: number
  status: string
  submitted: string
  takenAt: string | null
  note: string | null
  code: string | null
  flags: string[]
  user: { name: string; handle: string } | null
  challenge: { title: string; slug: string } | null
  original: PhotoMeta | null
  stored: { format: string | null; bytes: number | null; width: number | null; height: number | null } | null
  fingerprint: string | null
  autoReview: { passed: boolean; checks: { rule: string; ok: boolean; detail: string }[]; at: string } | null
  match: {
    id: string
    sameUser: boolean
    similarity: number
    submitted: string
    status: string
    day: number
    sameChallenge: boolean
    user: { name: string; handle: string } | null
  } | null
}

/** Object URL for a proof's file, loaded once `enabled` turns true and revoked on unmount. */
export function useProofUrl(id: string, enabled: boolean, part: 'main' | 'clip' = 'main') {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let objectUrl: string | null = null
    const controller = new AbortController()
    void apiBlob(`/admin/reviews/${id}/file${part === 'clip' ? '?part=clip' : ''}`, { signal: controller.signal })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch((e) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) setFailed(true)
      })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, enabled, part])
  return { url, failed }
}

const full = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })

function size(bytes: number | null | undefined) {
  if (!bytes) return null
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const dims = (w: number | null | undefined, h: number | null | undefined) => (w && h ? `${w} × ${h} px` : null)

const MAX_SCALE = 4

/** Zoomable, pannable photo. Wheel or the buttons zoom; drag (mouse) or scroll pans; double-click toggles. */
function PhotoViewer({ url, alt, controls }: { url: string; alt: string; controls: (z: { zoomIn: () => void; zoomOut: () => void; fit: () => void; percent: number | null }) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [area, setArea] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(1)
  const zoomRef = useRef(1)
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setArea({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // A new image starts fitted.
  useEffect(() => {
    zoomRef.current = 1
    setZoom(1)
    setNatural(null)
  }, [url])

  const fitScale = natural && area.w ? Math.min(area.w / natural.w, area.h / natural.h, 1) : 1
  const maxZoom = Math.max(1, MAX_SCALE / fitScale)

  const zoomTo = useCallback(
    (next: number, anchor?: { x: number; y: number }) => {
      const el = box.current
      if (!el) return
      const prev = zoomRef.current
      const z = Math.min(maxZoom, Math.max(1, next))
      if (z === prev) return
      const ax = anchor?.x ?? el.clientWidth / 2
      const ay = anchor?.y ?? el.clientHeight / 2
      const px = (el.scrollLeft + ax) / prev
      const py = (el.scrollTop + ay) / prev
      zoomRef.current = z
      setZoom(z)
      requestAnimationFrame(() => {
        el.scrollLeft = px * z - ax
        el.scrollTop = py * z - ay
      })
    },
    [maxZoom],
  )

  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomTo(zoomRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15), { x: e.clientX - r.left, y: e.clientY - r.top })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomTo])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === '+' || e.key === '=') zoomTo(zoomRef.current * 1.5)
      else if (e.key === '-') zoomTo(zoomRef.current / 1.5)
      else if (e.key === '0') zoomTo(1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [zoomTo])

  const w = natural ? natural.w * fitScale * zoom : undefined
  const h = natural ? natural.h * fitScale * zoom : undefined

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={box}
        className={cx('min-h-0 flex-1 overflow-auto overscroll-contain', zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in')}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          zoomTo(zoomRef.current > 1 ? 1 : 2.5, { x: e.clientX - r.left, y: e.clientY - r.top })
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || zoomRef.current <= 1) return
          drag.current = { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x)
          e.currentTarget.scrollTop = drag.current.top - (e.clientY - drag.current.y)
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <div className="grid min-h-full min-w-full place-items-center" style={{ width: w && w > area.w ? w : undefined, height: h && h > area.h ? h : undefined }}>
          <img
            src={url}
            alt={alt}
            draggable={false}
            onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className={cx('max-w-none select-none', !natural && 'invisible')}
            style={{ width: w, height: h }}
          />
        </div>
      </div>
      {controls({
        zoomIn: () => zoomTo(zoomRef.current * 1.5),
        zoomOut: () => zoomTo(zoomRef.current / 1.5),
        fit: () => zoomTo(1),
        percent: natural ? Math.round(fitScale * zoom * 100) : null,
      })}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  if (children === null || children === undefined || children === '') return null
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-3 py-2 text-sm">
      <dt className="text-slate">{label}</dt>
      <dd className="min-w-0 break-words font-medium">{children}</dd>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4 first:border-t-0">
      <h3 className="text-xs font-bold tracking-wide text-slate uppercase">{title}</h3>
      <div className="mt-1">{children}</div>
    </section>
  )
}

function DetailsSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-6 px-5 py-4">
      <span className="sr-only">Loading details</span>
      {Array.from({ length: 4 }, (_, s) => (
        <div key={s}>
          <Bone className="h-3 w-24" />
          <div className="mt-3 space-y-3">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="grid grid-cols-[8.5rem_1fr] gap-3">
                <Bone className="h-3.5 w-20" />
                <Bone className={cx('h-3.5', i % 2 ? 'w-2/3' : 'w-full')} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function Copyable({ value, label }: { value: string; label: string }) {
  const toast = useToast()
  return (
    <button
      type="button"
      title={value}
      onClick={() => void navigator.clipboard.writeText(value).then(() => toast({ title: `${label} copied` }))}
      className="inline-flex max-w-full items-center gap-1.5 rounded-md font-mono text-[13px] hover:text-cobalt"
    >
      <span className="truncate">{value.length > 20 ? `${value.slice(0, 10)}…${value.slice(-8)}` : value}</span>
      <Copy size={13} className="shrink-0" />
    </button>
  )
}

function camera(m: PhotoMeta) {
  const device = [m.make, m.model && m.make && m.model.startsWith(m.make) ? m.model.slice(m.make.length).trim() : m.model].filter(Boolean).join(' ')
  const exposure = [m.exposure, m.aperture && `f/${m.aperture}`, m.iso && `ISO ${m.iso}`, m.focalLength && `${m.focalLength} mm`].filter(Boolean).join(' · ')
  return { device: device || null, exposure: exposure || null }
}

/**
 * Full-screen proof inspector: zoomable photo (or video), every fact we kept about the file,
 * the automatic checks, and a side-by-side switch to the closest matching photo.
 */
export function ProofInspector({
  review,
  photoUrl,
  blocked,
  onApprove,
  onReject,
  onClose,
  decision,
}: {
  review: ProofReview
  /** Already-loaded photo from the card, so it isn't downloaded twice */
  photoUrl: string | null
  /** Another dialog is on top: ignore Escape */
  blocked: boolean
  onApprove?: () => void
  onReject?: () => void
  onClose: () => void
  /** Already decided (history): shows the decision instead of Approve / Reject */
  decision?: { status: string; reason: string | null; by: string | null; at: string }
}) {
  const [details, setDetails] = useState<ProofDetails | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [viewing, setViewing] = useState<'this' | 'match'>('this')
  const panel = useRef<HTMLDivElement>(null)

  const isVideo = review.kind === 'camera' ? Boolean(review.hasClip) : review.media === 'video'
  const own = useProofUrl(review.id, !photoUrl && review.hasFile && !isVideo)
  const video = useProofUrl(review.id, isVideo && (review.kind === 'camera' || review.hasFile), review.kind === 'camera' ? 'clip' : 'main')
  const match = useProofUrl(details?.match?.id ?? '', Boolean(details?.match))
  const mainUrl = photoUrl ?? own.url

  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    api<ProofDetails>(`/admin/reviews/${review.id}/details`, { signal: controller.signal })
      .then(setDetails)
      .catch((e) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) setError(true)
      })
    return () => controller.abort()
  }, [review.id, attempt])

  const blockedRef = useRef(blocked)
  useEffect(() => {
    blockedRef.current = blocked
  })
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    panel.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !blockedRef.current && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      prev?.focus()
    }
  }, [onClose])

  const shown = viewing === 'match' && details?.match ? match.url : mainUrl
  const m = details?.original
  const cam = m ? camera(m) : null

  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect proof from ${review.user.name}`}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex flex-col bg-ink outline-none lg:flex-row"
    >
      {/* Media */}
      <div className="flex h-[55dvh] min-w-0 flex-col lg:h-auto lg:flex-1">
        <header className="flex items-center gap-3 px-4 py-3 text-white">
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{review.user.name}</div>
            <div className="truncate text-sm text-white/60">
              {review.challenge}
              {details && ` · Day ${details.day}`}
            </div>
          </div>
          {details?.match && !isVideo && (
            <div className="flex gap-1 rounded-xl bg-white/10 p-1" role="group" aria-label="Photo shown">
              {(
                [
                  ['this', 'This proof'],
                  ['match', `Match ${details.match.similarity}%`],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={viewing === k}
                  onClick={() => setViewing(k)}
                  className={cx('h-8 rounded-lg px-3 text-sm font-semibold', viewing === k ? 'bg-white text-ink' : 'text-white/70 hover:text-white')}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/10 hover:text-white">
            <X size={20} />
          </button>
        </header>

        {isVideo ? (
          video.url ? (
            <video src={video.url} controls autoPlay playsInline className="min-h-0 w-full flex-1 bg-black object-contain" />
          ) : (
            <div className="grid flex-1 place-items-center p-6">
              {video.failed || (!review.hasFile && review.kind !== 'camera') ? (
                <p className="text-sm text-white/70">The video isn’t available any more.</p>
              ) : (
                <Bone dark className="aspect-video w-full max-w-3xl rounded-xl" />
              )}
            </div>
          )
        ) : shown ? (
          <PhotoViewer
            url={shown}
            alt={viewing === 'match' ? 'Matching earlier photo' : 'Submitted proof'}
            controls={({ zoomIn, zoomOut, fit, percent }) => (
              <div className="flex items-center justify-center gap-1 px-4 py-3 text-white">
                <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
                  <button type="button" onClick={zoomOut} aria-label="Zoom out" className="grid size-9 place-items-center rounded-lg hover:bg-white/10">
                    <Minus size={17} />
                  </button>
                  <span className="w-14 text-center text-sm tabular-nums">{percent === null ? '' : `${percent}%`}</span>
                  <button type="button" onClick={zoomIn} aria-label="Zoom in" className="grid size-9 place-items-center rounded-lg hover:bg-white/10">
                    <Plus size={17} />
                  </button>
                  <button type="button" onClick={fit} aria-label="Fit to screen" className="grid size-9 place-items-center rounded-lg hover:bg-white/10">
                    <Maximize size={16} />
                  </button>
                </div>
                <a href={shown} download={`proof-${viewing === 'match' && details?.match ? details.match.id : review.id}.jpg`} aria-label="Download photo" className="ml-1 grid size-11 place-items-center rounded-xl bg-white/10 hover:bg-white/15">
                  <Download size={17} />
                </a>
              </div>
            )}
          />
        ) : (
          <div className="grid flex-1 place-items-center p-6">
            {!review.hasFile || own.failed || (viewing === 'match' && match.failed) ? (
              <p className="text-sm text-white/70">{review.hasFile ? 'The photo couldn’t be loaded.' : 'No image attached.'}</p>
            ) : (
              <Bone dark className="aspect-[4/3] w-full max-w-3xl rounded-xl" />
            )}
          </div>
        )}
      </div>

      {/* Details */}
      <aside className="flex min-h-0 flex-1 flex-col bg-surface lg:w-[26rem] lg:flex-none">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error ? (
            <div className="px-5 py-8 text-center">
              <p className="font-semibold">Couldn’t load the details</p>
              <p className="mt-1 text-sm text-slate">Check your connection, then try again.</p>
              <Button variant="secondary" className="mt-4" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            </div>
          ) : !details ? (
            <DetailsSkeleton />
          ) : (
            <>
              {details.flags.length > 0 && (
                <Section title="Flags">
                  <ul className="mt-2 space-y-1.5">
                    {details.flags.map((f) => (
                      <li key={f} className="flex items-start gap-2 rounded-xl bg-miss-soft px-3 py-2 text-sm text-[oklch(45%_0.17_23)]">
                        <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                        {f}
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              <Section title="Proof">
                <dl>
                  <Row label="Member">{details.user && `${details.user.name} (@${details.user.handle})`}</Row>
                  <Row label="Challenge">{details.challenge?.title}</Row>
                  <Row label="Day">{details.day}</Row>
                  <Row label="Submitted">{`${full(details.submitted)} (${timeAgo(details.submitted)})`}</Row>
                  <Row label="Code to show">{details.code && <span className="font-mono">{details.code}</span>}</Row>
                  <Row label="Note">{details.note && `“${details.note}”`}</Row>
                </dl>
              </Section>

              {details.kind === 'photo' && (
                <Section title={details.media === 'video' ? 'Recording' : 'Camera data'}>
                  {details.media === 'video' ? (
                    <dl>
                      <Row label="Recorded">{details.takenAt ? full(details.takenAt) : 'No recording time in the file'}</Row>
                    </dl>
                  ) : !m ? (
                    <>
                      <dl>
                        <Row label="Taken">{details.takenAt ? full(details.takenAt) : 'No capture time in the file'}</Row>
                      </dl>
                      <p className="mt-1 text-sm text-slate">Other camera details weren’t kept when this photo was sent. Photos sent from now on include them.</p>
                    </>
                  ) : (
                    <>
                      {!m.hasExif && <p className="mt-2 rounded-xl bg-gold-soft px-3 py-2 text-sm text-gold-ink">The file has no camera data. Screenshots, downloaded images and some edited exports have none.</p>}
                      <dl>
                        <Row label="Taken">{m.takenAt ? `${full(m.takenAt)}${m.offset ? ` (UTC${m.offset})` : ''}` : m.hasExif ? 'No capture time' : null}</Row>
                        <Row label="Last modified">{m.modifiedAt && full(m.modifiedAt)}</Row>
                        <Row label="Device">{cam?.device}</Row>
                        <Row label="Lens">{m.lens}</Row>
                        <Row label="Exposure">{cam?.exposure}</Row>
                        <Row label="Flash">{m.flash}</Row>
                        <Row label="Software">{m.software}</Row>
                        <Row label="Location">{m.hadLocation ? 'Had GPS location (removed, not stored)' : 'None in the file'}</Row>
                        <Row label="Original size">{dims(m.width, m.height)}</Row>
                        <Row label="Original file">{[m.format?.toUpperCase(), size(m.bytes)].filter(Boolean).join(' · ')}</Row>
                        <Row label="SHA-256">
                          <Copyable value={m.sha256} label="SHA-256" />
                        </Row>
                      </dl>
                    </>
                  )}
                </Section>
              )}

              {details.stored && (
                <Section title="Stored copy">
                  <dl>
                    <Row label="Size">{dims(details.stored.width, details.stored.height)}</Row>
                    <Row label="File">{[details.stored.format?.toUpperCase(), size(details.stored.bytes)].filter(Boolean).join(' · ')}</Row>
                    <Row label="Fingerprint">{details.fingerprint && <Copyable value={details.fingerprint} label="Fingerprint" />}</Row>
                  </dl>
                  {details.media === 'photo' && <p className="mt-1 text-sm text-slate">Photos are resized and re-saved without metadata, so this differs from the original.</p>}
                </Section>
              )}

              {details.match && (
                <Section title="Closest earlier photo">
                  <button
                    type="button"
                    onClick={() => setViewing(viewing === 'match' ? 'this' : 'match')}
                    className="mt-2 flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1 ring-line hover:ring-slate"
                  >
                    {match.url ? <img src={match.url} alt="" className="size-16 shrink-0 rounded-xl object-cover" /> : <Bone className="size-16 shrink-0 rounded-xl" />}
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-semibold">
                        {details.match.similarity}% similar · {details.match.sameUser ? 'same member' : `@${details.match.user?.handle ?? 'another member'}`}
                      </span>
                      <span className="block text-slate">
                        {details.match.sameChallenge ? `Day ${details.match.day}` : 'Another challenge'} · {timeAgo(details.match.submitted)} · {details.match.status.replace(/_/g, ' ')}
                      </span>
                      <span className="mt-0.5 block font-semibold text-cobalt">{viewing === 'match' ? 'Back to this proof' : 'View side by side'}</span>
                    </span>
                  </button>
                </Section>
              )}

              {details.autoReview && (
                <Section title={`Automatic checks · ${details.autoReview.passed ? 'passed' : 'failed'}`}>
                  <ul className="mt-2 space-y-2">
                    {details.autoReview.checks.map((c) => (
                      <li key={c.rule} className="flex items-start gap-2 text-sm">
                        {c.ok ? <Check size={16} className="mt-0.5 shrink-0 text-calm" /> : <X size={16} className="mt-0.5 shrink-0 text-miss" />}
                        <span>
                          <span className="font-medium">{c.rule}</span>
                          <span className="block text-slate">{c.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>
        {decision ? (
          <footer className="border-t border-line px-5 py-4 text-sm">
            <p className={cx('font-semibold', decision.status === 'rejected' ? 'text-miss' : 'text-calm')}>
              {decision.status === 'rejected' ? 'Rejected' : decision.status === 'auto_approved' ? 'Approved automatically' : 'Approved'}
              <span className="font-normal text-slate"> · {full(decision.at)}{decision.by && ` · by ${decision.by}`}</span>
            </p>
            {decision.reason && <p className="mt-1 text-slate">“{decision.reason}”</p>}
          </footer>
        ) : (
        <footer className="flex gap-2 border-t border-line px-5 py-4">
          <Button className="flex-1" variant={review.flags.length ? 'secondary' : 'primary'} onClick={onApprove}>
            <Check size={16} strokeWidth={3} /> Approve
          </Button>
          <Button className="flex-1" variant={review.flags.length ? 'primary' : 'secondary'} onClick={onReject}>
            <X size={16} strokeWidth={3} /> Reject
          </Button>
        </footer>
        )}
      </aside>
    </div>,
    document.body,
  )
}
