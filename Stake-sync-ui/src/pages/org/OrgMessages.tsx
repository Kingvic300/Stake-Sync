import { MessageSquarePlus, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context'
import { OrgConversation, ThreadList } from '../../components/OrgConversation'
import { RetryPanel } from '../../components/RetryPanel'
import { Sheet } from '../../components/Sheet'
import { PanelSkeleton } from '../../components/Skeleton'
import { Avatar, Button } from '../../components/ui'
import type { OrgRole, Person } from '../../data/types'
import { cx } from '../../lib/format'
import { useOrgMessageEvents, type OrgThread } from '../../lib/orgMessages'
import { inputClass } from '../../lib/styles'
import { useApiData } from '../../lib/useApiData'
import { OrgHead } from './OrgPages'
import { useOrgWorkspace } from './context'

/**
 * The team's inbox: private conversations with members. `?to=<handle>` opens the conversation with
 * that member, or a new one if there isn't one yet (the Members list and "Needs a nudge" link here).
 */
export function OrgMessagesPage() {
  const { d } = useOrgWorkspace()
  const o = d.org
  const { threadId } = useParams()
  const [params] = useSearchParams()
  const to = params.get('to')?.toLowerCase() ?? null
  const navigate = useNavigate()
  const base = `/org/${encodeURIComponent(o.slug)}/messages`
  const inbox = useApiData<OrgThread[]>(`/orgs/${encodeURIComponent(o.slug)}/messages`)
  const [picking, setPicking] = useState(false)
  const { refresh, setData } = inbox

  useOrgMessageEvents((e) => {
    if (e.org === o.slug) refresh()
  })

  // ?to=handle with an existing conversation: open that one instead.
  const existing = to ? inbox.data?.find((t) => t.member?.handle === to) : undefined
  useEffect(() => {
    if (existing) navigate(`${base}/${existing.id}`, { replace: true })
  }, [existing, base, navigate])

  // Opening a conversation reads it, so drop its unread dot here too.
  useEffect(() => {
    if (threadId) setData((all) => all?.map((t) => (t.id === threadId ? { ...t, unread: false } : t)) ?? null)
  }, [threadId, setData])

  const active = threadId ? inbox.data?.find((t) => t.id === threadId) : undefined
  const unread = inbox.data?.filter((t) => t.unread).length ?? 0
  const showingPane = !!threadId || (!!to && !existing)

  return (
    <>
      <OrgHead
        title="Messages"
        intro={unread ? `${unread} waiting on a reply. Only owners and admins see these.` : 'Private conversations with members. Only owners and admins see these.'}
        actions={
          <Button onClick={() => setPicking(true)} className="col-span-2">
            <MessageSquarePlus size={18} /> New message
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <div className={cx(showingPane && 'hidden lg:block')}>
          {inbox.data ? (
            <ThreadList
              threads={inbox.data}
              activeId={threadId}
              hrefFor={(t) => `${base}/${t.id}`}
              nameOf={(t) => t.member?.name ?? 'Former member'}
              avatarOf={(t) => t.member ?? { name: '?', handle: '', hue: 220 }}
              empty={
                <>
                  No conversations yet. Use <span className="font-semibold text-ink">New message</span> to write to a member, or message someone from Members or Needs a nudge.
                </>
              }
            />
          ) : inbox.error ? (
            <RetryPanel onRetry={refresh} />
          ) : (
            <PanelSkeleton rows={4} />
          )}
        </div>

        <div className={cx(!showingPane && 'hidden lg:block')}>
          {threadId ? (
            <OrgConversation
              key={threadId}
              threadId={threadId}
              title={active?.member?.name ?? 'Conversation'}
              subtitle={active?.member ? `@${active.member.handle}` : undefined}
              avatar={active?.member ?? { name: '?', handle: '', hue: 220 }}
              back={base}
              onSent={refresh}
            />
          ) : to && !existing ? (
            inbox.data ? <NewToMember slug={o.slug} handle={to} base={base} onSent={(t) => navigate(`${base}/${t.id}`, { replace: true })} /> : <PanelSkeleton rows={4} />
          ) : (
            <div className="grid h-[min(78dvh,720px)] place-items-center rounded-3xl bg-surface px-6 text-center text-[15px] text-slate">
              <p>Pick a conversation, or start a new one.</p>
            </div>
          )}
        </div>
      </div>
      {picking && (
        <PickMember
          slug={o.slug}
          onClose={() => setPicking(false)}
          onPick={(p) => {
            setPicking(false)
            navigate(`${base}?to=${encodeURIComponent(p.handle)}`)
          }}
        />
      )}
    </>
  )
}

type Member = { person: Person; role: OrgRole }

/** A first message to a member the team hasn't talked to yet. */
function NewToMember({ slug, handle, base, onSent }: { slug: string; handle: string; base: string; onSent: (t: OrgThread) => void }) {
  const members = useApiData<Member[]>(`/orgs/${encodeURIComponent(slug)}/members`)
  const m = members.data?.find((x) => x.person.handle === handle)
  if (!members.data) return members.error ? <RetryPanel onRetry={members.refresh} /> : <PanelSkeleton rows={4} />
  if (!m) {
    return (
      <div className="grid h-[min(78dvh,720px)] place-items-center rounded-3xl bg-surface px-6 text-center text-[15px] text-slate">
        <p>@{handle} isn’t a member of this organization.</p>
      </div>
    )
  }
  return (
    <OrgConversation
      threadId={null}
      start={{ kind: 'member', slug, handle }}
      title={m.person.name}
      subtitle={`@${m.person.handle}`}
      avatar={m.person}
      back={base}
      intro={`Start a private conversation with ${m.person.name.split(' ')[0]}. Other owners and admins can read and answer it too.`}
      onSent={onSent}
    />
  )
}

function PickMember({ slug, onClose, onPick }: { slug: string; onClose: () => void; onPick: (p: Person) => void }) {
  const { session } = useAuth()
  const [q, setQ] = useState('')
  const members = useApiData<Member[]>(`/orgs/${encodeURIComponent(slug)}/members`)
  const list = (members.data ?? []).filter((m) => m.person.handle !== session?.username && `${m.person.name} ${m.person.handle}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <Sheet title="Message a member" onClose={onClose} width={480}>
      <label className="relative block">
        <span className="sr-only">Search members</span>
        <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or @handle" className={cx(inputClass, 'pl-11')} />
      </label>
      <div className="mt-4">
        {!members.data ? (
          members.error ? (
            <RetryPanel onRetry={members.refresh} />
          ) : (
            <PanelSkeleton rows={4} />
          )
        ) : list.length === 0 ? (
          <p className="py-6 text-center text-[15px] text-slate">{q ? 'No members match.' : 'No other members yet. Invite people first.'}</p>
        ) : (
          <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto">
            {list.map((m) => (
              <li key={m.person.handle}>
                <button type="button" onClick={() => onPick(m.person)} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-ground">
                  <Avatar person={m.person} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{m.person.name}</span>
                    <span className="block truncate text-sm text-slate">
                      @{m.person.handle} · {m.role}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  )
}
