import { Check, ChevronRight, Copy, CornerDownRight, Flag, ImageOff, ImagePlus, Megaphone, MessageCircle, MessageCircleOff, MoreHorizontal, Pencil, Pin, Search, Send, SmilePlus, Trash2, Users, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { io, type Socket } from 'socket.io-client'
import { personOf, useAuth } from '../auth/context'
import type { ChatMessage, Person } from '../data/types'
import { api, ApiError, BASE } from '../lib/api'
import { cx } from '../lib/format'
import { useApiData } from '../lib/useApiData'
import { useToast } from '../toast/context'
import { RetryPanel } from './RetryPanel'
import { Sheet } from './Sheet'
import { PanelSkeleton } from './Skeleton'
import { Avatar, Button } from './ui'

/** `localImage`: the picked file's preview, shown while the upload is on its way. */
type Message = ChatMessage & { edited?: boolean; localImage?: string }
type Reaction = NonNullable<ChatMessage['reactions']>[number]
type Member = Person & { host?: boolean }
type Photo = { file: File; url: string; w: number; h: number }

const EMOJIS = ['🔥', '👏', '💪', '🎉', '❤️', '😂']
// Edits are allowed for 30 minutes after posting (the server enforces the same window).
const EDIT_WINDOW_MS = 30 * 60_000
const MAX_LENGTH = 2000
const REASONS = ['Spam or scam', 'Harassment', 'Encouraging cheating', 'Off topic', 'Inappropriate', 'Other'] as const
/** Photos only: no videos or documents. The server checks the same. */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
const PHOTO_MAX_BYTES = 10 * 1024 * 1024
/** An @mention being typed, right before the cursor. Handles are 3 to 20 letters, digits or underscores. */
const MENTION_AT_CURSOR = /(?:^|\s)@([a-z0-9_]{0,20})$/i

const byTime = (ms: Message[]) => [...ms].sort((a, b) => a.at.localeCompare(b.at))
const dayKey = (iso: string) => new Date(iso).toDateString()
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
/** Phones and tablets: no hover, so a tap on a message opens its actions instead. */
const isTouch = () => typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches
const errorText = (err: unknown) => (err instanceof ApiError ? err.message : 'Please try again.')

function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86_400_000)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
}

/** Keeps your own "mine" flags when the server broadcasts counts without them. */
function mergeReactions(prev: Reaction[] | undefined, next: { emoji: string; count: number }[]): Reaction[] {
  return next.map((r) => ({ ...r, mine: prev?.find((p) => p.emoji === r.emoji)?.mine }))
}

/** How long a "typing" ping lasts, and how often one is sent while someone keeps typing. */
const TYPING_SHOWN_MS = 4500
const TYPING_EVERY_MS = 2500

/**
 * Live connection to a challenge's chat room. Messages from others arrive without a refresh, and
 * so does who's typing right now.
 */
function useLiveChat(challengeId: string, enabled: boolean, set: (fn: (ms: Message[]) => Message[]) => void, onSettings?: () => void) {
  const { session } = useAuth()
  const token = session?.accessToken
  const me = session?.username
  const setRef = useRef(set)
  const settingsRef = useRef(onSettings)
  const socketRef = useRef<Socket | null>(null)
  // The room's id, from the server's answer to "subscribe"; typing pings are addressed to it.
  const roomRef = useRef<string | null>(null)
  const lastPing = useRef(0)
  const [typers, setTypers] = useState<Record<string, { person: Person; until: number }>>({})
  useEffect(() => {
    setRef.current = set
    settingsRef.current = onSettings
  })
  useEffect(() => {
    if (!enabled || !token || !BASE) return
    let socket: Socket
    try {
      socket = io(`${new URL(BASE).origin}/live`, { auth: { token }, transports: ['websocket'] })
    } catch {
      return
    }
    socketRef.current = socket
    const apply = (fn: (ms: Message[]) => Message[]) => setRef.current(fn)
    const stopTyping = (handle: string) => setTypers((t) => (t[handle] ? Object.fromEntries(Object.entries(t).filter(([k]) => k !== handle)) : t))
    socket.on('connect', () => socket.emit('subscribe', { challengeId }, (ack?: { ok: boolean; id?: string }) => (roomRef.current = ack?.id ?? null)))
    socket.on('typing', ({ person }: { person: Person }) => {
      if (!person?.handle || person.handle === me) return
      setTypers((t) => ({ ...t, [person.handle]: { person, until: Date.now() + TYPING_SHOWN_MS } }))
    })
    socket.on('message', (m: Message) => {
      stopTyping(m.person.handle)
      apply((ms) => (ms.some((x) => x.id === m.id) ? ms : byTime([...ms, { ...m, reactions: [] }])))
    })
    socket.on('message_updated', (m: Message) => apply((ms) => ms.map((x) => (x.id === m.id ? { ...x, body: m.body, pinned: m.pinned, edited: m.edited } : x))))
    // The host switched chat off (or on): reload the challenge so the page follows.
    socket.on('chat_settings', () => settingsRef.current?.())
    socket.on('message_removed', ({ id }: { id: string }) => apply((ms) => ms.filter((x) => x.id !== id)))
    socket.on('reaction', ({ id, reactions }: { id: string; reactions: { emoji: string; count: number }[] }) =>
      apply((ms) => ms.map((x) => (x.id === id ? { ...x, reactions: mergeReactions(x.reactions, reactions) } : x))),
    )
    return () => {
      socket.emit('unsubscribe', { challengeId })
      socket.disconnect()
      socketRef.current = null
      roomRef.current = null
    }
  }, [challengeId, enabled, token, me])

  // Drop people whose last ping has run out.
  const anyone = Object.keys(typers).length > 0
  useEffect(() => {
    if (!anyone) return
    const t = window.setInterval(() => {
      const now = Date.now()
      setTypers((ts) => (Object.values(ts).some((x) => x.until <= now) ? Object.fromEntries(Object.entries(ts).filter(([, x]) => x.until > now)) : ts))
    }, 1000)
    return () => window.clearInterval(t)
  }, [anyone])

  /** Call on every keystroke; it sends at most one ping every few seconds. */
  function pingTyping() {
    const now = Date.now()
    if (!roomRef.current || now - lastPing.current < TYPING_EVERY_MS) return
    lastPing.current = now
    socketRef.current?.emit('typing', { id: roomRef.current })
  }

  return { typing: Object.values(typers).map((x) => x.person), pingTyping }
}

function typingLabel(people: Person[]) {
  const first = (p: Person) => p.name.split(' ')[0]
  if (people.length === 1) return `${first(people[0])} is typing`
  if (people.length === 2) return `${first(people[0])} and ${first(people[1])} are typing`
  return 'Several people are typing'
}

/** The challenge chat: live, threaded replies, reactions, photos, @mentions, edits, reports, and older messages on demand. */
export function ChallengeChat({
  id,
  joined,
  canModerate,
  onTurnOff,
  onSettingsChanged,
}: {
  id: string
  joined: boolean
  canModerate?: boolean
  /** Hosts only: switch the chat off from its header. */
  onTurnOff?: () => void
  onSettingsChanged?: () => void
}) {
  const { session } = useAuth()
  const me = session?.username
  const toast = useToast()
  const src = useApiData<{ items: Message[]; hasMore: boolean }>(joined ? `/challenges/${encodeURIComponent(id)}/messages` : null)
  const roster = useApiData<Member[]>(joined ? `/challenges/${encodeURIComponent(id)}/chat/members` : null)
  const members = roster.data ?? []
  const [loadingOlder, setLoadingOlder] = useState(false)
  const messages = byTime(src.data?.items ?? [])
  const hasMore = src.data?.hasMore ?? false
  const setMessages = (fn: (ms: Message[]) => Message[]) => src.setData((prev) => (prev ? { ...prev, items: fn(prev.items) } : prev))

  const { typing, pingTyping } = useLiveChat(id, joined, setMessages, onSettingsChanged)

  const [draft, setDraft] = useState('')
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const [menu, setMenu] = useState<string | null>(null)
  const [picker, setPicker] = useState<string | null>(null)
  const [reporting, setReporting] = useState<Message | null>(null)
  const [showMembers, setShowMembers] = useState(false)
  const [viewing, setViewing] = useState<Message | null>(null)
  const [actionsFor, setActionsFor] = useState<Message | null>(null)
  // The message whose actions show. They stay for a moment after the pointer leaves, so they can be reached and clicked.
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const hideTimer = useRef<number | null>(null)
  const hoverOn = (id: string) => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = null
    setHoveredId(id)
  }
  const hoverOff = () => {
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setHoveredId(null), 1900)
  }
  useEffect(() => () => { if (hideTimer.current !== null) window.clearTimeout(hideTimer.current) }, [])
  // The @mention being typed: where its "@" sits in the draft, and the letters after it.
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const atBottom = useRef(true)
  const [unseen, setUnseen] = useState(0)
  // The edit window closes on its own; re-check twice a minute.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const lastCount = useRef(0)

  // Stay pinned to the newest message unless you've scrolled up to read; then show a "new" pill.
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const grew = messages.length > lastCount.current
    const first = lastCount.current === 0
    lastCount.current = messages.length
    if (!grew) return
    if (first || atBottom.current) el.scrollTop = el.scrollHeight
    else setUnseen((n) => n + 1)
  }, [messages.length])

  function onScroll() {
    const el = box.current
    if (!el) return
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
    if (atBottom.current && unseen) setUnseen(0)
  }

  function toBottom() {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' })
    setUnseen(0)
  }

  async function loadOlder() {
    const oldest = messages[0]
    if (!oldest || loadingOlder) return
    setLoadingOlder(true)
    const el = box.current
    const before = el ? el.scrollHeight - el.scrollTop : 0
    try {
      const r = await api<{ items: Message[]; hasMore: boolean }>(`/challenges/${encodeURIComponent(id)}/messages?before=${encodeURIComponent(oldest.at)}`)
      src.setData((prev) => (prev ? { items: [...r.items.filter((m) => !prev.items.some((y) => y.id === m.id)), ...prev.items], hasMore: r.hasMore } : prev))
      // Keep your place instead of jumping to the top.
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - before
      })
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t load older messages', body: errorText(err), inbox: false })
    } finally {
      setLoadingOlder(false)
    }
  }

  function react(messageId: string, emoji: string) {
    setPicker(null)
    // Instant, then corrected from the server's count.
    setMessages((ms) =>
      ms.map((m) => {
        if (m.id !== messageId) return m
        const rs = m.reactions ?? []
        const r = rs.find((x) => x.emoji === emoji)
        if (!r) return { ...m, reactions: [...rs, { emoji, count: 1, mine: true }] }
        return { ...m, reactions: rs.map((x) => (x.emoji === emoji ? { ...x, count: x.count + (x.mine ? -1 : 1), mine: !x.mine } : x)).filter((x) => x.count > 0) }
      }),
    )
    void api<Reaction[]>(`/messages/${messageId}/reactions`, { method: 'POST', body: { emoji } })
      .then((reactions) => setMessages((ms) => ms.map((m) => (m.id === messageId ? { ...m, reactions } : m))))
      .catch((err) => {
        src.refresh()
        toast({ tone: 'error', title: 'Reaction didn’t save', body: errorText(err), inbox: false })
      })
  }

  function pickPhoto(f: File | undefined) {
    if (!f) return
    // Some browsers leave HEIC photos untyped; go by the extension then.
    const type = f.type || (/\.(heic|heif)$/i.test(f.name) ? 'image/heic' : '')
    if (!PHOTO_TYPES.includes(type)) return toast({ tone: 'error', title: 'Only photos can be shared', body: 'Use a JPEG, PNG, WebP or HEIC image. Videos and documents can’t be sent in the chat.', inbox: false })
    if (f.size > PHOTO_MAX_BYTES) return toast({ tone: 'error', title: 'That photo is over 10 MB', body: 'Try a smaller one, or a screenshot of it.', inbox: false })
    const file = f.type ? f : new File([f], f.name, { type })
    if (photo) URL.revokeObjectURL(photo.url)
    const next: Photo = { file, url: URL.createObjectURL(file), w: 4, h: 3 }
    setPhoto(next)
    // Measure it so the message holds the right space while it uploads.
    const img = new Image()
    img.onload = () => setPhoto((p) => (p?.url === next.url ? { ...p, w: img.naturalWidth, h: img.naturalHeight } : p))
    img.src = next.url
    input.current?.focus()
  }

  function clearPhoto() {
    if (photo) URL.revokeObjectURL(photo.url)
    setPhoto(null)
  }

  function send(e: FormEvent) {
    e.preventDefault()
    const body = draft.trim()
    if ((!body && !photo) || body.length > MAX_LENGTH) return
    if (editing) return void (body && saveEdit(editing, body))
    const tempId = `pending-${Date.now()}`
    const parent = replyTo
    const sending = photo
    atBottom.current = true
    setMessages((ms) => [
      ...ms,
      { id: tempId, person: personOf(session), at: new Date().toISOString(), body, replyTo: parent?.id, reactions: [], ...(sending && { image: { w: sending.w, h: sending.h }, localImage: sending.url }) },
    ])
    setDraft('')
    setMention(null)
    setReplyTo(null)
    setPhoto(null)
    let request: Promise<Message>
    if (sending) {
      const form = new FormData()
      form.append('file', sending.file)
      if (body) form.append('body', body)
      if (parent) form.append('replyTo', parent.id)
      request = api<Message>(`/challenges/${encodeURIComponent(id)}/messages/photo`, { method: 'POST', body: form })
    } else {
      request = api<Message>(`/challenges/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { body, replyTo: parent?.id } })
    }
    request
      // The live echo of our own message may arrive first; keep one copy.
      .then((saved) => {
        setMessages((ms) => (ms.some((m) => m.id === saved.id) ? ms.filter((m) => m.id !== tempId) : ms.map((m) => (m.id === tempId ? saved : m))))
        if (sending) URL.revokeObjectURL(sending.url)
      })
      .catch((err) => {
        setMessages((ms) => ms.filter((m) => m.id !== tempId))
        setDraft(body)
        setReplyTo(parent)
        setPhoto(sending)
        toast({ tone: 'error', title: 'Message not sent', body: errorText(err), inbox: false })
      })
  }

  async function saveEdit(m: Message, body: string) {
    const before = m.body
    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, body, edited: true } : x)))
    setEditing(null)
    setDraft('')
    try {
      await api(`/messages/${m.id}`, { method: 'PATCH', body: { body } })
    } catch (err) {
      setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, body: before } : x)))
      toast({ tone: 'error', title: 'Edit not saved', body: errorText(err), inbox: false })
    }
  }

  /** "me" hides it only in this person's chat; "everyone" removes it for the whole chat (author or moderator). */
  async function remove(m: Message, scope: 'me' | 'everyone' = 'everyone') {
    setMenu(null)
    const snapshot = messages
    setMessages((ms) => ms.filter((x) => x.id !== m.id))
    try {
      await api(`/messages/${m.id}?scope=${scope}`, { method: 'DELETE' })
      toast({ title: scope === 'me' ? 'Deleted for you' : 'Deleted for everyone', inbox: false })
    } catch (err) {
      setMessages(() => snapshot)
      toast({ tone: 'error', title: 'Message not deleted', body: errorText(err), inbox: false })
    }
  }

  async function pin(m: Message) {
    setMenu(null)
    const pinned = !m.pinned
    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, pinned } : x)))
    try {
      await api(`/messages/${m.id}/pin`, { method: 'POST', body: { pinned } })
    } catch (err) {
      setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, pinned: !pinned } : x)))
      toast({ tone: 'error', title: pinned ? 'Couldn’t pin' : 'Couldn’t unpin', body: errorText(err), inbox: false })
    }
  }

  function startReply(m: Message) {
    setEditing(null)
    setReplyTo(m)
    input.current?.focus()
  }

  async function copyText(m: Message) {
    try {
      await navigator.clipboard.writeText(m.body)
      toast({ title: 'Copied', inbox: false })
    } catch {
      toast({ tone: 'error', title: 'Couldn’t copy that', inbox: false })
    }
  }

  function startEdit(m: Message) {
    setMenu(null)
    setReplyTo(null)
    clearPhoto()
    setEditing(m)
    setDraft(m.body)
    requestAnimationFrame(() => input.current?.focus())
  }

  /** Opens or updates the @ list from the text before the cursor. */
  function readMention(value: string, caret: number) {
    const match = value.slice(0, caret).match(MENTION_AT_CURSOR)
    if (!match) return setMention(null)
    const query = match[1].toLowerCase()
    setMention((m) => (m?.query === query ? m : { start: caret - match[1].length - 1, query }))
    setActive(0)
  }

  /** Swaps the half-typed @mention for the full handle and a space. */
  function insertMention(handle: string) {
    const el = input.current
    const start = mention?.start ?? draft.length
    const end = el?.selectionStart ?? draft.length
    const text = `@${handle} `
    const next = draft.slice(0, start) + text + draft.slice(end)
    setDraft(next)
    setMention(null)
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + text.length, start + text.length)
    })
  }

  /** From the member list: mention someone at the end of what you're writing. */
  function mentionFromList(handle: string) {
    setShowMembers(false)
    const next = `${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}@${handle} `
    setDraft(next)
    requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(next.length, next.length)
    })
  }

  if (!joined) return <p className="rounded-2xl bg-ground p-6 text-center text-[15px] text-slate">Join the challenge to read and post in the chat.</p>
  if (!src.data) return src.error ? <RetryPanel onRetry={src.refresh} /> : <PanelSkeleton rows={4} />

  const pinned = messages.filter((m) => m.pinned)
  const over = draft.length > MAX_LENGTH
  const handles = new Set(members.map((p) => p.handle.toLowerCase()))
  const options = mention
    ? members
        .filter((p) => p.handle && p.handle !== me && (p.handle.toLowerCase().startsWith(mention.query) || p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(mention.query))))
        .slice(0, 6)
    : []
  const mentionOpen = options.length > 0

  return (
    <div className="flex flex-col overflow-hidden rounded-3xl bg-surface">
      <div className="flex items-stretch border-b border-line">
        <ChatHeader members={members} me={me} loading={!roster.data && !roster.error} onOpen={() => setShowMembers(true)} />
        {onTurnOff && (
          <button
            type="button"
            onClick={onTurnOff}
            title="Turn off chat for everyone"
            className="flex shrink-0 items-center gap-1.5 border-l border-line px-4 text-sm font-semibold text-slate transition-colors hover:bg-ground hover:text-ink"
          >
            <MessageCircleOff size={16} /> <span className="hidden sm:inline">Turn off</span>
            <span className="sr-only sm:hidden">Turn off chat</span>
          </button>
        )}
      </div>

      {pinned.length > 0 && (
        <div className="space-y-2 border-b border-line px-4 py-3">
          {pinned.slice(-2).map((m) => (
            <div key={m.id} className="flex gap-3 rounded-2xl bg-gold-soft px-4 py-2.5">
              <Pin size={15} className="mt-1 shrink-0 text-gold-ink" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gold-ink">
                  {m.announcement ? (
                    <>
                      <Megaphone size={13} /> Announcement
                    </>
                  ) : (
                    'Pinned'
                  )}{' '}
                  · {m.person.name}
                </div>
                <p className="mt-0.5 line-clamp-2 text-[15px]">{m.body || 'Photo'}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="relative">
        <div ref={box} onScroll={onScroll} className="h-[min(65dvh,560px)] overflow-y-auto overscroll-contain px-2.5 py-4 sm:px-5" aria-live="polite">
          <div className="flex min-h-full flex-col justify-end">
            {hasMore && (
              <div className="mb-4 text-center">
                <Button size="sm" variant="secondary" busy={loadingOlder} onClick={() => void loadOlder()}>
                  Load older messages
                </Button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="m-auto flex max-w-xs flex-col items-center py-12 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-cobalt-soft text-cobalt-deep">
                  <MessageCircle size={22} />
                </span>
                <p className="mt-3 font-semibold">No messages yet</p>
                <p className="mt-1 text-[15px] text-slate">Say hello and share your plan for day one.</p>
              </div>
            )}
            <ul>
              {messages.map((m, i) => {
                const prev = messages[i - 1]
                const newDay = !prev || dayKey(prev.at) !== dayKey(m.at)
                // Consecutive messages from one person within five minutes read as one block.
                const grouped = Boolean(!newDay && prev && prev.kind !== 'joined' && prev.person.handle === m.person.handle && new Date(m.at).getTime() - new Date(prev.at).getTime() < 5 * 60_000 && !m.replyTo)
                const parent = m.replyTo ? messages.find((x) => x.id === m.replyTo) : null
                const mine = m.person.handle === me
                const pending = m.id.startsWith('pending-')
                const canEdit = mine && !pending && now - new Date(m.at).getTime() < EDIT_WINDOW_MS
                const open = menu === m.id || picker === m.id
                if (m.kind === 'joined')
                  return (
                    <li key={m.id} className="mt-4 first:mt-0">
                      {newDay && (
                        <div className="my-4 flex justify-center">
                          <span className="rounded-full bg-ground px-3 py-1 text-xs font-semibold text-slate">{dayLabel(m.at)}</span>
                        </div>
                      )}
                      <div className="flex justify-center">
                        <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-cobalt-soft py-1 pr-3 pl-1 text-sm text-cobalt-deep">
                          <Avatar person={m.person} size={22} />
                          <span className="truncate">
                            <span className="font-semibold">{mine ? 'You' : m.person.name}</span> joined the challenge · {timeOf(m.at)}
                          </span>
                        </span>
                      </div>
                    </li>
                  )
                return (
                  <li key={m.id} className={grouped ? 'mt-0.5' : 'mt-4 first:mt-0'}>
                    {newDay && (
                      <div className="my-4 flex justify-center">
                        <span className="rounded-full bg-ground px-3 py-1 text-xs font-semibold text-slate">{dayLabel(m.at)}</span>
                      </div>
                    )}
                    <div className={cx('flex gap-2', mine && 'flex-row-reverse', pending && 'opacity-60')}>
                      {!mine && <div className="w-8 shrink-0">{!grouped && <Avatar person={m.person} size={32} />}</div>}
                      <div className={cx('flex min-w-0 max-w-[85%] flex-col sm:max-w-[70%]', mine ? 'items-end' : 'items-start')}>
                        {!grouped && (
                          <div className={cx('mb-1 flex items-baseline gap-2 px-1', mine && 'flex-row-reverse')}>
                            {!mine && <span className="text-sm font-semibold">{m.person.name}</span>}
                            {m.announcement && <span className="text-xs font-semibold text-gold-ink">Host</span>}
                            <time dateTime={m.at} className="text-xs text-slate">
                              {pending ? 'Sending…' : timeOf(m.at)}
                            </time>
                          </div>
                        )}
                        <div className="group relative max-w-full" onMouseEnter={() => hoverOn(m.id)} onMouseLeave={hoverOff}>
                          <div
                            title={new Date(m.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}
                            // On touch screens a tap (or a long press) opens the message's actions.
                            onClick={() => !pending && isTouch() && setActionsFor(m)}
                            onContextMenu={(e) => {
                              if (pending) return
                              e.preventDefault()
                              if (isTouch()) setActionsFor(m)
                              else {
                                setPicker(null)
                                setMenu(m.id)
                              }
                            }}
                            className={cx(
                              'max-w-full rounded-2xl',
                              m.announcement ? 'bg-gold-soft ring-1 ring-gold/40' : mine ? 'bg-cobalt text-white' : 'bg-ground',
                              !grouped && (mine ? 'rounded-tr-md' : 'rounded-tl-md'),
                              m.image ? 'p-1' : 'px-3.5 py-2',
                            )}
                          >
                            {parent && (
                              <div className={cx('mb-1.5 rounded-xl border-l-[3px] px-2.5 py-1 text-sm', mine && !m.announcement ? 'border-white/10 bg-white/10' : 'border-cobalt bg-surface', m.image && 'mx-0 mt-0')}>
                                <span className={cx('block font-semibold', mine && !m.announcement ? 'text-white' : 'text-cobalt-deep')}>{parent.person.handle === me ? 'You' : parent.person.name}</span>
                                <span className={cx('line-clamp-1', mine && !m.announcement ? 'text-white/70' : 'text-slate')}>{parent.body || 'Photo'}</span>
                              </div>
                            )}
                            {m.image && <ChatImage message={m} onOpen={() => setViewing(m)} />}
                            {(m.body || m.edited) && (
                              <p className={cx('text-[15px] break-words whitespace-pre-wrap', m.image && 'px-2.5 pt-1.5 pb-1')}>
                                <Body text={m.body} me={me} handles={handles} onBlue={mine && !m.announcement} />
                                {m.edited && <span className={cx('ml-1.5 text-xs', mine && !m.announcement ? 'text-white/70' : 'text-slate')}>(edited)</span>}
                              </p>
                            )}
                          </div>

                          {!pending && (
                            <div
                              className={cx(
                                'absolute -top-4 z-[1] flex items-center gap-0.5 rounded-full bg-surface p-0.5 shadow-sm ring-1 ring-line sm:top-1/2 sm:-translate-y-1/2',
                                mine ? 'left-1 sm:left-auto sm:right-full sm:mr-1.5' : 'right-1 sm:right-auto sm:left-full sm:ml-1.5',
                                open || hoveredId === m.id ? 'visible' : 'invisible group-focus-within:visible',
                                '[@media(hover:none)]:hidden',
                              )}
                            >
                              <IconButton label="React" onClick={() => setPicker(picker === m.id ? null : m.id)}>
                                <SmilePlus size={16} />
                              </IconButton>
                              <IconButton label="Reply" onClick={() => startReply(m)}>
                                <CornerDownRight size={16} />
                              </IconButton>
                              <IconButton label="More" onClick={() => setMenu(menu === m.id ? null : m.id)}>
                                <MoreHorizontal size={16} />
                              </IconButton>
                              {picker === m.id && (
                                <div className={cx('absolute top-full z-10 mt-1 flex gap-1 rounded-2xl bg-surface p-1.5 shadow-(--shadow-sheet)', mine ? 'left-0' : 'right-0')}>
                                  {EMOJIS.map((e) => (
                                    <button key={e} type="button" onClick={() => react(m.id, e)} className="grid size-8 place-items-center rounded-lg text-lg hover:bg-ground" aria-label={`React with ${e}`}>
                                      {e}
                                    </button>
                                  ))}
                                </div>
                              )}
                              {menu === m.id && (
                                <MenuPanel className={cx('absolute top-full z-10 mt-1 w-56 rounded-xl bg-surface p-1 shadow-(--shadow-sheet)', mine ? 'left-0' : 'right-0')}>
                                  <div className="flex gap-0.5 px-1 pb-1 pt-0.5">
                                    {EMOJIS.map((e) => (
                                      <button key={e} type="button" onClick={() => { setMenu(null); react(m.id, e) }} className="grid size-8 place-items-center rounded-lg text-lg hover:bg-ground" aria-label={`React with ${e}`}>
                                        {e}
                                      </button>
                                    ))}
                                  </div>
                                  <MenuItem icon={<CornerDownRight size={15} />} onClick={() => { setMenu(null); startReply(m) }}>
                                    Reply
                                  </MenuItem>
                                  {m.body && (
                                    <MenuItem icon={<Copy size={15} />} onClick={() => { setMenu(null); void copyText(m) }}>
                                      Copy text
                                    </MenuItem>
                                  )}
                                  {canEdit && m.body && (
                                    <MenuItem icon={<Pencil size={15} />} onClick={() => startEdit(m)}>
                                      Edit
                                    </MenuItem>
                                  )}
                                  {canModerate && (
                                    <MenuItem icon={<Pin size={15} />} onClick={() => void pin(m)}>
                                      {m.pinned ? 'Unpin' : 'Pin'}
                                    </MenuItem>
                                  )}
                                  <MenuItem icon={<Trash2 size={15} />} danger onClick={() => void remove(m, 'me')}>
                                    Delete for me
                                  </MenuItem>
                                  {(mine || canModerate) && (
                                    <MenuItem icon={<Trash2 size={15} />} danger onClick={() => void remove(m, 'everyone')}>
                                      Delete for everyone
                                    </MenuItem>
                                  )}
                                  {!mine && (
                                    <MenuItem
                                      icon={<Flag size={15} />}
                                      onClick={() => {
                                        setMenu(null)
                                        setReporting(m)
                                      }}
                                    >
                                      Report
                                    </MenuItem>
                                  )}
                                </MenuPanel>
                              )}
                            </div>
                          )}
                        </div>
                        {(m.reactions?.length ?? 0) > 0 && (
                          <div className={cx('mt-1 flex flex-wrap gap-1', mine && 'justify-end')}>
                            {m.reactions!.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                onClick={() => react(m.id, r.emoji)}
                                aria-pressed={!!r.mine}
                                aria-label={`${r.emoji} ${r.count}`}
                                className={cx('inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-sm ring-1 sm:h-7 ring-inset transition-colors', r.mine ? 'bg-cobalt-soft ring-cobalt/40' : 'bg-surface ring-line hover:ring-slate')}
                              >
                                {r.emoji} <span className="tabular">{r.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
        {typing.length > 0 && (
          // Sits above the "new messages" pill when both show, so they never overlap on a phone.
          <div
            role="status"
            className={cx(
              'pointer-events-none absolute left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full bg-surface py-1.5 pr-3 pl-2 text-sm text-slate shadow-sm ring-1 ring-line sm:left-5 sm:max-w-[60%]',
              unseen > 0 ? 'bottom-14' : 'bottom-3',
            )}
          >
            <span className="flex shrink-0 -space-x-1.5">
              {typing.slice(0, 2).map((p) => (
                <span key={p.handle} className="rounded-full ring-2 ring-surface">
                  <Avatar person={p} size={20} />
                </span>
              ))}
            </span>
            <span className="truncate">{typingLabel(typing)}</span>
            <span className="flex gap-0.5" aria-hidden="true">
              {[0, 150, 300].map((d) => (
                <span key={d} className="size-1.5 animate-bounce rounded-full bg-slate/70" style={{ animationDelay: `${d}ms` }} />
              ))}
            </span>
          </div>
        )}
        {unseen > 0 && (
          <button type="button" onClick={toBottom} className="absolute right-3 bottom-3 rounded-full bg-ink px-4 py-1.5 text-sm font-semibold text-white shadow-(--shadow-sheet)">
            {unseen} new {unseen === 1 ? 'message' : 'messages'}
          </button>
        )}
      </div>

      <form onSubmit={send} className="border-t border-line p-3">
        {(replyTo || editing) && (
          <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border-l-[3px] border-cobalt bg-ground py-1.5 pr-1.5 pl-3 text-sm">
            <span className="min-w-0">
              <span className="block font-semibold text-cobalt-deep">{editing ? 'Editing your message' : `Replying to ${replyTo!.person.handle === me ? 'yourself' : replyTo!.person.name}`}</span>
              {replyTo && <span className="line-clamp-1 text-slate">{replyTo.body || 'Photo'}</span>}
            </span>
            <button
              type="button"
              aria-label="Cancel"
              onClick={() => {
                setReplyTo(null)
                if (editing) setDraft('')
                setEditing(null)
              }}
              className="grid size-8 shrink-0 place-items-center rounded-full text-slate hover:bg-surface hover:text-ink"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {photo && (
          <div className="mb-2 flex items-center gap-3 rounded-xl bg-ground p-1.5 pr-2">
            <PhotoThumb url={photo.url} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-semibold">{photo.file.name}</span>
              <span className="text-slate">{(photo.file.size / 1024 / 1024).toFixed(1)} MB · add a caption or just send</span>
            </span>
            <button type="button" aria-label="Remove photo" onClick={clearPhoto} className="grid size-8 shrink-0 place-items-center rounded-full text-slate hover:bg-surface hover:text-ink">
              <X size={16} />
            </button>
          </div>
        )}
        <div className="relative flex items-end gap-2">
          {mentionOpen && (
            <ul id="mention-list" role="listbox" aria-label="Mention someone" className="absolute right-12 bottom-full left-0 z-20 mb-2 max-h-64 overflow-y-auto rounded-2xl bg-surface p-1 shadow-(--shadow-sheet) sm:right-auto sm:w-80">
              {options.map((p, i) => (
                <li key={p.handle} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    // Keep the cursor in the message box.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertMention(p.handle)}
                    onMouseEnter={() => setActive(i)}
                    className={cx('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left', i === active && 'bg-ground')}
                  >
                    <Avatar person={p} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.name}</span>
                      <span className="block truncate text-xs text-slate">@{p.handle}</span>
                    </span>
                    {p.host && <span className="text-xs font-semibold text-gold-ink">Host</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!editing && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept={PHOTO_TYPES.join(',')}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  pickPhoto(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <button type="button" aria-label="Add a photo" title="Add a photo (up to 10 MB)" onClick={() => fileInput.current?.click()} className="grid size-11 shrink-0 place-items-center rounded-full text-slate transition-colors hover:bg-ground hover:text-ink">
                <ImagePlus size={20} />
              </button>
            </>
          )}
          <label className="flex min-w-0 flex-1 rounded-3xl bg-ground ring-1 ring-transparent transition-shadow focus-within:ring-cobalt/40">
            <span className="sr-only">Message</span>
            <textarea
              ref={input}
              rows={Math.min(5, Math.max(1, draft.split('\n').length))}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                readMention(e.target.value, e.target.selectionStart)
                if (e.target.value.trim() && !editing) pingTyping()
              }}
              onSelect={(e) => readMention(e.currentTarget.value, e.currentTarget.selectionStart)}
              onBlur={() => setMention(null)}
              onPaste={(e) => {
                const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'))
                if (f && !editing) {
                  e.preventDefault()
                  pickPhoto(f)
                }
              }}
              onKeyDown={(e) => {
                if (mentionOpen) {
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault()
                    setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
                    return
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    insertMention(options[Math.min(active, options.length - 1)].handle)
                    return
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setMention(null)
                    return
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) send(e)
                if (e.key === 'Escape') {
                  setReplyTo(null)
                  setEditing(null)
                }
              }}
              placeholder={photo ? 'Add a caption' : 'Message the group. Type @ to mention someone'}
              aria-invalid={over}
              aria-autocomplete="list"
              aria-expanded={mentionOpen}
              aria-controls={mentionOpen ? 'mention-list' : undefined}
              className="max-h-40 min-h-11 w-full resize-none bg-transparent px-4 py-2.5 text-base outline-none placeholder:text-slate sm:text-[15px]"
            />
          </label>
          <button
            type="submit"
            disabled={(!draft.trim() && !photo) || over}
            aria-label={editing ? 'Save edit' : 'Send'}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-cobalt text-white transition-colors hover:bg-cobalt-deep disabled:bg-ground disabled:text-slate"
          >
            {editing ? <Check size={18} /> : <Send size={17} className="-ml-0.5" />}
          </button>
        </div>
        {draft.length > MAX_LENGTH - 200 && <p className={cx('px-14 pt-1 text-xs', over ? 'text-miss' : 'text-slate')}>{draft.length} / {MAX_LENGTH}</p>}
      </form>

      {reporting && <ReportSheet m={reporting} onClose={() => setReporting(null)} />}
      {showMembers && <MembersSheet members={members} me={me} failed={Boolean(roster.error)} onRetry={roster.refresh} onMention={mentionFromList} onClose={() => setShowMembers(false)} />}
      {viewing && <Lightbox message={viewing} onClose={() => setViewing(null)} />}
      {actionsFor && (
        <ActionsSheet
          m={actionsFor}
          mine={actionsFor.person.handle === me}
          canEdit={actionsFor.person.handle === me && Boolean(actionsFor.body) && now - new Date(actionsFor.at).getTime() < EDIT_WINDOW_MS}
          canModerate={Boolean(canModerate)}
          onClose={() => setActionsFor(null)}
          onReact={(e) => react(actionsFor.id, e)}
          onReply={() => startReply(actionsFor)}
          onCopy={() => void copyText(actionsFor)}
          onEdit={() => startEdit(actionsFor)}
          onPin={() => void pin(actionsFor)}
          onDelete={() => void remove(actionsFor, 'everyone')}
          onDeleteForMe={() => void remove(actionsFor, 'me')}
          onReport={() => setReporting(actionsFor)}
        />
      )}
    </div>
  )
}

/** A message's actions on a phone, as a bottom sheet: what the hover toolbar does on a computer. */
function ActionsSheet(props: {
  m: Message
  mine: boolean
  canEdit: boolean
  canModerate: boolean
  onClose: () => void
  onReact: (emoji: string) => void
  onReply: () => void
  onCopy: () => void
  onEdit: () => void
  onPin: () => void
  onDelete: () => void
  onDeleteForMe: () => void
  onReport: () => void
}) {
  const { m, mine, canEdit, canModerate, onClose } = props
  // Close first, then act, so focus lands back in the chat (the message box, for reply and edit).
  const run = (fn: () => void) => () => {
    onClose()
    fn()
  }
  const mine_ = m.reactions?.filter((r) => r.mine).map((r) => r.emoji) ?? []
  return (
    <Sheet title={mine ? 'Your message' : m.person.name} onClose={onClose} width={420}>
      <p className="line-clamp-3 rounded-2xl bg-ground px-4 py-3 text-[15px] text-slate">{m.body || 'Photo'}</p>
      <div className="mt-4 flex justify-between gap-1">
        {EMOJIS.map((e) => (
          <button
            key={e}
            type="button"
            onClick={run(() => props.onReact(e))}
            aria-label={`React with ${e}`}
            aria-pressed={mine_.includes(e)}
            className={cx('grid size-12 place-items-center rounded-full text-2xl transition-colors', mine_.includes(e) ? 'bg-cobalt-soft' : 'bg-ground active:bg-line')}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="mt-4 -mx-2 space-y-0.5">
        <SheetAction icon={<CornerDownRight size={19} />} onClick={run(props.onReply)}>
          Reply
        </SheetAction>
        {m.body && (
          <SheetAction icon={<Copy size={19} />} onClick={run(props.onCopy)}>
            Copy text
          </SheetAction>
        )}
        {canEdit && (
          <SheetAction icon={<Pencil size={19} />} onClick={run(props.onEdit)}>
            Edit
          </SheetAction>
        )}
        {canModerate && (
          <SheetAction icon={<Pin size={19} />} onClick={run(props.onPin)}>
            {m.pinned ? 'Unpin' : 'Pin'}
          </SheetAction>
        )}
        <SheetAction icon={<Trash2 size={19} />} danger onClick={run(props.onDeleteForMe)}>
          Delete for me
        </SheetAction>
        {(mine || canModerate) && (
          <SheetAction icon={<Trash2 size={19} />} danger onClick={run(props.onDelete)}>
            Delete for everyone
          </SheetAction>
        )}
        {!mine && (
          <SheetAction icon={<Flag size={19} />} onClick={run(props.onReport)}>
            Report
          </SheetAction>
        )}
      </div>
    </Sheet>
  )
}

function SheetAction({ icon, onClick, danger, children }: { icon: ReactNode; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-base font-semibold active:bg-ground', danger ? 'text-miss' : 'text-ink')}>
      {icon} {children}
    </button>
  )
}

/** "Group chat · 12 members" with faces, like a group chat's top bar. Tap it for everyone in the chat. */
function ChatHeader({ members, me, loading, onOpen }: { members: Member[]; me?: string; loading: boolean; onOpen: () => void }) {
  const others = members.filter((p) => p.handle !== me)
  const names = [...(members.some((p) => p.handle === me) ? ['You'] : []), ...others.map((p) => p.name.split(' ')[0])]
  return (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-ground">
      <span className="flex shrink-0 -space-x-2">
        {members.slice(0, 3).map((p) => (
          <span key={p.handle || p.name} className="rounded-full ring-2 ring-surface">
            <Avatar person={p} size={30} />
          </span>
        ))}
        {!members.length && (
          <span className="grid size-[30px] place-items-center rounded-full bg-cobalt-soft text-cobalt-deep">
            <Users size={16} />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">Group chat</span>
        <span className="block truncate text-sm text-slate">{loading ? 'Loading members…' : members.length ? names.slice(0, 4).join(', ') + (names.length > 4 ? ` and ${names.length - 4} more` : '') : 'Members'}</span>
      </span>
      {members.length > 0 && <span className="shrink-0 text-sm font-semibold text-slate tabular">{members.length}</span>}
      <ChevronRight size={18} className="shrink-0 text-slate" />
    </button>
  )
}

/** Everyone in the chat. Tap the @ to mention someone; tap a name for their profile. No calls here. */
function MembersSheet({ members, me, failed, onRetry, onMention, onClose }: { members: Member[]; me?: string; failed: boolean; onRetry: () => void; onMention: (handle: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('')
  const query = q.trim().toLowerCase()
  const shown = query ? members.filter((p) => p.name.toLowerCase().includes(query) || p.handle.toLowerCase().includes(query)) : members
  return (
    <Sheet title={members.length ? `${members.length} ${members.length === 1 ? 'member' : 'members'}` : 'Members'} onClose={onClose} width={440}>
      {failed && !members.length ? (
        <RetryPanel onRetry={onRetry} />
      ) : (
        <>
          {members.length > 8 && (
            <label className="relative mb-3 block">
              <span className="sr-only">Search members</span>
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" className="h-11 w-full rounded-full bg-ground pr-4 pl-10 text-base outline-none focus:ring-2 focus:ring-cobalt/40 sm:text-[15px]" />
            </label>
          )}
          {shown.length === 0 && <p className="py-8 text-center text-[15px] text-slate">{query ? `No one called “${q.trim()}” here.` : 'No members yet.'}</p>}
          <ul className="-mx-2">
            {shown.map((p) => {
              const you = p.handle === me
              return (
                <li key={p.handle || p.name} className="flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-ground">
                  {p.handle ? (
                    <Link to={`/u/${p.handle}`} onClick={onClose} className="flex min-w-0 flex-1 items-center gap-3">
                      <MemberLine p={p} you={you} />
                    </Link>
                  ) : (
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <MemberLine p={p} you={you} />
                    </span>
                  )}
                  {!you && p.handle && (
                    <button type="button" aria-label={`Mention ${p.name}`} title="Mention in the chat" onClick={() => onMention(p.handle)} className="grid size-9 shrink-0 place-items-center rounded-full text-base font-semibold text-cobalt hover:bg-cobalt-soft">
                      @
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Sheet>
  )
}

function MemberLine({ p, you }: { p: Member; you: boolean }) {
  return (
    <>
      <Avatar person={p} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{you ? `${p.name} (you)` : p.name}</span>
          {p.host && <span className="shrink-0 text-xs font-semibold text-gold-ink">Host</span>}
        </span>
        {p.handle && <span className="block truncate text-sm text-slate">@{p.handle}</span>}
      </span>
    </>
  )
}

/** Message text with @mentions of people in the chat highlighted and linked to their profile. */
function Body({ text, me, handles, onBlue }: { text: string; me?: string; handles: Set<string>; onBlue: boolean }) {
  return (
    <>
      {text.split(/(@[a-z0-9_]{3,20})\b/gi).map((part, j) => {
        const handle = part.startsWith('@') ? part.slice(1) : ''
        // Before the member list loads, every @handle counts; after, only people in the chat.
        if (!handle || (handles.size > 0 && !handles.has(handle.toLowerCase()))) return part
        const you = handle.toLowerCase() === me?.toLowerCase()
        return (
          <Link
            key={j}
            to={`/u/${handle}`}
            onClick={(e) => e.stopPropagation()}
            className={cx('font-semibold hover:underline', onBlue ? 'text-white underline decoration-white/50' : you ? 'rounded bg-gold-soft px-0.5 text-gold-ink' : 'text-cobalt-deep')}
          >
            {part}
          </Link>
        )
      })}
    </>
  )
}

/** Chat photos are private, so they're fetched with your session rather than linked. */
function useChatImage(message: Message) {
  const { session } = useAuth()
  const token = session?.accessToken
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const local = message.localImage
  useEffect(() => {
    if (local || !message.image) return
    const ctrl = new AbortController()
    let made: string | null = null
    fetch(`${BASE}/messages/${message.id}/image`, { signal: ctrl.signal, headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        made = URL.createObjectURL(b)
        setUrl(made)
      })
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => {
      ctrl.abort()
      if (made) URL.revokeObjectURL(made)
    }
  }, [message.id, message.image, local, token])
  return { url: local ?? url, failed }
}

function ChatImage({ message, onOpen }: { message: Message; onOpen: () => void }) {
  const { url, failed } = useChatImage(message)
  const { w, h } = message.image!
  // Landscape photos get more room than tall ones; the box holds its shape while loading.
  const style = { aspectRatio: `${w} / ${h}`, width: w >= h ? 300 : 220 }
  if (failed)
    return (
      <div style={style} className="grid max-h-80 max-w-full place-items-center rounded-xl bg-surface text-slate">
        <ImageOff size={22} aria-label="Photo unavailable" />
      </div>
    )
  if (!url) return <div style={style} className="max-h-80 max-w-full animate-pulse rounded-xl bg-surface" />
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      aria-label="Open photo"
      className="block max-w-full overflow-hidden rounded-xl"
    >
      <img src={url} alt="" style={style} className="max-h-80 max-w-full object-cover" />
    </button>
  )
}

/** A picked photo's thumbnail; HEIC can't preview in most browsers, so it shows an icon then. */
function PhotoThumb({ url }: { url: string }) {
  const [broken, setBroken] = useState(false)
  if (broken)
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-lg bg-surface text-slate">
        <ImagePlus size={20} />
      </span>
    )
  return <img src={url} alt="" onError={() => setBroken(true)} className="size-14 shrink-0 rounded-lg object-cover" />
}

function Lightbox({ message, onClose }: { message: Message; onClose: () => void }) {
  const { url } = useChatImage(message)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Photo from ${message.person.name}`} onClick={onClose} className="fixed inset-0 z-50 flex flex-col bg-black/90 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-3 text-white">
        <Avatar person={message.person} size={32} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{message.person.name}</span>
          <span className="block text-sm text-white/70">{new Date(message.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span>
        </span>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-10 place-items-center rounded-full hover:bg-white/10">
          <X size={20} />
        </button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center py-4">{url && <img src={url} alt="" onClick={(e) => e.stopPropagation()} className="max-h-full max-w-full rounded-lg object-contain" />}</div>
      {message.body && <p className="mx-auto max-w-2xl pb-2 text-center text-[15px] text-white/70">{message.body}</p>}
    </div>,
    document.body,
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-8 place-items-center rounded-full text-slate hover:bg-ground hover:text-ink">
      {children}
    </button>
  )
}

function MenuItem({ icon, onClick, danger, children }: { icon: ReactNode; onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className={cx('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-ground', danger ? 'text-miss' : 'text-ink')}>
      {icon} {children}
    </button>
  )
}

function ReportSheet({ m, onClose }: { m: Message; onClose: () => void }) {
  const toast = useToast()
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null)
  const [busy, setBusy] = useState(false)
  async function submit() {
    if (!reason) return
    setBusy(true)
    try {
      await api('/reports', { method: 'POST', body: { kind: 'message', targetId: m.id, reason } })
      toast({ title: 'Report sent', body: 'A moderator will look at it. Nothing is removed until they decide.' })
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Report not sent', body: errorText(err), inbox: false })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title="Report this message"
      onClose={onClose}
      width={480}
      footer={
        <Button className="w-full" disabled={!reason} busy={busy} onClick={() => void submit()}>
          Send report
        </Button>
      }
    >
      <p className="rounded-2xl bg-ground p-3 text-[15px]">
        <span className="font-semibold">{m.person.name}:</span> {m.body || 'Photo'}
      </p>
      <fieldset className="mt-4 space-y-2">
        <legend className="text-sm font-semibold">What’s wrong?</legend>
        {REASONS.map((r) => (
          <label key={r} className={cx('flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-inset', reason === r ? 'bg-cobalt-soft ring-cobalt' : 'ring-line')}>
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--color-cobalt)]" />
            {r}
          </label>
        ))}
      </fieldset>
    </Sheet>
  )
}

/** A message's action menu. Scrolls the chat just enough to bring it into view when it opens. */
function MenuPanel({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])
  return (
    <div ref={ref} role="menu" className={className}>
      {children}
    </div>
  )
}
