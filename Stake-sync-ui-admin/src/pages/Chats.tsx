import { Ban, MessagesSquare } from 'lucide-react'
import { useState } from 'react'
import { useAdminAuth } from '../auth/context'
import { ChatThread, type ThreadMessage } from '../components/ChatThread'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Button, PageHeader, Tag } from '../components/ui'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useAdminApi } from '../lib/useAdminApi'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

interface ChatRow {
  challengeId: string
  slug: string
  title: string
  status: string
  privacy: string
  participants: number
  messages: number
  lastAt: string
  openReports: number
}

interface ChatPage {
  challenge: { id: string; slug: string; title: string; status: string; privacy: string }
  messages: (ThreadMessage & { author: (ThreadMessage['author'] & { id: string }) | null })[]
  more: boolean
}

/**
 * Every challenge chat, for moderators: the busiest and most reported first. Open one to read it in
 * full, hide or restore messages, and manage the words members can't post.
 */
export function Chats() {
  const page = usePaged<ChatRow>('/admin/chats', { limit: 50, notify: true })
  const { data: rows, loading } = page
  const [open, setOpen] = useState<ChatRow | null>(null)
  const [words, setWords] = useState(false)
  const [q, setQ] = useState('')
  const list = (rows ?? []).filter((r) => !q || r.title.toLowerCase().includes(q.toLowerCase()))

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Chats"
        intro="Every challenge chat, most recently active first. Open one to read the whole conversation, including hidden messages, and hide anything that breaks the rules."
        actions={
          <Button variant="secondary" onClick={() => setWords(true)}>
            <Ban size={16} /> Flagged words
          </Button>
        }
      />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search challenges" className={cx(inputClass, 'mb-4 max-w-md')} />
      {loading ? (
        <PanelSkeleton rows={5} />
      ) : !list.length ? (
        <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">{q ? 'No chats match.' : 'No challenge has a chat message yet.'}</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-3xl bg-surface">
          {list.map((r) => (
            <li key={r.challengeId}>
              <button type="button" onClick={() => setOpen(r)} className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left hover:bg-ground sm:px-6">
                <MessagesSquare size={18} className="shrink-0 text-slate" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span className="text-sm text-slate">
                    {r.messages.toLocaleString('en')} messages · {r.participants.toLocaleString('en')} people · {r.privacy} · {r.status} · last {timeAgo(r.lastAt)}
                  </span>
                </span>
                {r.openReports > 0 && <Tag tone="gold">{r.openReports} open {r.openReports === 1 ? 'report' : 'reports'}</Tag>}
              </button>
            </li>
          ))}
          <li className="list-none"><LoadMore list={page} /></li>
        </ul>
      )}
      {open && <ChatSheet row={open} onClose={() => setOpen(null)} />}
      {words && <WordsSheet onClose={() => setWords(false)} />}
    </div>
  )
}

function ChatSheet({ row, onClose }: { row: ChatRow; onClose: () => void }) {
  const toast = useToast()
  const [pages, setPages] = useState<ChatPage[]>([])
  const first = useAdminApi<ChatPage>(`/admin/chats/${row.challengeId}`)
  const [loadingMore, setLoadingMore] = useState(false)
  const [acting, setActing] = useState<{ m: ThreadMessage; hide: boolean } | null>(null)
  const all = [...pages, ...(first.data ? [first.data] : [])]
  const messages = all.flatMap((p) => p.messages)
  const more = (pages[0] ?? first.data)?.more ?? false

  async function older() {
    const oldest = messages[0]
    if (!oldest) return
    setLoadingMore(true)
    try {
      const page = await api<ChatPage>(`/admin/chats/${row.challengeId}?before=${encodeURIComponent(oldest.at)}`)
      setPages((p) => [page, ...p])
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t load older messages', body: e instanceof Error ? e.message : 'Try again.' })
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <Sheet title={row.title} onClose={onClose} width={720}>
      {!first.data ? (
        <PanelSkeleton rows={6} />
      ) : (
        <>
          {more && (
            <Button variant="secondary" size="sm" className="mb-3" busy={loadingMore} onClick={() => void older()}>
              Load older messages
            </Button>
          )}
          <ChatThread
            messages={messages}
            actions={(m) => (
              <button type="button" onClick={() => setActing({ m, hide: !m.hidden })} className={cx('text-xs font-semibold hover:underline', m.hidden ? 'text-cobalt' : 'text-miss')}>
                {m.hidden ? 'Restore' : 'Hide'}
              </button>
            )}
          />
        </>
      )}
      {acting && (
        <ReasonSheet
          title={acting.hide ? 'Hide this message' : 'Restore this message'}
          confirm={acting.hide ? 'Hide message' : 'Restore message'}
          tone={acting.hide ? 'danger' : 'primary'}
          presets={acting.hide ? ['Harassment', 'Spam or scam', 'Encourages cheating', 'Inappropriate'] : ['Hidden by mistake', 'Fine on review']}
          effect={acting.hide ? 'Members stop seeing it at once. It stays here, marked hidden, and the action goes in the audit log.' : 'Members see it again after their chat reloads.'}
          onConfirm={(reason) => {
            void api(`/admin/chats/messages/${acting.m.id}/hide`, { method: 'POST', body: { hide: acting.hide, reason } })
              .then(() => {
                toast({ title: acting.hide ? 'Message hidden' : 'Message restored' })
                setPages([])
                first.refresh()
              })
              .catch((e) => toast({ tone: 'error', title: 'Couldn’t change it', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setActing(null)}
        />
      )}
    </Sheet>
  )
}

function WordsSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const { session } = useAdminAuth()
  const { data } = useAdminApi<{ words: string[] }>('/admin/flagged-words')
  const [text, setText] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const value = text ?? (data?.words ?? []).join('\n')
  const words = value.split(/[\n,]/).map((w) => w.trim()).filter(Boolean)

  async function save() {
    setBusy(true)
    try {
      const r = await api<{ words: string[] }>('/admin/flagged-words', { method: 'PUT', body: { words, reason: reason.trim() } })
      toast({ title: `Saved ${r.words.length} flagged ${r.words.length === 1 ? 'word' : 'words'}` })
      onClose()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save', body: e instanceof Error ? e.message : 'Try again.' })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Flagged words"
      onClose={onClose}
      width={520}
      footer={
        <Button className="w-full" busy={busy} disabled={!data || reason.trim().length < 3 || !session} onClick={() => void save()}>
          Save {words.length} {words.length === 1 ? 'word' : 'words'}
        </Button>
      }
    >
      <p className="text-[15px] text-slate">
        A challenge chat message, organization message or organization announcement containing any of these is refused, and the person is asked to rephrase it. Matching ignores case, accents, letter swaps like 0 for o, and stretched letters. Someone who tries 3 times in a day shows up in Reports.
      </p>
      <label className="mt-4 block">
        <span className="text-sm font-semibold">One word or phrase per line</span>
        <textarea rows={12} value={value} onChange={(e) => setText(e.target.value)} disabled={!data} className={cx(inputClass, 'mt-2 resize-y font-mono text-sm')} placeholder={'scam\nsend me money'} />
      </label>
      <label className="mt-4 block">
        <span className="text-sm font-semibold">Reason</span>
        <span className="mt-0.5 block text-sm text-slate">Kept in the audit log.</span>
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} className={cx(inputClass, 'mt-2')} />
      </label>
    </Sheet>
  )
}
