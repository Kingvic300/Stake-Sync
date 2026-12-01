import { ArrowLeft, Send } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Person } from '../data/types'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { shortWhen, useOrgMessageEvents, type OrgMessage, type OrgThread, type ThreadPage } from '../lib/orgMessages'
import { useToast } from '../toast/context'
import { RetryPanel } from './RetryPanel'
import { Bone } from './Skeleton'
import { Avatar } from './ui'

const MAX_LENGTH = 2000

/** Where a first message goes when there's no conversation yet. */
export type NewConversation = { kind: 'member'; slug: string; handle: string } | { kind: 'team'; slug: string }

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
function dayLabel(iso: string) {
  const d = new Date(iso)
  if (d.toDateString() === new Date().toDateString()) return 'Today'
  if (d.toDateString() === new Date(Date.now() - 86_400_000).toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}
const byTime = (ms: OrgMessage[]) => [...ms].sort((a, b) => a.at.localeCompare(b.at))

/**
 * One conversation between an organization's team and a member: the messages, live as they come,
 * and a box to write. With `threadId` null it starts a new conversation from `start`.
 */
export function OrgConversation({
  threadId,
  start,
  title,
  subtitle,
  avatar,
  back,
  intro,
  onSent,
}: {
  threadId: string | null
  start?: NewConversation
  title: string
  subtitle?: ReactNode
  avatar: Person
  /** Link back to the list, shown on small screens. */
  back?: string
  /** Shown above an empty conversation. */
  intro?: ReactNode
  /** After a send: the conversation it went into (new or existing). */
  onSent?: (thread: OrgThread) => void
}) {
  const toast = useToast()
  const [page, setPage] = useState<ThreadPage | null>(null)
  const [messages, setMessages] = useState<OrgMessage[]>([])
  const [failed, setFailed] = useState(false)
  const [tick, setTick] = useState(0)
  const [olderBusy, setOlderBusy] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const stick = useRef(true)

  // Mounted once per conversation (callers key it by thread), so there's nothing to reset here.
  useEffect(() => {
    if (!threadId) return
    const ctrl = new AbortController()
    api<ThreadPage>(`/messages/threads/${threadId}`, { signal: ctrl.signal })
      .then((p) => {
        setPage(p)
        setMessages(p.messages)
      })
      .catch((e) => {
        if (!ctrl.signal.aborted) setFailed(!(e instanceof DOMException))
      })
    return () => ctrl.abort()
  }, [threadId, tick])

  useOrgMessageEvents((e) => {
    if (!threadId || e.threadId !== threadId) return
    setMessages((ms) => (ms.some((m) => m.id === e.message.id) ? ms : byTime([...ms, e.message])))
    // Seen while open: tell the server it's read.
    if (!e.message.mine) void api(`/messages/threads/${threadId}`).catch(() => {})
  })

  // Follow new messages to the bottom unless the person scrolled up to read older ones.
  useLayoutEffect(() => {
    const el = box.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [messages])

  async function older() {
    if (!threadId || !messages.length) return
    setOlderBusy(true)
    const el = box.current
    const from = el ? el.scrollHeight - el.scrollTop : 0
    try {
      const p = await api<ThreadPage>(`/messages/threads/${threadId}?before=${encodeURIComponent(messages[0].at)}`)
      stick.current = false
      setMessages((ms) => byTime([...p.messages.filter((m) => !ms.some((x) => x.id === m.id)), ...ms]))
      setPage((cur) => cur && { ...cur, more: p.more })
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - from
      })
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t load older messages', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setOlderBusy(false)
    }
  }

  async function send(e?: FormEvent) {
    e?.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const path = threadId ? `/messages/threads/${threadId}` : start?.kind === 'member' ? `/orgs/${encodeURIComponent(start.slug)}/messages` : `/orgs/${encodeURIComponent(start?.slug ?? '')}/messages/team`
      const r = await api<{ thread: OrgThread; message: OrgMessage }>(path, { method: 'POST', body: start?.kind === 'member' && !threadId ? { handle: start.handle, body } : { body } })
      setText('')
      stick.current = true
      setMessages((ms) => (ms.some((m) => m.id === r.message.id) ? ms : byTime([...ms, r.message])))
      onSent?.(r.thread)
    } catch (err) {
      toast({ tone: 'error', title: 'Message not sent', body: err instanceof ApiError ? err.message : 'Check your connection and try again.', inbox: false })
    } finally {
      setSending(false)
    }
  }

  const loading = !!threadId && !page && !failed
  const closed = page ? !page.open : false
  const side = page?.side ?? (start?.kind === 'team' ? 'member' : 'team')

  return (
    <section className="flex h-[min(78dvh,720px)] flex-col overflow-hidden rounded-3xl bg-surface">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-6">
        {back && (
          <Link to={back} aria-label="Back to all messages" className="-ml-1 grid size-9 place-items-center rounded-full text-slate hover:bg-ground hover:text-ink lg:hidden">
            <ArrowLeft size={18} />
          </Link>
        )}
        <Avatar person={avatar} size={38} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{title}</span>
          {subtitle && <span className="block truncate text-sm text-slate">{subtitle}</span>}
        </span>
      </header>

      <div
        ref={box}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
        }}
        className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-6"
        aria-live="polite"
      >
        {failed ? (
          <RetryPanel
            onRetry={() => {
              setFailed(false)
              setTick((n) => n + 1)
            }}
          />
        ) : loading ? (
          <div className="space-y-3">
            <Bone className="h-12 w-2/3" />
            <Bone className="ml-auto h-12 w-1/2" />
            <Bone className="h-16 w-3/5" />
          </div>
        ) : (
          <>
            {page?.more && (
              <div className="mb-4 text-center">
                <button type="button" onClick={() => void older()} disabled={olderBusy} className="rounded-full px-3 py-1.5 text-sm font-semibold text-cobalt hover:bg-ground disabled:opacity-60">
                  {olderBusy ? 'Loading…' : 'Show older messages'}
                </button>
              </div>
            )}
            {!messages.length && intro && <div className="mx-auto max-w-md py-10 text-center text-[15px] text-slate">{intro}</div>}
            <ol className="space-y-1.5">
              {messages.map((m, i) => {
                const prev = messages[i - 1]
                const newDay = !prev || new Date(prev.at).toDateString() !== new Date(m.at).toDateString()
                // Name the writer when it isn't you: a member sees who on the team answered, the team sees each other.
                const showName = !m.mine && (!prev || prev.mine || prev.author?.handle !== m.author?.handle || newDay) && m.author
                return (
                  <li key={m.id}>
                    {newDay && <p className="my-4 text-center text-xs font-semibold text-slate">{dayLabel(m.at)}</p>}
                    <div className={cx('flex flex-col', m.mine ? 'items-end' : 'items-start')}>
                      {showName && (
                        <span className="mb-0.5 px-1 text-xs font-semibold text-slate">
                          {m.author!.name}
                          {side === 'team' && m.fromTeam && ' (team)'}
                        </span>
                      )}
                      <div
                        className={cx(
                          'max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] break-words whitespace-pre-wrap sm:max-w-[70%]',
                          m.mine ? 'bg-cobalt text-white' : 'bg-ground text-ink',
                        )}
                      >
                        {m.body}
                      </div>
                      <span className="mt-0.5 px-1 text-[11px] text-slate tabular">{timeOf(m.at)}</span>
                    </div>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </div>

      {closed ? (
        <p className="border-t border-line px-4 py-4 text-center text-sm text-slate sm:px-6">
          {side === 'team' ? 'This person has left the organization, so the conversation is closed.' : 'You’re no longer a member of this organization, so you can’t reply.'}
        </p>
      ) : (
        <form onSubmit={(e) => void send(e)} className="flex items-end gap-2 border-t border-line p-3 sm:px-5">
          <label className="flex-1">
            <span className="sr-only">Message</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_LENGTH))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void send()
                }
              }}
              rows={1}
              placeholder="Write a message"
              disabled={loading || failed}
              className="max-h-40 min-h-11 w-full resize-none rounded-2xl bg-ground px-4 py-2.5 text-[15px] [field-sizing:content] placeholder:text-slate focus:ring-2 focus:ring-cobalt focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={!text.trim() || sending || loading || failed}
            aria-label="Send"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-cobalt text-white transition-opacity disabled:opacity-40"
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </section>
  )
}

/** The list of conversations beside the open one. */
export function ThreadList({
  threads,
  activeId,
  hrefFor,
  nameOf,
  avatarOf,
  empty,
}: {
  threads: OrgThread[]
  activeId?: string
  hrefFor: (t: OrgThread) => string
  nameOf: (t: OrgThread) => string
  avatarOf: (t: OrgThread) => Person
  empty: ReactNode
}) {
  if (!threads.length) return <div className="rounded-3xl bg-surface px-6 py-10 text-center text-[15px] text-slate">{empty}</div>
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
      {threads.map((t) => (
        <li key={t.id}>
          <Link
            to={hrefFor(t)}
            aria-current={t.id === activeId ? 'page' : undefined}
            className={cx('flex items-center gap-3 px-4 py-3.5 transition-colors sm:px-5', t.id === activeId ? 'bg-cobalt-soft' : 'hover:bg-ground')}
          >
            <Avatar person={avatarOf(t)} size={40} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cx('truncate', t.unread ? 'font-bold' : 'font-semibold')}>{nameOf(t)}</span>
                <span className="shrink-0 text-xs text-slate tabular">{shortWhen(t.last.at)}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className={cx('min-w-0 flex-1 truncate text-sm', t.unread ? 'text-ink' : 'text-slate')}>{t.last.body}</span>
                {t.unread && <span className="size-2.5 shrink-0 rounded-full bg-cobalt" aria-label="Unread" />}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
