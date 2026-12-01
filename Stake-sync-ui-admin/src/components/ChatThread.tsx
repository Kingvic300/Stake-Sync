import { EyeOff, Flag, ImageIcon, Megaphone } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { cx } from '../lib/format'

export interface ThreadMessage {
  id: string
  at: string
  author: { name: string; handle: string } | null
  body: string
  image?: boolean
  announcement?: boolean
  /** Hidden from members (by a moderator, by reports, or removed). */
  hidden?: boolean | { at: string; reason: string | null } | null
  reports?: number
  kind?: string
}

const time = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/**
 * A challenge chat as admins see it: every message, including hidden ones (marked), oldest first.
 * `highlight` scrolls to and marks one message (the reported one). `actions` adds buttons per message.
 */
export function ChatThread({ messages, highlight, actions, className }: { messages: ThreadMessage[]; highlight?: string | null; actions?: (m: ThreadMessage) => ReactNode; className?: string }) {
  const marked = useRef<HTMLLIElement>(null)
  useEffect(() => {
    marked.current?.scrollIntoView({ block: 'center' })
  }, [highlight])
  if (!messages.length) return <p className="rounded-2xl bg-ground p-6 text-center text-slate">No messages.</p>
  return (
    <ol className={cx('space-y-1', className)}>
      {messages.map((m) => {
        const hidden = Boolean(m.hidden)
        const hit = m.id === highlight
        if (m.kind === 'joined')
          return (
            <li key={m.id} className="py-1 text-center text-xs text-slate">
              {m.author?.name ?? 'Someone'} joined · {time(m.at)}
            </li>
          )
        return (
          <li key={m.id} ref={hit ? marked : undefined} className={cx('rounded-2xl px-3.5 py-2.5', hit ? 'bg-gold-soft ring-2 ring-gold' : hidden ? 'bg-ground' : 'hover:bg-ground')}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold">{m.author ? m.author.name : 'Deleted account'}</span>
              {m.author && <span className="text-slate">@{m.author.handle}</span>}
              <span className="text-slate">· {time(m.at)}</span>
              {m.announcement && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-cobalt-deep">
                  <Megaphone size={12} /> Announcement
                </span>
              )}
              {hit && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-gold-ink">
                  <Flag size={12} /> Reported message
                </span>
              )}
              {!hit && (m.reports ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-gold-ink">
                  <Flag size={12} /> {m.reports} {m.reports === 1 ? 'report' : 'reports'}
                </span>
              )}
              {hidden && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-miss">
                  <EyeOff size={12} /> Hidden{typeof m.hidden === 'object' && m.hidden?.reason ? `: ${m.hidden.reason}` : ''}
                </span>
              )}
              {actions && <span className="ml-auto">{actions(m)}</span>}
            </div>
            <p className={cx('mt-0.5 text-[15px] whitespace-pre-wrap break-words', hidden && 'text-slate line-through decoration-slate/40')}>
              {m.body || (m.image ? '' : '(empty)')}
              {m.image && (
                <span className="ml-1 inline-flex items-center gap-1 text-sm text-slate">
                  <ImageIcon size={14} /> Photo
                </span>
              )}
            </p>
          </li>
        )
      })}
    </ol>
  )
}
