import { ArrowLeft, Flag, HandCoins, LayoutDashboard, Megaphone, Settings, Users } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate, useParams } from 'react-router'
import { Logo } from '../components/Logo'
import { RetryPanel } from '../components/RetryPanel'
import { ScrollToTop } from '../components/ScrollToTop'
import { Select } from '../components/Select'
import { Bone, OrgSectionSkeleton } from '../components/Skeleton'
import { Avatar, Button, Tag } from '../components/ui'
import { cx } from '../lib/format'
import { useApiData } from '../lib/useApiData'
import { canManage, useMyOrgs, type ApiOrg } from '../lib/useMyOrgs'
import type { Dashboard, OrgSheet, OrgWorkspace } from '../pages/org/context'
import { ExportSheet, InviteSheet } from '../pages/org/OrgSheets'
import { AccountMenu } from './AccountMenu'
import { NotificationsMenu } from './NotificationsMenu'

const nav = [
  { to: '', label: 'Overview', icon: LayoutDashboard },
  { to: 'challenges', label: 'Challenges', icon: Flag },
  { to: 'members', label: 'Members', icon: Users },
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
      <header className="sticky top-0 z-30 border-b border-line/80 bg-ground/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[120rem] items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-12 2xl:px-16">
          <Logo to="/overview" />
          <span className="hidden h-6 w-px bg-line sm:block" aria-hidden />
          <span className="hidden text-sm font-semibold tracking-wide text-slate uppercase sm:block">Organization</span>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/overview"
              className="inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap text-slate transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <ArrowLeft size={16} />
              <span className="hidden sm:inline">Back to personal</span>
              <span className="sm:hidden">Personal</span>
            </Link>
            <NotificationsMenu />
            <AccountMenu />
          </div>
        </div>
        {!denied && (
          <div className="border-t border-line/80 lg:hidden">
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
            <div className="sticky top-16 py-8">
              <Identity org={org} managed={managed} />
              <nav aria-label="Organization" className="mt-6 space-y-0.5">
                {nav.map((n) => (
                  <NavLink
                    key={n.label}
                    to={n.to ? `${base}/${n.to}` : base}
                    end={!n.to}
                    className={({ isActive }) =>
                      cx(
                        'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition-colors',
                        isActive ? 'bg-ink/[0.06] text-ink' : 'text-slate hover:bg-ink/[0.03] hover:text-ink',
                      )
                    }
                  >
                    <n.icon size={18} /> {n.label}
                  </NavLink>
                ))}
              </nav>
              {org?.inviteCode && (
                <button
                  type="button"
                  onClick={() => setSheet('invite')}
                  className="mt-6 w-full rounded-2xl bg-surface p-4 text-left ring-1 ring-line/70 transition-shadow hover:ring-slate/40"
                >
                  <span className="block text-xs font-semibold text-slate">Invite code</span>
                  <span className="mt-1 block font-display text-xl font-bold tracking-wider">{org.inviteCode}</span>
                </button>
              )}
            </div>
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
        </div>
      )}

      {d && sheet === 'invite' && <InviteSheet o={d.org} onClose={() => setSheet(null)} />}
      {d && sheet === 'export' && <ExportSheet o={d.org} list={d.challenges} onClose={() => setSheet(null)} />}
      <ScrollToTop />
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
        <Avatar person={org.person} size={44} />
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
            options={managed.map((m) => ({ value: m.slug, label: m.name, hint: `${m.members.toLocaleString('en-US')} members` }))}
          />
        )}
        {org.role && (
          <span className="mt-1 block">
            <Tag tone="cobalt">{org.role}</Tag>
          </span>
        )}
      </span>
    </span>
  )
}
