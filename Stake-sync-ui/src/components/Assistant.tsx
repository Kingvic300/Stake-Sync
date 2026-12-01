import { RotateCcw, Send, X } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/context'
import { api, ApiError, apiEnabled } from '../lib/api'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useGSAP } from '../lib/gsap'
import { Button } from './ui'

interface Msg {
  role: 'user' | 'assistant'
  content: string
  /** When it was sent, ms */
  at?: number
}

const STORE = 'stakesync.assistant'
const SUGGESTIONS = ['How do I connect GitHub?', 'How do I add money?', 'What happens if I miss a day?', 'How do reading challenges work?', 'What are the fees?', 'How do I create a challenge?']

// Asked once per page load: hide the button when the assistant isn't switched on.
let enabled: Promise<boolean> | null = null
const checkEnabled = () =>
  (enabled ??= apiEnabled
    ? api<{ enabled: boolean }>('/assistant')
        .then((r) => r.enabled)
        .catch(() => true)
    : Promise.resolve(false))

function load(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? '[]') as Msg[]
  } catch {
    return []
  }
}

/** Where the Help button was dragged to: a side of the screen and its height from the bottom, px. */
type Spot = { side: 'left' | 'right'; bottom: number }
const SPOT_STORE = 'stakesync.assistant.spot'
/** Movement under this many px is a tap, not a drag. */
const DRAG_SLOP = 6

function loadSpot(): Spot | null {
  try {
    const v = JSON.parse(localStorage.getItem(SPOT_STORE) ?? 'null') as Spot | null
    return v && (v.side === 'left' || v.side === 'right') && Number.isFinite(v.bottom) ? v : null
  } catch {
    return null
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi))

/**
 * Lets the Help button be dragged anywhere and dropped against the nearer side, like a chat head.
 * The spot is remembered on this device. A short press still opens the assistant.
 */
function useMovable(minBottom: number) {
  const btn = useRef<HTMLButtonElement>(null)
  const [spot, setSpot] = useState<Spot | null>(loadSpot)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const [view, setView] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  const [size, setSize] = useState({ w: 110, h: 48 })
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)

  useEffect(() => {
    const onResize = () => setView({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useLayoutEffect(() => {
    const el = btn.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  })

  const margin = view.w >= 640 ? 24 : 16
  const place = (clientX: number, clientY: number) => {
    const s = start.current!
    return { x: clamp(s.x + clientX - s.px, 0, view.w - size.w), y: clamp(s.y + clientY - s.py, 0, view.h - size.h) }
  }

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0) return
      const r = e.currentTarget.getBoundingClientRect()
      start.current = { px: e.clientX, py: e.clientY, x: r.left, y: r.top, moved: false }
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const s = start.current
      if (!s) return
      if (!s.moved && Math.hypot(e.clientX - s.px, e.clientY - s.py) < DRAG_SLOP) return
      s.moved = true
      setDrag(place(e.clientX, e.clientY))
    },
    onPointerUp(e: PointerEvent<HTMLButtonElement>) {
      const s = start.current
      if (!s) return
      if (s.moved) {
        const p = place(e.clientX, e.clientY)
        const next: Spot = { side: p.x + size.w / 2 < view.w / 2 ? 'left' : 'right', bottom: Math.round(view.h - size.h - p.y) }
        setSpot(next)
        try {
          localStorage.setItem(SPOT_STORE, JSON.stringify(next))
        } catch {
          // Not saved; it still moves for this visit.
        }
        dragged.current = true
      }
      start.current = null
      setDrag(null)
    },
    onPointerCancel() {
      start.current = null
      setDrag(null)
    },
  }

  /** True once, right after a drag, so the click that ends it doesn't open the assistant. */
  const wasDrag = () => {
    const d = dragged.current
    dragged.current = false
    return d
  }

  let style: CSSProperties | undefined
  if (drag) style = { left: drag.x, top: drag.y, right: 'auto', bottom: 'auto', transition: 'none' }
  else if (spot) {
    // Kept on screen and clear of the phone tab bar, even after the window shrinks.
    const bottom = clamp(spot.bottom, minBottom, view.h - size.h - margin)
    style = { left: spot.side === 'left' ? margin : view.w - size.w - margin, top: view.h - size.h - bottom, right: 'auto', bottom: 'auto', transition: 'left 220ms ease, top 220ms ease, background-color 150ms, transform 150ms' }
  }
  return { btn, style, dragging: Boolean(drag), handlers, wasDrag, side: spot?.side ?? 'right' }
}

/** The assistant's picture: the Stake-Sync mark. */
function BotMark({ size = 36, invert }: { size?: number; invert?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <rect width="32" height="32" rx={invert ? 8 : 16} className={invert ? 'fill-white/10' : 'fill-ink'} />
      <rect x="8" y="8" width="7" height="7" rx="2" className="fill-cobalt" />
      <rect x="17" y="8" width="7" height="7" rx="2" className="fill-cobalt" />
      <rect x="8" y="17" width="7" height="7" rx="2" className="fill-cobalt" />
      <rect x="17" y="17" width="7" height="7" rx="2" className="fill-gold" />
    </svg>
  )
}

/**
 * The Stake-Sync help bot, in the bottom-right corner of every page. Answers come from the API
 * (Groq), which knows how Stake-Sync works and links to the right pages.
 * `raised` lifts the button above the phone tab bar in the app.
 */
export function Assistant({ raised = false }: { raised?: boolean }) {
  const [on, setOn] = useState(false)
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  // Pages with their own action bar above the phone tab bar: sit above that too.
  const barred = raised && /^\/(c\/|create)/.test(pathname)
  // How close to the bottom it may be dropped: above the phone tab bar (and action bar) in the app.
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setWide(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  const minBottom = raised && !wide ? (barred ? 152 : 80) : 16
  const { btn, style, dragging, handlers, wasDrag, side } = useMovable(minBottom)
  useEffect(() => {
    void checkEnabled().then(setOn)
  }, [])
  if (!on) return null
  return (
    <>
      {!open && (
        <button
          ref={btn}
          type="button"
          onPointerDown={handlers.onPointerDown}
          onPointerMove={handlers.onPointerMove}
          onPointerUp={handlers.onPointerUp}
          onPointerCancel={handlers.onPointerCancel}
          onClick={() => !wasDrag() && setOpen(true)}
          aria-label="Ask the Stake-Sync assistant"
          title="Ask for help (drag to move)"
          style={style}
          className={cx(
            'fixed right-4 z-[60] inline-flex h-12 touch-none items-center gap-2.5 rounded-xl bg-ink pr-4 pl-2 text-[15px] font-semibold text-white shadow-(--shadow-sheet) transition-[background-color,transform] duration-150 select-none hover:bg-ink/90 active:translate-y-px sm:right-6',
            dragging && 'scale-105 cursor-grabbing',
            barred ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] lg:bottom-6' : raised ? 'bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6' : 'bottom-4 sm:bottom-6',
          )}
        >
          <BotMark size={32} invert />
          Help
        </button>
      )}
      {open && <Panel side={side} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Opens on the side the Help button sits on. */
function Panel({ side, onClose }: { side: 'left' | 'right'; onClose: () => void }) {
  const { session } = useAuth()
  const [msgs, setMsgs] = useState<Msg[]>(load)
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  /** "Your request is processing…" while the answer waits its turn; it retries by itself. */
  const [holding, setHolding] = useState<string | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const closing = useRef(false)
  const { pathname } = useLocation()
  const phone = () => window.matchMedia('(max-width: 639px)').matches

  // Same entrance as the app's sheets: up from the bottom on phones, a soft rise elsewhere.
  const { contextSafe } = useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap
        .timeline({ defaults: { ease: 'power3.out' } })
        .from('.sheet-scrim', { autoAlpha: 0, duration: 0.25 })
        .from(panel.current, phone() ? { yPercent: 100, duration: 0.45 } : { y: 24, scale: 0.97, autoAlpha: 0, duration: 0.35, transformOrigin: `bottom ${side}` }, 0)
    },
    { scope: root },
  )

  function close() {
    if (closing.current) return
    closing.current = true
    if (!prefersMotion()) return onClose()
    contextSafe(() => {
      gsap
        .timeline({ defaults: { ease: 'power2.in' }, onComplete: onClose })
        .to(panel.current, phone() ? { yPercent: 100, duration: 0.3 } : { y: 16, autoAlpha: 0, duration: 0.2 })
        .to('.sheet-scrim', { autoAlpha: 0, duration: 0.2 }, '<')
    })()
  }
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })

  useEffect(() => {
    // Close open menus (they close on an outside mousedown), so nothing peeks out from behind the panel.
    document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    if (!phone()) input.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [])

  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30)))
    } catch {
      /* private mode: the chat just isn't kept */
    }
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: prefersMotion() ? 'smooth' : 'auto' })
  }, [msgs, thinking, failed])

  async function ask(history: Msg[]) {
    setThinking(true)
    setFailed(null)
    try {
      // When the assistant is at its limit the server says so (busy) instead of answering. Show that
      // the request is processing and ask again after the wait it gives, a few times.
      for (let attempt = 0; ; attempt++) {
        const r = await api<{ answer: string; busy?: boolean; retryAfter?: number }>('/assistant/chat', {
          method: 'POST',
          body: { messages: history.slice(-20).map(({ role, content }) => ({ role, content })), page: pathname },
        })
        if (!alive.current) return
        if (!r.busy) {
          setMsgs([...history, { role: 'assistant', content: r.answer || 'Sorry, I don’t have an answer for that. Email stakesync2@gmail.com and the team will help.', at: Date.now() }])
          return
        }
        if (attempt >= 4) {
          setFailed('Still busy. Hold on a minute, then tap Try again.')
          return
        }
        setHolding(r.answer)
        await new Promise((done) => setTimeout(done, Math.min(Math.max(r.retryAfter ?? 10, 2), 60) * 1000))
        if (!alive.current) return
      }
    } catch (e) {
      setFailed(e instanceof ApiError ? e.message : 'The assistant couldn’t answer just now. Please try again.')
    } finally {
      setHolding(null)
      setThinking(false)
    }
  }

  function send(q: string) {
    const content = q.trim().slice(0, 2000)
    if (!content || thinking) return
    const next = [...msgs, { role: 'user' as const, content, at: Date.now() }]
    setMsgs(next)
    setText('')
    void ask(next)
  }

  return createPortal(
    <div ref={root} className={cx('fixed inset-0 z-[80] flex items-end justify-center sm:pointer-events-none sm:inset-auto sm:bottom-6 sm:block', side === 'left' ? 'sm:left-6' : 'sm:right-6')}>
      <div className="sheet-scrim absolute inset-0 bg-ink/60 sm:hidden" onClick={close} />
      <div
        ref={panel}
        role="dialog"
        aria-label="Stake-Sync assistant"
        className="pointer-events-auto relative flex h-[85dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-(--shadow-sheet) sm:h-[min(38rem,calc(100dvh-3rem))] sm:w-[25rem] sm:rounded-3xl sm:ring-1 sm:ring-line"
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line sm:hidden" />
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span className="relative shrink-0">
            <BotMark size={40} />
            <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-calm ring-2 ring-surface" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate leading-tight font-bold">Stake-Sync help</h2>
            <p className="truncate text-sm text-slate">Answers in seconds, any time</p>
          </div>
          {msgs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMsgs([])
                setFailed(null)
              }}
              aria-label="Start a new chat"
              title="New chat"
              className="grid size-9 place-items-center rounded-full text-slate transition-colors hover:bg-ground hover:text-ink"
            >
              <RotateCcw size={17} />
            </button>
          )}
          <button type="button" onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-full text-slate transition-colors hover:bg-ground hover:text-ink">
            <X size={18} />
          </button>
        </header>

        <div ref={list} className="flex-1 overflow-y-auto overscroll-contain px-3 py-4" aria-live="polite">
          <Row who="bot">
            <p>Hi{session?.name ? ` ${session.name.split(' ')[0]}` : ''}! Ask me anything about Stake-Sync: challenges, stakes, verification, connecting accounts, adding money and more.</p>
          </Row>
          {msgs.length === 0 && (
            <div className="mt-3 pl-10">
              <p className="mb-2 text-xs font-semibold text-slate">Popular questions</p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="rounded-full bg-surface px-3 py-1.5 text-left text-sm font-semibold text-ink ring-1 ring-line transition-colors ring-inset hover:bg-cobalt-soft hover:text-cobalt-deep hover:ring-cobalt/40"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) => (
            <Row key={i} who={m.role === 'user' ? 'me' : 'bot'} at={m.at} grouped={msgs[i - 1]?.role === m.role}>
              {m.role === 'assistant' ? <Markdown text={m.content} onNavigate={() => phone() && close()} /> : <p className="whitespace-pre-wrap">{m.content}</p>}
            </Row>
          ))}
          {thinking && (
            <Row who="bot">
              <span role="status" className="flex h-6 items-center gap-1">
                <span className="sr-only">{holding ?? 'Writing an answer'}</span>
                {[0, 150, 300].map((d) => (
                  <span key={d} aria-hidden className="size-2 animate-bounce rounded-full bg-slate/60" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
              {holding && <p className="mt-1 text-sm text-slate">{holding}</p>}
            </Row>
          )}
          {failed && (
            <div className="mt-3 ml-10 rounded-2xl rounded-tl-md bg-miss-soft px-3.5 py-3 text-[15px]">
              <p>{failed}</p>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => void ask(msgs)}>
                Try again
              </Button>
            </div>
          )}
        </div>

        <form
          className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onSubmit={(e) => {
            e.preventDefault()
            send(text)
          }}
        >
          <div className="flex items-end gap-2">
            <label className="flex min-w-0 flex-1 rounded-3xl bg-ground ring-1 ring-transparent transition-shadow focus-within:ring-cobalt/40">
              <span className="sr-only">Your question</span>
              <textarea
                ref={input}
                rows={Math.min(5, Math.max(1, text.split('\n').length))}
                value={text}
                maxLength={2000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    send(text)
                  }
                }}
                placeholder="Ask a question"
                className="max-h-40 min-h-11 w-full resize-none bg-transparent px-4 py-2.5 text-base outline-none placeholder:text-slate sm:text-[15px]"
              />
            </label>
            <button
              type="submit"
              disabled={!text.trim() || thinking}
              aria-label="Send"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-cobalt text-white transition-colors hover:bg-cobalt-deep disabled:bg-ground disabled:text-slate"
            >
              <Send size={17} className="-ml-0.5" />
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-slate">Answers can be wrong. Check anything about your money in Wallet.</p>
        </form>
      </div>
    </div>,
    document.body,
  )
}

/** One message as a bubble: the assistant on the left with its mark, you on the right in blue. */
function Row({ who, at, grouped, children }: { who: 'me' | 'bot'; at?: number; grouped?: boolean; children: ReactNode }) {
  const me = who === 'me'
  return (
    <div className={cx('flex gap-2 first:mt-0', grouped ? 'mt-1' : 'mt-4', me && 'flex-row-reverse')}>
      {!me && <div className="w-8 shrink-0">{!grouped && <BotMark size={32} />}</div>}
      <div className={cx('flex min-w-0 max-w-[85%] flex-col', me ? 'items-end' : 'items-start')}>
        <div
          className={cx(
            'max-w-full rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed break-words',
            me ? 'bg-cobalt text-white' : 'bg-ground',
            !grouped && (me ? 'rounded-tr-md' : 'rounded-tl-md'),
          )}
        >
          {children}
        </div>
        {at && <time className="mt-1 px-1 text-xs text-slate">{new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</time>}
      </div>
    </div>
  )
}

/** The small part of Markdown the assistant uses: paragraphs, lists, bold, code and links. */
function Markdown({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const blocks = text.trim().split(/\n{2,}/)
  return (
    <div className="space-y-2.5">
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
          const ordered = /^\s*\d/.test(lines[0])
          const Tag = ordered ? 'ol' : 'ul'
          return (
            <Tag key={i} className={cx('space-y-1 pl-5', ordered ? 'list-decimal' : 'list-disc')}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''), onNavigate)}</li>
              ))}
            </Tag>
          )
        }
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l.replace(/^#+\s*/, ''), onNavigate)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

/** Paths the assistant tends to guess, mapped to the real page. */
const ALIASES: Record<string, string> = {
  '/challenges': '/explore',
  '/browse': '/explore',
  '/my-challenges': '/dashboard',
  '/mychallenges': '/dashboard',
  '/home': '/overview',
  '/settings': '/profile',
  '/account': '/profile',
  '/help': '/how-it-works',
  '/faq': '/how-it-works',
}
/** Friendly names for in-app pages, so a path reads as a link, not code. */
const PAGE_NAMES: Record<string, string> = {
  '/explore': 'Explore',
  '/dashboard': 'My challenges',
  '/overview': 'Home',
  '/wallet': 'Wallet',
  '/create': 'Create',
  '/leaderboard': 'Leaderboard',
  '/disputes': 'Disputes',
  '/profile': 'Settings',
  '/how-it-works': 'How it works',
  '/verification': 'Verification',
  '/organizations': 'Organizations',
  '/join': 'Join with a code',
  '/terms': 'Terms',
  '/privacy': 'Privacy Policy',
  '/signup': 'Sign up',
  '/login': 'Log in',
}
const APP_PATH = /^\/[a-z][\w-]*(?:\/[\w.-]+)*\/?(?:\?[\w=&%-]*)?$/i

function appLink(path: string, label: string | null, key: string, onNavigate: () => void) {
  const clean = path.replace(/[.,;:!?]+$/, '')
  const base = clean.split('?')[0].replace(/\/$/, '') || '/'
  const to = ALIASES[base.toLowerCase()] ?? clean
  return (
    <Link key={key} to={to} onClick={onNavigate} className="font-semibold text-cobalt underline-offset-2 hover:underline">
      {label ?? PAGE_NAMES[ALIASES[base.toLowerCase()] ?? base] ?? clean}
    </Link>
  )
}

function inline(s: string, onNavigate: () => void): ReactNode[] {
  const out: ReactNode[] = []
  // Markdown links, bold, code, and bare in-app paths or emails, which become links too.
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`|(?<![\w/.@])(\/[a-z][\w-]*(?:\/[\w.-]+)*\/?(?:\?[\w=&%-]+)?)(?![\w])|\b([\w.+-]+@[\w-]+\.[\w.]+\w)/gi
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index))
    const key = `${m.index}`
    if (m[1]) {
      const href = m[2]
      const cls = 'font-semibold text-cobalt underline-offset-2 hover:underline'
      if (href.startsWith('/') && !href.startsWith('//')) {
        out.push(appLink(href, m[1], key, onNavigate))
      } else if (/^(https?:|mailto:)/.test(href)) {
        out.push(
          <a key={key} href={href} target="_blank" rel="noreferrer" className={cls}>
            {m[1]}
          </a>,
        )
      } else {
        out.push(m[1])
      }
    } else if (m[3]) {
      out.push(<strong key={key}>{m[3]}</strong>)
    } else if (m[4] && APP_PATH.test(m[4].trim())) {
      // A page written as code: show it as a link instead.
      out.push(appLink(m[4].trim(), null, key, onNavigate))
    } else if (m[5]) {
      out.push(appLink(m[5], null, key, onNavigate))
    } else if (m[6]) {
      out.push(
        <a key={key} href={`mailto:${m[6]}`} className="font-semibold text-cobalt underline-offset-2 hover:underline">
          {m[6]}
        </a>,
      )
    } else if (m[4]) {
      out.push(
        <code key={key} className="rounded bg-tile px-1 py-0.5 text-[13px]">
          {m[4]}
        </code>,
      )
    }
    last = m.index + m[0].length
  }
  if (last < s.length) out.push(s.slice(last))
  return out
}
