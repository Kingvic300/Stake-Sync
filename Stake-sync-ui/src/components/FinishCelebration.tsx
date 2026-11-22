import { PartyPopper, Share2, Trophy } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useInbox } from '../notifications/context'
import { cx } from '../lib/format'

const CONFETTI = ['#E8336D', '#FFC93C', '#FF8A1F', '#7B3FE4', '#1FB6A8', '#2F80ED', '#7ED321', '#FFD23F']

function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

type Piece = { x: number; y: number; vx: number; vy: number; w: number; h: number; rot: number; vr: number; color: string; sway: number }

/** Full-screen confetti. Top three get a bigger, longer burst. */
function Confetti({ count, burst }: { count: number; burst: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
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
        color: CONFETTI[i % CONFETTI.length],
        sway: Math.random() * Math.PI * 2,
      }
    })
    let frame = 0
    let raf = 0
    const tick = () => {
      frame += 1
      ctx.clearRect(0, 0, W, H)
      for (const p of pieces) {
        p.vy += 0.12 // gravity
        p.vx *= 0.99
        p.x += p.vx + Math.sin(p.sway + frame * 0.05) * 0.6
        p.y += p.vy
        p.rot += p.vr
        if (p.y > H + 20) {
          p.y = -20
          p.vy = 2 + Math.random() * 3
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
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', fit)
    }
  }, [count, burst])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 h-full w-full" />
}

/** The finish pop-up: rank, challenge, confetti. Top three get the trophy and extra gold. */
export function FinishCelebration() {
  const { finish, dismissFinish } = useInbox()
  if (!finish || !finish.rank) return null
  const rank = finish.rank
  const top = rank <= 3
  const challenge = finish.title.replace(/^You completed /, '')
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const share = async () => {
    const text = `I finished ${ordinal(rank)} in ${challenge} on Stake-Sync`
    if (navigator.share) {
      void navigator.share({ text, url: finish.href }).catch(() => undefined)
    } else {
      void navigator.clipboard?.writeText(`${text} ${window.location.origin}${finish.href}`)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Challenge finished" className="fixed inset-0 z-[100] grid place-items-center bg-ink/70 p-4 backdrop-blur-sm">
      {!reduce && <Confetti count={top ? 260 : 140} burst={top} />}
      <div className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-surface p-7 text-center shadow-(--shadow-sheet)">
        {top && <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-64 w-64 rounded-full bg-[radial-gradient(circle,oklch(90%_0.15_85)_0%,transparent_70%)]" />}
        <div className={cx('relative mx-auto grid size-28 place-items-center rounded-full', top ? 'bg-[oklch(92%_0.12_85)]' : 'bg-cobalt-soft')}>
          {top ? <Trophy size={64} className="text-gold" aria-hidden /> : <PartyPopper size={56} className="text-cobalt" aria-hidden />}
        </div>
        <p className={cx('mt-5 font-display text-4xl font-bold', top ? 'text-gold-ink' : 'text-ink')}>
          {rank === 1 ? 'YOU WON' : top ? `YOU PLACED ${ordinal(rank).toUpperCase()}` : 'YOU FINISHED'}
        </p>
        <p className="mt-2 text-lg font-semibold">{top ? `${ordinal(rank)} place` : `Finished ${ordinal(rank)}`}</p>
        <p className="mt-1 text-slate">in {challenge}</p>

        <div className="mt-7 grid grid-cols-2 gap-3">
          <a href={finish.href} onClick={dismissFinish} className="rounded-full border border-line px-4 py-3 text-center font-semibold hover:bg-ground">
            Details
          </a>
          <button type="button" onClick={() => void share()} className="flex items-center justify-center gap-2 rounded-full bg-gold px-4 py-3 font-semibold text-ink hover:brightness-95">
            <Share2 size={16} aria-hidden /> Show off
          </button>
        </div>
        <button type="button" onClick={dismissFinish} className="mt-4 text-sm text-slate hover:text-ink">
          Close
        </button>
      </div>
    </div>
  )
}
