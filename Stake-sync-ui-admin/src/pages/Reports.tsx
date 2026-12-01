import { Check, Flag, MessagesSquare } from 'lucide-react'
import { useState } from 'react'
import { ChatThread, type ThreadMessage } from '../components/ChatThread'
import { ReasonSheet } from '../components/ReasonSheet'
import { Sheet } from '../components/Sheet'
import { PanelSkeleton } from '../components/Skeleton'
import { useAdminApi } from '../lib/useAdminApi'
import { Avatar, Button, PageHeader, Tag } from '../components/ui'
import { timeAgo } from '../lib/time'
import { useAdmin } from '../state/context'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'
import type { AdminReport } from '../state/context'

type Act = 'Removed message' | 'Warned user' | 'Dismissed report'

export function Reports() {
  const { resolveReport, revision } = useAdmin()
  const page = usePaged<AdminReport>('/admin/reports', { limit: 50, revision })
  const reports = page.items ?? []
  const loading = page.loading
  const toast = useToast()
  const [acting, setActing] = useState<{ id: string; act: Act } | null>(null)
  const [thread, setThread] = useState<string | null>(null)
  const list = reports
  const current = acting && reports.find((r) => r.id === acting.id)

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader title="Reports" intro="Chat messages and members reported across all challenges, and members who keep trying to post flagged words. A reported message comes with the whole chat as it was when it was reported." />
      {loading ? <PanelSkeleton rows={4} /> : list.length === 0 ? (
        <div className="rounded-3xl bg-surface px-6 py-16 text-center">
          <Check className="mx-auto text-calm" size={28} />
          <h2 className="mt-3 text-2xl font-bold">No open reports</h2>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-3xl bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-3">
                <Avatar person={r.author} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">@{r.author.handle}</div>
                  <div className="text-sm text-slate">
                    In {r.challenge}, {timeAgo(r.at)}
                  </div>
                </div>
                <Tag tone={r.kind === 'account' ? 'cobalt' : 'plain'}>{r.kind === 'account' ? 'Member' : r.kind === 'challenge' ? 'Challenge' : 'Message'}</Tag>
                <Tag tone="gold">
                  <Flag size={12} /> {r.reason}
                </Tag>
                <span className="text-sm text-slate">
                  {r.reporters} {r.reporters === 1 ? 'report' : 'reports'}
                </span>
              </div>
              {r.body && <blockquote className="mt-4 rounded-2xl bg-ground px-4 py-3 text-[16px]">“{r.body}”</blockquote>}
              <div className="mt-4 flex flex-wrap gap-2">
                {(r.kind ?? 'message') === 'message' && (
                  <Button size="sm" variant="ink" onClick={() => setActing({ id: r.id, act: 'Removed message' })}>
                    Remove message
                  </Button>
                )}
                {r.challenge && (
                  <Button size="sm" variant="secondary" onClick={() => setThread(r.id)}>
                    <MessagesSquare size={14} /> View conversation
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setActing({ id: r.id, act: 'Warned user' })}>
                  Warn @{r.author.handle}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setActing({ id: r.id, act: 'Dismissed report' })}>
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <LoadMore list={page} />
      {thread && <ThreadSheet reportId={thread} onClose={() => setThread(null)} />}
      {acting && current && (
        <ReasonSheet
          title={acting.act === 'Removed message' ? 'Remove this message' : acting.act === 'Warned user' ? `Warn @${current.author.handle}` : 'Dismiss this report'}
          confirm={acting.act === 'Removed message' ? 'Remove message' : acting.act === 'Warned user' ? 'Send warning' : 'Dismiss'}
          tone={acting.act === 'Removed message' ? 'danger' : 'primary'}
          presets={
            acting.act === 'Dismissed report'
              ? ['Fair feedback, not abuse', 'Not against community rules']
              : ['Spam or scam', 'Encourages cheating', 'Harassment']
          }
          effect={
            acting.act === 'Removed message'
              ? 'The message disappears from the chat for everyone. The author is told which rule it broke.'
              : acting.act === 'Warned user'
                ? 'The message stays. The author gets a private warning with your reason.'
                : 'The message stays and the reporters are told it was reviewed.'
          }
          onConfirm={(reason) => {
            void resolveReport(acting.id, acting.act, reason).then(() => toast({ title: acting.act })).catch((e) => toast({ tone: 'error', title: 'Couldn’t resolve report', body: e instanceof Error ? e.message : 'Try again.' }))
          }}
          onClose={() => setActing(null)}
        />
      )}
    </div>
  )
}

/** The whole chat a reported message came from, saved when it was reported, with that message marked. */
function ThreadSheet({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const { data, loading } = useAdminApi<{ reportedMessageId: string | null; truncated: boolean; messages: ThreadMessage[] } | null>(`/admin/reports/${reportId}/thread`)
  return (
    <Sheet title="Conversation" onClose={onClose} width={720}>
      {loading ? (
        <PanelSkeleton rows={6} />
      ) : !data ? (
        <p className="text-slate">There’s no chat for this report.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate">
            The chat as it was when it was reported{data.truncated ? ' (the newest 3,000 messages)' : ''}. Hidden messages are marked.
          </p>
          <ChatThread messages={data.messages} highlight={data.reportedMessageId} />
        </>
      )}
    </Sheet>
  )
}
