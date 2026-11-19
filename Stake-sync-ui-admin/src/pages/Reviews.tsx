import { AlertTriangle, Camera, Check, Image as ImageIcon, ScanSearch, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { ProofInspector, useProofUrl } from '../components/ProofInspector'
import { ReasonSheet } from '../components/ReasonSheet'
import { Bone } from '../components/Skeleton'
import { Avatar, Button, PageHeader } from '../components/ui'
import type { ProofReview } from '../data/admin'
import { cx, plural } from '../lib/format'
import { timeAgo } from '../lib/time'
import { useAdmin } from '../state/context'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

/** A proof's photo, or a video that loads when the reviewer presses play (they can be large). */
function ProofFile({ id, hasFile, part = 'main', video = false, empty = 'No image attached', onInspect }: { id: string; hasFile: boolean; part?: 'main' | 'clip'; video?: boolean; empty?: string; onInspect?: (url: string | null) => void }) {
  const [play, setPlay] = useState(!video)
  const { url, failed } = useProofUrl(id, hasFile && play, part)
  if (url && video) return <video src={url} controls autoPlay playsInline className="aspect-[4/3] w-full rounded-xl bg-ink object-contain" />
  if (url) {
    return (
      <button type="button" onClick={() => onInspect?.(url)} aria-label="Inspect photo" className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl">
        <img src={url} alt="Submitted proof" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]" />
        <span className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-full bg-ink/75 px-2.5 py-1 text-xs font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          <ScanSearch size={13} /> Inspect
        </span>
      </button>
    )
  }
  if (failed) return <div className="grid aspect-[4/3] w-full place-items-center rounded-xl bg-ground text-sm text-slate">The proof couldn’t be loaded</div>
  if (video && hasFile && !play) {
    return (
      <button type="button" onClick={() => setPlay(true)} className="grid aspect-[4/3] w-full place-items-center rounded-xl bg-ink text-sm font-semibold text-white">
        Watch the video
      </button>
    )
  }
  if (hasFile) return <Bone className="aspect-[4/3] w-full rounded-xl" />
  return <div className="grid aspect-[4/3] w-full place-items-center rounded-xl bg-ground text-sm text-slate">{empty}</div>
}

export function Reviews() {
  const { resolveReview, revision, queues } = useAdmin()
  const toast = useToast()
  const [rejecting, setRejecting] = useState<ProofReview | null>(null)
  const [filter, setFilter] = useState<'all' | 'flagged'>('all')
  // Oldest first, a page at a time; the flagged filter runs on the server.
  const page = usePaged<ProofReview>(`/admin/reviews${filter === 'flagged' ? '?flagged=1' : ''}`, { limit: 30, revision })
  const reviews = (page.items ?? []).map((r) => ({ ...r, hue: r.user.hue, hasFile: r.hasFile ?? false }))
  const [inspecting, setInspecting] = useState<{ review: ProofReview; url: string | null } | null>(null)
  const closeInspector = useCallback(() => setInspecting(null), [])
  const list = reviews

  async function approve(r: ProofReview) {
    try {
      await resolveReview(r.id, true, 'Meets the requirement')
      toast({ title: 'Proof approved', body: `${r.user.name}’s day now counts.` })
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t approve proof', body: e instanceof Error ? e.message : 'Try again.' })
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Proof reviews"
        intro="Photo proof and camera sets that need a person to check them. Pending reviews never count as a miss for the user."
        actions={
          <div className="flex gap-1 rounded-xl bg-surface p-1" role="group" aria-label="Filter">
            {(
              [
                ['all', queues ? `All (${queues.reviews})` : 'All'],
                ['flagged', queues ? `Flagged (${queues.reviewsFlagged})` : 'Flagged'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={cx('h-9 rounded-lg px-4 text-sm font-semibold', filter === k ? 'bg-ink text-white' : 'text-slate hover:text-ink')}
              >
                {l}
              </button>
            ))}
          </div>
        }
      />

      {page.loading ? (
        <div role="status" aria-busy="true" className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          <span className="sr-only">Loading proof reviews</span>
          {Array.from({ length: 3 }, (_, i) => (
            <Bone key={i} className="h-[30rem] rounded-3xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-3xl bg-surface px-6 py-16 text-center">
          <Check className="mx-auto text-calm" size={28} />
          <h2 className="mt-3 text-2xl font-bold">All caught up</h2>
          <p className="mt-1 text-slate">New photo and camera proof will appear here.</p>
        </div>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {list.map((r) => (
            <li key={r.id} className={cx('flex flex-col rounded-3xl bg-surface p-5 ring-1', r.flags.length ? 'ring-miss/40' : 'ring-line')}>
              <div className="flex items-center gap-3">
                <Avatar person={r.user} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{r.user.name}</div>
                  <div className="truncate text-sm text-slate">{r.challenge}</div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-ground px-2.5 py-1 text-xs font-semibold">
                  {r.kind === 'photo' ? <ImageIcon size={13} /> : <Camera size={13} />}
                  {r.kind === 'photo' ? 'Photo' : plural(r.reps ?? 0, 'rep')}
                </span>
              </div>

              <div className="mt-4">{r.kind === 'photo' ? (
                <ProofFile id={r.id} hasFile={r.hasFile} video={r.media === 'video'} empty={r.media === 'video' ? 'Video deleted after review' : 'No image attached'} onInspect={(url) => setInspecting({ review: r, url })} />
              ) : r.hasClip ? (
                <ProofFile id={r.id} hasFile part="clip" video />
              ) : (
                <div className="grid aspect-[4/3] place-items-center rounded-xl bg-ground text-sm text-slate">{plural(r.reps ?? 0, 'rep')} recorded, no video</div>
              )}</div>

              {r.note && <p className="mt-3 text-[15px]">“{r.note}”</p>}
              <div className="mt-1 flex items-center justify-between gap-3">
                <p className="text-sm text-slate">Submitted {timeAgo(r.submitted)}</p>
                <button type="button" onClick={() => setInspecting({ review: r, url: null })} className="inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt hover:text-cobalt-deep">
                  <ScanSearch size={15} /> Details
                </button>
              </div>
              {r.escalated && (
                <p className="mt-2 rounded-xl bg-miss/10 px-3 py-2 text-sm font-semibold text-miss">
                  The host didn’t review this flagged proof. It’s rejected {r.rejectAt ? new Date(r.rejectAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'soon'} unless you approve it.
                </p>
              )}

              {r.flags.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {r.flags.map((f) => (
                    <li key={f} className="flex items-start gap-2 rounded-xl bg-miss-soft px-3 py-2 text-sm text-[oklch(45%_0.17_23)]">
                      <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                      {f}
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-auto flex gap-2 pt-5">
                <Button className="flex-1" variant={r.flags.length ? 'secondary' : 'primary'} onClick={() => void approve(r)}>
                  <Check size={16} strokeWidth={3} /> Approve
                </Button>
                <Button className="flex-1" variant={r.flags.length ? 'primary' : 'secondary'} onClick={() => setRejecting(r)}>
                  <X size={16} strokeWidth={3} /> Reject
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <LoadMore list={page} />

      {inspecting && (
        <ProofInspector
          review={inspecting.review}
          photoUrl={inspecting.url}
          blocked={Boolean(rejecting)}
          onClose={closeInspector}
          onApprove={() => {
            const r = inspecting.review
            setInspecting(null)
            void approve(r)
          }}
          onReject={() => setRejecting(inspecting.review)}
        />
      )}

      {rejecting && (
        <ReasonSheet
          title="Reject this proof"
          confirm="Reject"
          tone="danger"
          presets={['Photo isn’t from today', 'Duplicate of another submission', 'Doesn’t show the requirement', 'Reps don’t match the snapshots']}
          effect={
            <>
              {rejecting.user.name}’s day will be marked missed and they’ll see your reason. They can dispute it within 48 hours.
            </>
          }
          onConfirm={(reason) => {
            if (inspecting?.review.id === rejecting.id) setInspecting(null)
            void resolveReview(rejecting.id, false, reason).then(() => toast({ title: 'Proof rejected', body: `${rejecting.user.name} has been told why and can dispute it.` })).catch((e) => toast({ tone: 'error', title: 'Couldn’t reject proof', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setRejecting(null)}
        />
      )}
    </div>
  )
}
