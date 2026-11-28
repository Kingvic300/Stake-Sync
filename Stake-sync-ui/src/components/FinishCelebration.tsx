import { PartyPopper, Share2, Trophy } from 'lucide-react'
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
export function FinishedModal({ rank, title, href }: { rank: number; title: string; href: string }) {
  const { finish } = useInbox()
  const [open, setOpen] = useState(true)
  if (finish || !open) return null
  return <FinishModal rank={rank} challenge={title} href={href} onClose={() => setOpen(false)} />
}

/** The finish pop-up: rank, challenge, confetti. Coloured by the signed-in person's profile theme. */
export function FinishCelebration() {
  const { finish, dismissFinish } = useInbox()
  if (!finish || !finish.rank) return null
  return <FinishModal rank={finish.rank} challenge={finish.title.replace(/^You completed /, '')} href={finish.href ?? '/'} onClose={dismissFinish} />
}

function FinishModal({ rank, challenge, href, onClose }: { rank: number; challenge: string; href: string; onClose: () => void }) {
  const auth = useContext(AuthContext)
  const theme = themeOf(auth?.session?.theme)
  const [copied, setCopied] = useState(false)
  const top = rank <= 3
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // The finish link: the challenge page with this placing, so its preview shows the rank and name.
  const link = `${window.location.origin}${href}`
  const text = `I finished ${ordinal(rank)} in ${challenge} on Stake-Sync`

  const share = async () => {
    if (navigator.share) {
      await navigator.share({ text, url: link }).catch(() => undefined)
      return
    }
    await navigator.clipboard?.writeText(`${text} ${link}`).catch(() => undefined)
    setCopied(true)
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Challenge finished" className="fixed inset-0 z-[100] grid place-items-center bg-ink/70 p-4 backdrop-blur-sm">
      {!reduce && <Confetti count={top ? 260 : 140} burst={top} accent={theme.accent} />}
      <div className="relative w-full max-w-sm rounded-3xl p-7 text-center text-white shadow-(--shadow-sheet)" style={{ background: theme.bg }}>
        {top && (
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 w-64 rounded-full"
            style={{ background: `radial-gradient(circle, ${theme.accent} 0%, transparent 70%)`, opacity: 0.55 }}
          />
        )}
        <div className="relative mx-auto grid size-28 place-items-center rounded-full bg-white/15 ring-2 ring-white/25">
          {top ? <Trophy size={64} aria-hidden style={{ color: theme.accent }} /> : <PartyPopper size={56} aria-hidden style={{ color: theme.accent }} />}
        </div>
        <p className="relative mt-5 font-display text-4xl font-bold" style={{ color: theme.accent }}>
          {rank === 1 ? 'YOU WON' : top ? `YOU PLACED ${ordinal(rank).toUpperCase()}` : 'YOU FINISHED'}
        </p>
        <p className="relative mt-2 text-lg font-semibold">{top ? `${ordinal(rank)} place` : `Finished ${ordinal(rank)}`}</p>
        <p className="relative mt-1 text-white/75">in {challenge}</p>

        <div className="relative mt-7 grid grid-cols-2 gap-3">
          <a href={href} onClick={onClose} className="rounded-full border border-white/35 px-4 py-3 text-center font-semibold hover:bg-white/10">
            Details
          </a>
          <button type="button" onClick={() => void share()} className="flex items-center justify-center gap-2 rounded-full bg-white px-4 py-3 font-semibold text-ink hover:brightness-95">
            <Share2 size={16} aria-hidden /> Show off
          </button>
        </div>
        <p className="relative mt-4 truncate rounded-full bg-white/10 px-4 py-2 text-xs text-white/80" title={link}>
          {copied ? 'Link copied. Paste it anywhere.' : link}
        </p>
        <button type="button" onClick={onClose} className="relative mt-3 text-sm text-white/70 hover:text-white">
          Close
        </button>
      </div>
    </div>
  )
}
