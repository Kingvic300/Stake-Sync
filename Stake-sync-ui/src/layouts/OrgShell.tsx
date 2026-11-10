import { ArrowLeft, ArrowUpRight, Copy, Flag, HandCoins, LayoutDashboard, Megaphone, MessagesSquare, Settings, UserPlus, Users } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router'
import { Logo } from '../components/Logo'
import { RetryPanel } from '../components/RetryPanel'
import { ScrollToTop } from '../components/ScrollToTop'
import { Select } from '../components/Select'
import { Bone, OrgSectionSkeleton } from '../components/Skeleton'
import { Avatar, Button, Tag } from '../components/ui'
import { cx, plural } from '../lib/format'
import { useApiData } from '../lib/useApiData'
import { canManage, useMyOrgs, type ApiOrg } from '../lib/useMyOrgs'
import { useOrgMessageEvents, type OrgThread } from '../lib/orgMessages'
import type { Dashboard, OrgSheet, OrgWorkspace } from '../pages/org/context'
import { ExportSheet, InviteSheet } from '../pages/org/OrgSheets'
import { AccountMenu } from './AccountMenu'
import { NotificationsMenu } from './NotificationsMenu'
import { ThemeToggle } from '../components/ThemeToggle'
import { useToast } from '../toast/context'
import { Assistant } from '../components/Assistant'

const nav = [
  { to: '', label: 'Overview', icon: LayoutDashboard },
  { to: 'challenges', label: 'Challenges', icon: Flag },
  { to: 'members', label: 'Members', icon: Users },
  { to: 'messages', label: 'Messages', icon: MessagesSquare },
  { to: 'announcements', label: 'Announcements', icon: Megaphone },
  { to: 'sponsorship', label: 'Sponsorship', icon: HandCoins },
  { to: 'settings', label: 'Settings', icon: Settings },
]

/**
 * The organization workspace: its own header, sidebar and sections, separate from the
 * personal app. Loads the dashboard once and shares it with every section.
 */
export function OrgShell() {
  const { slug = '' } = useParams()
  const managed = useMyOrgs().filter((m) => canManage(m.role))
  const src = useApiData<Dashboard>(`/orgs/${encodeURIComponent(slug)}/dashboard`)
  const [sheet, setSheet] = useState<OrgSheet | null>(null)
  const { setData } = src
  const setOrg = useCallback((org: ApiOrg) => setData((prev) => prev && { ...prev, org }), [setData])

  const d = src.data
  const org = d?.org ?? managed.find((m) => m.slug === slug) ?? null
  const denied = src.status === 403 || src.status === 404 || (d && !(d.org.role && canManage(d.org.role)))
  const base = `/org/${encodeURIComponent(slug)}`

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-ground">
        <div className="mx-auto flex h-16 max-w-[120rem] items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-12 2xl:px-16">
          <Logo to="/overview" />
          <span className="hidden h-6 w-px bg-line sm:block" aria-hidden />
          <span className="hidden text-sm font-semibold text-slate sm:block">Organization</span>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/overview"
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-slate transition-colors hover:bg-tile hover:text-ink"
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">Back to personal</span>
              <span className="sm:hidden">Personal</span>
            </Link>
            <ThemeToggle />
            <NotificationsMenu />
            <AccountMenu />
          </div>
        </div>
        {!denied && (
          <div className="border-t border-line lg:hidden">
            <div className="flex items-center gap-3 px-4 pt-3 sm:px-6">
              <Identity org={org} managed={managed} />
            </div>
            <nav aria-label="Organization" className="flex gap-1 overflow-x-auto px-4 py-2 sm:px-6 [scrollbar-width:none]">
              {nav.map((n) => (
                <NavLink
                  key={n.label}
                  to={n.to ? `${base}/${n.to}` : base}
                  end={!n.to}
                  className={({ isActive }) =>
                    cx(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap transition-colors',
                      isActive ? 'bg-ink text-white' : 'text-slate hover:text-ink',
                    )
                  }
                >
                  <n.icon size={16} /> {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
        )}
      </header>

      {denied ? (
        <main id="main" className="mx-auto max-w-xl flex-1 px-4 py-24 text-center">
          <h1 className="text-4xl font-bold">You’re not an admin here</h1>
          <p className="mt-3 text-slate">Only organization owners and admins can open this workspace. Ask an admin to change your role.</p>
          <Button to="/overview" className="mt-8">
            Back to overview
          </Button>
        </main>
      ) : (
        <div className="mx-auto w-full max-w-[120rem] flex-1 px-4 sm:px-6 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10 lg:px-12 2xl:gap-14 2xl:px-16">
          <aside className="hidden lg:block">
            <Sidebar org={org} managed={managed} base={base} challenges={d?.challenges.length} onInvite={() => setSheet('invite')} />
          </aside>
          <main id="main" className="min-w-0 py-6 pb-16 sm:py-8">
            {src.error ? (
              <RetryPanel onRetry={src.refresh} />
            ) : !d ? (
              <OrgSectionSkeleton />
            ) : (
              <Outlet context={{ d, refresh: src.refresh, setOrg, openSheet: setSheet } satisfies OrgWorkspace} />
            )}
          </main>
          <Assistant />
        </div>
      )}

      {d && sheet === 'invite' && <InviteSheet o={d.org} onClose={() => setSheet(null)} />}
      {d && sheet === 'export' && <ExportSheet o={d.org} list={d.challenges} onClose={() => setSheet(null)} />}
      <ScrollToTop />
    </div>
  )
}

const groups: { label: string; items: (typeof nav)[number]['to'][] }[] = [
  { label: 'Workspace', items: ['', 'challenges', 'members'] },
  { label: 'Community', items: ['messages', 'announcements', 'sponsorship'] },
]

/** Desktop sidebar: who you're working as, where you are, and the invite code ready to share. */
function Sidebar({ org, managed, base, challenges, onInvite }: { org: ApiOrg | null; managed: ApiOrg[]; base: string; challenges?: number; onInvite: () => void }) {
  const toast = useToast()
  const inbox = useApiData<OrgThread[]>(org ? `/orgs/${encodeURIComponent(org.slug)}/messages` : null)
  const { refresh: reloadInbox } = inbox
  useOrgMessageEvents((e) => {
    if (e.org === org?.slug) reloadInbox()
  })
  const { pathname } = useLocation()
  // Opening a conversation reads it: re-count when the page changes.
  useEffect(() => {
    if (pathname.includes('/messages')) reloadInbox()
  }, [pathname, reloadInbox])
  const counts: Record<string, number | undefined> = { challenges, members: org?.members, messages: inbox.data?.filter((t) => t.unread).length }
  const item = (to: string) => {
    const n = nav.find((x) => x.to === to)!
    const count = counts[to]
    return (
      <NavLink
        key={n.label}
        to={to ? `${base}/${to}` : base}
        end={!to}
        className={({ isActive }) =>
          cx(
            'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors',
            isActive ? 'bg-ink text-white' : 'text-slate hover:bg-ground hover:text-ink',
          )
        }
      >
        {({ isActive }) => (
          <>
            <n.icon size={18} className={isActive ? 'text-white' : 'text-slate group-hover:text-ink'} />
            <span className="flex-1">{n.label}</span>
            {count !== undefined && count > 0 && (
              <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold tabular', isActive ? 'bg-white/10 text-white' : to === 'messages' ? 'bg-cobalt text-white' : 'bg-ground text-slate')}>
                {count.toLocaleString('en-US')}
              </span>
            )}
          </>
        )}
      </NavLink>
    )
  }

  return (
    <div className="sticky top-24 flex max-h-[calc(100dvh-7rem)] flex-col gap-4 overflow-y-auto py-8 [scrollbar-width:thin]">
      <section className="rounded-3xl bg-surface p-4">
        <Identity org={org} managed={managed} />
        {org && (
          <Link to={`/orgs/${org.slug}`} className="mt-4 flex items-center justify-between rounded-xl bg-ground px-3 py-2 text-sm font-semibold text-slate transition-colors hover:text-ink">
            View public page <ArrowUpRight size={15} />
          </Link>
        )}
      </section>

      <nav aria-label="Organization" className="rounded-3xl bg-surface p-2">
        {groups.map((g) => (
          <div key={g.label} className="pb-1 not-first:mt-2 not-first:border-t not-first:border-line not-first:pt-2">
            <p className="px-3 pt-1 pb-1.5 text-xs font-semibold text-slate">{g.label}</p>
            <div className="space-y-0.5">{g.items.map(item)}</div>
          </div>
        ))}
        <div className="mt-2 border-t border-line pt-2">{item('settings')}</div>
      </nav>

      {org?.inviteCode && (
        <section className="rounded-3xl bg-ink p-4 text-white">
          <p className="text-xs font-semibold text-white/70">Invite code</p>
          <p className="mt-1.5 font-display text-2xl font-bold">{org.inviteCode}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}/join/${org.inviteCode}`)
                toast({ title: 'Invite link copied', inbox: false })
              }}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-white/10 text-sm font-semibold transition-colors hover:bg-white/20"
            >
              <Copy size={14} /> Copy link
            </button>
            <button
              type="button"
              onClick={onInvite}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-white text-sm font-semibold text-ink transition-colors hover:bg-white/90"
            >
              <UserPlus size={14} /> Invite
            </button>
          </div>
        </section>
      )}

    </div>
  )
}

/** Logo, name and your role. Switches between organizations you manage. */
function Identity({ org, managed }: { org: ApiOrg | null; managed: ApiOrg[] }) {
  const navigate = useNavigate()
  if (!org) {
    return (
      <span className="flex items-center gap-3">
        <Bone className="size-11 shrink-0 rounded-full" />
        <Bone className="h-5 w-32" />
      </span>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="shrink-0">
        <Avatar person={org.person} size={48} />
      </span>
      <span className="min-w-0">
        {managed.length < 2 ? (
          <span className="block truncate font-display text-lg font-bold">{org.name}</span>
        ) : (
          <Select
            look="compact"
            label="Organization"
            value={org.slug}
            onChange={(slug) => navigate(`/org/${slug}`)}
            options={managed.map((m) => ({ value: m.slug, label: m.name, hint: plural(m.members, 'member') }))}
          />
        )}
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate">
          {org.role && <Tag tone="cobalt">{org.role}</Tag>}
          <span>
            {org.members.toLocaleString('en-US')} {org.members === 1 ? 'member' : 'members'}
          </span>
        </span>
      </span>
    </span>
  )
}
