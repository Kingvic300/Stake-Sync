import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { OrgConversation, ThreadList } from '../../components/OrgConversation'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import type { Person } from '../../data/types'
import { cx } from '../../lib/format'
import { orgPerson, useOrgMessageEvents, type OrgThread } from '../../lib/orgMessages'
import { useApiData } from '../../lib/useApiData'

/** GET /orgs/:slug, only what the new-conversation header needs. */
interface OrgInfo {
  name: string
  slug: string
  person: Person
  role: string | null
}

/**
 * Your private conversations with the teams of organizations you belong to. `/messages/new/:slug`
 * starts one with that organization (the button on its page links here).
 */
export function Messages() {
  const { threadId, slug } = useParams()
  const navigate = useNavigate()
  const mine = useApiData<OrgThread[]>('/me/messages')
  const { refresh, setData } = mine

  useOrgMessageEvents(() => refresh())

  // Already talking to that organization: open the conversation instead of a new one.
  const existing = slug ? mine.data?.find((t) => t.org.slug === slug) : undefined
  useEffect(() => {
    if (existing) navigate(`/messages/${existing.id}`, { replace: true })
  }, [existing, navigate])

  useEffect(() => {
    if (threadId) setData((all) => all?.map((t) => (t.id === threadId ? { ...t, unread: false } : t)) ?? null)
  }, [threadId, setData])

  const active = threadId ? mine.data?.find((t) => t.id === threadId) : undefined
  const showingPane = !!threadId || !!slug

  return (
    <div className="mx-auto max-w-6xl">
      <header className="pb-6">
        <h1 className="text-3xl font-bold sm:text-4xl">Messages</h1>
        <p className="mt-1 text-slate">Private conversations with the organizations you belong to. Their owners and admins read and answer them.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]">
        <div className={cx(showingPane && 'hidden lg:block')}>
          {mine.data ? (
            <ThreadList
              threads={mine.data}
              activeId={threadId}
              hrefFor={(t) => `/messages/${t.id}`}
              nameOf={(t) => t.org.name}
              avatarOf={(t) => orgPerson(t.org)}
              empty="No messages yet. To write to an organization, open its page and choose Message."
            />
          ) : mine.error ? (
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
              title={active?.org.name ?? 'Conversation'}
              subtitle="Owners and admins"
              avatar={active ? orgPerson(active.org) : { name: '?', handle: '', hue: 220 }}
              back="/messages"
              onSent={refresh}
            />
          ) : slug && !existing ? (
            mine.data ? <NewToOrg slug={slug} onSent={(t) => navigate(`/messages/${t.id}`, { replace: true })} /> : <PanelSkeleton rows={4} />
          ) : (
            <div className="grid h-[min(78dvh,720px)] place-items-center rounded-3xl bg-surface px-6 text-center text-[15px] text-slate">
              <p>Pick a conversation.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function NewToOrg({ slug, onSent }: { slug: string; onSent: (t: OrgThread) => void }) {
  const org = useApiData<OrgInfo>(`/orgs/${encodeURIComponent(slug)}`)
  if (!org.data) return org.error ? <RetryPanel onRetry={org.refresh} /> : <PanelSkeleton rows={4} />
  const o = org.data
  if (!o.role) {
    return (
      <div className="grid h-[min(78dvh,720px)] place-items-center rounded-3xl bg-surface px-6 text-center text-[15px] text-slate">
        <p>Join {o.name} to message its team.</p>
      </div>
    )
  }
  return (
    <OrgConversation
      threadId={null}
      start={{ kind: 'team', slug }}
      title={o.name}
      subtitle="Owners and admins"
      avatar={o.person}
      back="/messages"
      intro={`Write to ${o.name}’s team. Only its owners and admins can read this.`}
      onSent={onSent}
    />
  )
}
