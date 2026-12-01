import { Check, Copy, Share2, Trophy, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { DayGrid } from './DayGrid'
import type { DayRecord } from '../data/types'
import { useContext, useEffect, useRef, useState } from 'react'
import { AuthContext } from '../auth/context'
import { useInbox } from '../notifications/context'
import { themeOf } from '../lib/themes'

const CONFETTI = ['#E8336D', '#FFC93C', '#FF8A1F', '#7B3FE4', '#1FB6A8', '#2F80ED', '#7ED321', '#FFD23F']

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

type Piece = { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; vr: number; color: string; sway: number; landed: boolean }

/** How long the confetti runs before it's cleared. */
const CONFETTI_MS = 60_000

/** Full-screen confetti. Pieces fall, land and pile up along the bottom; after a minute it ends. Top three get a bigger, longer burst. */
export function Confetti({ count, burst, accent, ms = CONFETTI_MS }: { count: number; burst: boolean; accent: string; ms?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const palette = [accent, ...CONFETTI]
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const fit = () => {
      canvas.width = window.innerWidth * devicePixelRatio
      canvas.height = window.innerHeight * devicePixelRatio
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    }
    fit()
    window.addEventListener('resize', fit)
    const W = window.innerWidth
    const H = window.innerHeight
    const pieces: Piece[] = Array.from({ length: count }, (_, i) => {
      // Burst from the bottom centre for the top three; rain from the top for everyone else.
      const fromBottom = burst && i % 2 === 0
      return {
        x: fromBottom ? W / 2 + (Math.random() - 0.5) * 120 : Math.random() * W,
        y: fromBottom ? H : -20 - Math.random() * H * 0.4,
        vx: fromBottom ? (Math.random() - 0.5) * 16 : (Math.random() - 0.5) * 2,
        vy: fromBottom ? -(10 + Math.random() * 12) : 2 + Math.random() * 3,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        color: palette[i % palette.length],
        sway: Math.random() * Math.PI * 2,
        landed: false,
      }
    })
    let frame = 0
    let raf = 0
    const tick = () => {
      frame += 1
      ctx.clearRect(0, 0, W, H)
      for (const p of pieces) {
        if (!p.landed) {
          p.vy += 0.12 // gravity
          p.vx *= 0.99
          p.x += p.vx + Math.sin(p.sway + frame * 0.05) * 0.6
          p.y += p.vy
          p.rot += p.vr
          // Lands on the floor or on the pile, then stays put (rotation settles flat).
          if (p.y >= H - 4) {
            p.landed = true
            p.y = H - 4 - Math.random() * 36
            p.vx = 0
            p.vy = 0
            p.rot = Math.round(p.rot / (Math.PI / 2)) * (Math.PI / 2) + (Math.random() - 0.5) * 0.4
          }
        }
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
        ctx.restore()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    // The show ends after a minute: stop and clear the canvas.
    const end = window.setTimeout(() => {
      cancelAnimationFrame(raf)
      ctx.clearRect(0, 0, W, H)
    }, ms)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(end)
      window.removeEventListener('resize', fit)
    }
  }, [count, burst, accent, ms])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[90] h-full w-full" />
}

/**
 * The finish pop-up on the page of a challenge you finished, every time you open it once it's over.
 * Skipped while the inbox's own finish pop-up is up, so there's never two.
 */
export function FinishedModal({ rank, title, href, details }: { rank: number; title: string; href: string; details?: FinishDetails }) {
  const { finish } = useInbox()
  const [open, setOpen] = useState(true)
  if (finish || !open) return null
  return <FinishModal rank={rank} challenge={title} href={href} details={details} onClose={() => setOpen(false)} />
}

/** The finish pop-up: rank, challenge, confetti. Coloured by the signed-in person's profile theme. */
export function FinishCelebration() {
  const { finish, dismissFinish } = useInbox()
  if (!finish || !finish.rank) return null
  return <FinishModal rank={finish.rank} challenge={finish.title.replace(/^You completed /, '')} href={finish.href ?? '/'} onClose={dismissFinish} />
}

export interface FinishDetails {
  /** The challenge banner, shown across the top */
  bannerUrl?: string | null
  /** Your days, drawn as the app's own tiles */
  days?: DayRecord[]
  /** Everyone who took part */
  people?: number
  /** e.g. "10 credits back in your balance" */
  note?: string
}

function FinishModal({ rank, challenge, href, onClose, details }: { rank: number; challenge: string; href: string; onClose: () => void; details?: FinishDetails }) {
  const auth = useContext(AuthContext)
  const theme = themeOf(auth?.session?.theme)
  const [copied, setCopied] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const top = rank <= 3
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const onPage = typeof window !== 'undefined' && window.location.pathname === href.split('?')[0]
  const verified = details?.days?.filter((d) => d.state === 'verified').length ?? 0
  const suffix = ordinal(rank).slice(String(rank).length)

  // The finish link: the challenge page with this placing, so its preview shows the rank and name.
  const link = `${window.location.origin}${href}`
  const text = `I finished ${ordinal(rank)} in ${challenge} on Stake-Sync`

  // Focus lands on Close once; Escape closes. The latest onClose is read from a ref, so re-renders don't refocus.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })
  useEffect(() => {
    closeRef.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  const copy = async () => {
    await navigator.clipboard?.writeText(link).catch(() => undefined)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  const share = async () => {
    if (navigator.share) {
      await navigator.share({ text, url: link }).catch(() => undefined)
      return
    }
    await navigator.clipboard?.writeText(`${text} ${link}`).catch(() => undefined)
    setCopied(true)
  }

  // Portalled to <body>: inside the page's sticky sidebar the overlay would sit under the header.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="finish-title" className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-ink/60 p-4 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      {!reduce && <Confetti count={top ? 260 : 160} burst accent={theme.accent} />}
      <div className="finish-card relative w-full max-w-[26rem] overflow-hidden rounded-[1.75rem] bg-surface text-ink shadow-(--shadow-sheet) ring-1 ring-line">
        <div className="relative h-28 bg-ink sm:h-32">
          {details?.bannerUrl ? <img src={details.bannerUrl} alt="" className="h-full w-full object-cover" /> : <div className="h-full w-full" style={{ background: `linear-gradient(120deg, ${theme.bg}, ${theme.accent})` }} />}
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 grid size-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            <X size={18} aria-hidden />
          </button>
          <span className={`absolute -bottom-7 left-6 grid size-14 place-items-center rounded-2xl ring-4 ring-surface ${top ? 'bg-gold text-ink' : 'bg-cobalt text-white'}`}>
            {top ? <Trophy size={26} aria-hidden /> : <Check size={28} strokeWidth={3} aria-hidden />}
          </span>
        </div>

        <div className="px-6 pt-10 pb-6">
          <p className="flex items-start font-display leading-none font-bold tracking-tight tabular">
            <span className="text-[5.5rem]">{rank}</span>
            <span className="mt-2 ml-1 text-3xl text-slate">{suffix}</span>
            {details?.people ? <span className="mt-auto mb-3 ml-3 text-base font-semibold tracking-normal text-slate">of {details.people.toLocaleString('en-US')}</span> : null}
          </p>
          <h2 id="finish-title" className="mt-3 text-xl leading-snug font-bold text-balance">
            {rank === 1 ? 'You won ' : 'You finished '}
            {challenge}
          </h2>

          {details?.days?.length ? (
            <div className="mt-5">
              <DayGrid days={details.days} today={details.days.length} size="sm" columns={Math.min(details.days.length, 15)} />
              <p className="mt-2 text-sm text-slate">
                {verified} of {details.days.length} days verified{details.note ? `. ${details.note}` : ''}
              </p>
            </div>
          ) : details?.note ? (
            <p className="mt-3 text-sm text-slate">{details.note}</p>
          ) : null}

          <button type="button" onClick={() => void share()} className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cobalt font-semibold text-white hover:bg-cobalt-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cobalt">
            <Share2 size={17} aria-hidden /> Share your finish
          </button>
          <div className="mt-2.5 flex h-11 items-center gap-2 rounded-full bg-ground pr-1.5 pl-4 ring-1 ring-line">
            <span className="min-w-0 flex-1 truncate text-sm text-slate" title={link}>
              {link.replace(/^https?:\/\//, '')}
            </span>
            <button type="button" onClick={() => void copy()} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-semibold ring-1 ring-line hover:ring-slate focus-visible:outline-2 focus-visible:outline-cobalt" aria-live="polite">
              {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          {!onPage && (
            <a href={href} onClick={onClose} className="mt-4 block text-center text-sm font-semibold text-slate hover:text-ink">
              Open the challenge
            </a>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
