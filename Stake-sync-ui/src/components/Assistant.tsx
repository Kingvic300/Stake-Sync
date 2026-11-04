import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { api, ApiError, apiEnabled } from '../lib/api'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useGSAP } from '../lib/gsap'

interface Msg {
  role: 'user' | 'assistant'
  content: string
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
  useEffect(() => {
    void checkEnabled().then(setOn)
  }, [])
  if (!on) return null
  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask the Stake-Sync assistant"
          className={cx(
            'fixed right-4 z-[60] inline-flex h-14 items-center gap-2 rounded-full bg-ink pr-5 pl-4 font-semibold text-white shadow-(--shadow-sheet) transition-transform hover:-translate-y-0.5 focus-visible:-translate-y-0.5 sm:right-6',
            barred ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] lg:bottom-6' : raised ? 'bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6' : 'bottom-4 sm:bottom-6',
          )}
        >
          <Sparkles size={20} className="text-gold" />
          <span className="hidden sm:inline">Ask Stake-Sync</span>
        </button>
      )}
      {open && <Panel onClose={() => setOpen(false)} />}
    </>
  )
}

function Panel({ onClose }: { onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(load)
  const [text, setText] = useState('')
  const [thinking, setThinking] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const { pathname } = useLocation()

  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from(root.current, { y: 24, scale: 0.96, autoAlpha: 0, duration: 0.3, ease: 'power3.out', transformOrigin: 'bottom right' })
    },
    { scope: root },
  )

  useEffect(() => {
    input.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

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
      const r = await api<{ answer: string }>('/assistant/chat', { method: 'POST', body: { messages: history.slice(-20), page: pathname } })
      setMsgs([...history, { role: 'assistant', content: r.answer || 'Sorry, I don’t have an answer for that. Email stakesync2@gmail.com and the team will help.' }])
    } catch (e) {
      setFailed(e instanceof ApiError ? e.message : 'The assistant couldn’t answer just now. Please try again.')
    } finally {
      setThinking(false)
    }
  }

  function send(q: string) {
    const content = q.trim().slice(0, 2000)
    if (!content || thinking) return
    const next = [...msgs, { role: 'user' as const, content }]
    setMsgs(next)
    setText('')
    void ask(next)
  }

  return (
    <div
      ref={root}
      role="dialog"
      aria-label="Stake-Sync assistant"
      className="fixed inset-0 z-[80] flex flex-col bg-surface sm:inset-auto sm:right-6 sm:bottom-6 sm:h-[min(40rem,calc(100dvh-6rem))] sm:w-[26rem] sm:overflow-hidden sm:rounded-3xl sm:shadow-(--shadow-sheet) sm:ring-1 sm:ring-line"
    >
      <header className="flex items-center gap-3 bg-ink px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-4 text-white">
        <span className="grid size-9 place-items-center rounded-full bg-white/10">
          <Sparkles size={18} className="text-gold" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Stake-Sync assistant</p>
          <p className="text-sm text-white/60">Ask anything about how Stake-Sync works</p>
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
            className="grid size-9 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw size={17} />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
          <X size={19} />
        </button>
      </header>

      <div ref={list} className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
        <Bubble role="assistant">
          Hi! I know Stake-Sync inside out: challenges, stakes, verification, connecting accounts, adding money and more. What can I help with?
        </Bubble>
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2 pl-1">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="rounded-full bg-cobalt-soft px-3.5 py-2 text-left text-sm font-semibold text-cobalt-deep hover:bg-cobalt hover:text-white">
                {s}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <Bubble key={i} role={m.role}>
            {m.role === 'assistant' ? <Markdown text={m.content} onNavigate={() => window.matchMedia('(max-width: 639px)').matches && onClose()} /> : m.content}
          </Bubble>
        ))}
        {thinking && (
          <div className="flex items-center gap-1.5 pl-2" aria-label="The assistant is writing">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-2 animate-bounce rounded-full bg-slate/50" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
          </div>
        )}
        {failed && (
          <div className="rounded-2xl bg-miss-soft p-4 text-[15px]">
            <p>{failed}</p>
            <button type="button" onClick={() => void ask(msgs)} className="mt-2 font-semibold text-miss hover:underline">
              Try again
            </button>
          </div>
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault()
          send(text)
        }}
      >
        <textarea
          ref={input}
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send(text)
            }
          }}
          placeholder="Ask a question…"
          aria-label="Your question"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl bg-ground px-4 py-2.5 text-[15px] focus:ring-2 focus:ring-cobalt focus:outline-none"
        />
        <button
          type="submit"
          disabled={!text.trim() || thinking}
          aria-label="Send"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-cobalt text-white transition-opacity disabled:opacity-40"
        >
          <ArrowUp size={20} />
        </button>
      </form>
    </div>
  )
}

function Bubble({ role, children }: { role: Msg['role']; children: ReactNode }) {
  return (
    <div className={cx('flex', role === 'user' && 'justify-end')}>
      <div
        className={cx(
          'max-w-[88%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed break-words',
          role === 'user' ? 'rounded-br-md bg-cobalt text-white whitespace-pre-wrap' : 'rounded-bl-md bg-ground',
        )}
      >
        {children}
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

function inline(s: string, onNavigate: () => void): ReactNode[] {
  const out: ReactNode[] = []
  const re = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index))
    const key = `${m.index}`
    if (m[1]) {
      const href = m[2]
      const cls = 'font-semibold text-cobalt underline-offset-2 hover:underline'
      if (href.startsWith('/') && !href.startsWith('//')) {
        out.push(
          <Link key={key} to={href} onClick={onNavigate} className={cls}>
            {m[1]}
          </Link>,
        )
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
