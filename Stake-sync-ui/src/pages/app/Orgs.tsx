import { Building2, Check, Clock, KeyRound, Plus, Search, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { CreateOrgSheet } from '../../components/CreateOrg'
import { AskSheet } from '../../components/JoinRequests'
import { JoinCodeSheet } from '../../components/JoinCode'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import { Avatar, Button } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { useApiData } from '../../lib/useApiData'
import { canManage, useMyOrgs, type ApiOrg } from '../../lib/useMyOrgs'
import { useToast } from '../../toast/context'

type DirectoryOrg = ApiOrg & { request?: 'pending' | 'approved' | 'declined' | null }

/** Organizations: the ones you're in, and every verified one you can ask to join. */
export function Orgs() {
  const mine = useMyOrgs()
  const dir = useApiData<DirectoryOrg[]>('/orgs')
  const [q, setQ] = useState('')
  const [code, setCode] = useState(false)
  const [creating, setCreating] = useState(false)
  const [asking, setAsking] = useState<DirectoryOrg | null>(null)
  const query = q.trim().toLowerCase()
  const others = (dir.data ?? []).filter((o) => !o.role && (!query || o.name.toLowerCase().includes(query) || o.about.toLowerCase().includes(query) || o.kind.toLowerCase().includes(query)))

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-12 2xl:px-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold sm:text-5xl">Organizations</h1>
          <p className="mt-2 max-w-2xl text-lg text-slate">Schools, companies and communities running challenges for their people. Join one to take part in their members-only challenges.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setCode(true)}>
            <KeyRound size={16} /> Join with a code
          </Button>
          <Button onClick={() => setCreating(true)}>
            <Plus size={16} /> Create one
          </Button>
        </div>
      </div>

      {mine.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Yours</h2>
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {mine.map((o) => (
              <li key={o.slug} className="card-link-host flex items-center gap-4 rounded-3xl bg-surface p-5 ring-1 ring-line/70 transition-shadow hover:ring-slate/30">
                <Avatar person={o.person} size={48} />
                <div className="min-w-0 flex-1">
                  <Link to={canManage(o.role) ? `/org/${o.slug}` : `/orgs/${o.slug}`} className="card-link block truncate font-semibold hover:text-cobalt">
                    {o.name}
                  </Link>
                  <span className="block text-sm text-slate">
                    {o.role} · {o.members.toLocaleString('en-US')} {o.members === 1 ? 'member' : 'members'}
                  </span>
                </div>
                {canManage(o.role) && <span className="shrink-0 text-sm font-semibold text-cobalt">Manage</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Browse</h2>
          <label className="relative w-full sm:w-80">
            <span className="sr-only">Search organizations</span>
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate" />
            <input
              id="org-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or type"
              className="h-11 w-full rounded-full bg-surface pr-4 pl-10 text-base ring-1 ring-line outline-none focus:ring-2 focus:ring-cobalt/40 sm:text-[15px]"
            />
          </label>
        </div>
        {!dir.data ? (
          dir.error ? (
            <RetryPanel onRetry={dir.refresh} />
          ) : (
            <div className="mt-4">
              <PanelSkeleton rows={3} />
            </div>
          )
        ) : others.length === 0 ? (
          <div className="mt-4 flex flex-col items-center rounded-3xl bg-surface px-6 py-12 text-center ring-1 ring-line/70">
            <span className="grid size-12 place-items-center rounded-full bg-ground text-slate">
              <Building2 size={22} />
            </span>
            <p className="mt-3 font-semibold">{query ? `Nothing matches “${q.trim()}”` : 'No other organizations yet'}</p>
            <p className="mt-1 max-w-sm text-[15px] text-slate">Have an invite code? Join with it, or create an organization for your own group.</p>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {others.map((o) => (
              <li key={o.slug} className="card-link-host flex flex-col rounded-3xl bg-surface p-5 ring-1 ring-line/70 transition-shadow hover:ring-slate/30">
                <div className="flex items-center gap-3">
                  <Avatar person={o.person} size={44} />
                  <div className="min-w-0 flex-1">
                    <Link to={`/orgs/${o.slug}`} className="card-link block truncate font-semibold hover:text-cobalt">
                      {o.name}
                    </Link>
                    <span className="block text-sm text-slate capitalize">{o.kind}</span>
                  </div>
                </div>
                {o.about && <p className="mt-3 line-clamp-2 text-[15px] text-slate">{o.about}</p>}
                <div className="mt-4 flex items-center justify-between gap-3 pt-1">
                  <span className="inline-flex items-center gap-1.5 text-sm text-slate">
                    <Users size={15} /> {o.members.toLocaleString('en-US')} · {o.challenges.length} {o.challenges.length === 1 ? 'challenge' : 'challenges'}
                  </span>
                  <RequestButton o={o} onAsk={() => setAsking(o)} onChanged={dir.refresh} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {code && <JoinCodeSheet onClose={() => setCode(false)} />}
      {creating && <CreateOrgSheet onClose={() => setCreating(false)} />}
      {asking && (
        <AskSheet
          title={`Ask to join ${asking.name}`}
          path={`/orgs/${encodeURIComponent(asking.slug)}/requests`}
          intro="An owner or admin looks at your request. You’ll get a notification when they decide."
          onClose={() => setAsking(null)}
          onSent={() => {
            setAsking(null)
            dir.refresh()
          }}
        />
      )}
    </div>
  )
}

/** "Ask to join", or where that request stands. A pending request can be withdrawn. */
function RequestButton({ o, onAsk, onChanged }: { o: DirectoryOrg; onAsk: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (o.request === 'approved')
    return (
      <span className="inline-flex items-center gap-1 text-sm font-semibold text-calm">
        <Check size={15} /> Accepted
      </span>
    )
  if (o.request === 'pending')
    return (
      <Button
        size="sm"
        variant="ghost"
        busy={busy}
        onClick={async () => {
          setBusy(true)
          try {
            await api(`/orgs/${encodeURIComponent(o.slug)}/requests/mine`, { method: 'DELETE' })
            onChanged()
          } catch (err) {
            toast({ tone: 'error', title: 'Couldn’t withdraw it', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
          } finally {
            setBusy(false)
          }
        }}
        title="Withdraw your request"
      >
        <Clock size={15} /> Requested
      </Button>
    )
  return (
    <Button size="sm" variant="secondary" onClick={onAsk}>
      {o.request === 'declined' ? 'Ask again' : 'Ask to join'}
    </Button>
  )
}
