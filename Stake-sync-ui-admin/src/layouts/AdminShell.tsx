import {
  Banknote,
  MessagesSquare,
  Undo2,
  BadgeCheck,
  Building2,
  Camera,
  ClipboardList,
  History as HistoryIcon,
  Flag,
  Gauge,
  KeyRound,
  Landmark,
  LogOut,
  Menu,
  Scale,
  ScrollText,
  Search,
  Settings,
  ShieldAlert,
  Trophy,
  Users,
  X,
  type LucideIcon,
  HandCoins,
  Plug,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAdminAuth } from '../auth/context'
import { FINANCE_ROLES, LOG_ROLES, RISK_ROLES } from '../auth/roles'
import { Logo } from '../components/Logo'
import { ScrollToTop } from '../components/ScrollToTop'
import { Avatar } from '../components/ui'
import type { AdminChallenge, AdminUser } from '../data/admin'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useGSAP } from '../lib/gsap'
import { useAdminApi } from '../lib/useAdminApi'
import { useAdmin } from '../state/context'
import { useToast } from '../toast/context'

interface NavPage {
  to: string
  label: string
  count?: number
}

/** One sidebar entry. With `pages`, it's a section: the entry opens the first page, and a tab bar links the rest. */
interface NavItem extends NavPage {
  icon: LucideIcon
  pages?: NavPage[]
}

/** A sidebar entry made from pages the person can open; dropped when there are none. */
function section(label: string, icon: LucideIcon, pages: NavPage[]): NavItem[] {
  if (!pages.length) return []
  const count = pages.reduce((n, p) => n + (p.count ?? 0), 0)
  return [{ to: pages[0].to, label, icon, count, pages }]
}

const inSection = (n: NavItem, pathname: string) => (n.pages ?? [n]).some((p) => (p.to === '/' ? pathname === '/' : pathname === p.to || pathname.startsWith(`${p.to}/`)))

function useNav(): { title: string; items: NavItem[] }[] {
  const { disputes, reviews, risks, reports, approvals } = useAdmin()
  const { session } = useAdminAuth()
  const seesLogs = Boolean(session && LOG_ROLES.includes(session.role))
  const seesFinance = Boolean(session && FINANCE_ROLES.includes(session.role))
  const seesReviews = Boolean(session && ['Super admin', 'Moderator', 'Support'].includes(session.role))
  const seesReports = Boolean(session && ['Super admin', 'Moderator'].includes(session.role))
  const seesTeam = session?.role === 'Super admin'
  const seesAppeals = Boolean(session && RISK_ROLES.includes(session.role))
  const open = (s: string) => s !== 'Approved' && s !== 'Failure confirmed'
  const creditRequests = useAdminApi<{ id: string }[]>('/admin/credit-requests?status=pending').data
  const appeals = useAdminApi<{ id: string }[]>(seesAppeals ? '/admin/appeals?status=pending' : null).data
  const withdrawals = useAdminApi<{ status: string }[]>(seesFinance ? '/admin/withdrawals?status=open' : null).data
  const refunds = useAdminApi<{ id: string }[]>(seesFinance ? '/admin/refund-cases?status=open' : null).data
  return [
    { title: '', items: [{ to: '/', label: 'Overview', icon: Gauge }] },
    {
      title: 'Queues',
      items: [
        { to: '/disputes', label: 'Disputes', icon: Scale, count: disputes.filter((d) => open(d.status)).length },
        ...(seesReviews ? [{ to: '/reviews', label: 'Proof reviews', icon: Camera, count: reviews.length }] : []),
        ...(seesReports
          ? [
              { to: '/reports', label: 'Reports', icon: Flag, count: reports.length },
              { to: '/chats', label: 'Chats', icon: MessagesSquare },
            ]
          : []),
        { to: '/approvals', label: 'Approvals', icon: KeyRound, count: approvals.length },
        { to: '/credit-requests', label: 'Credit requests', icon: HandCoins, count: creditRequests?.length ?? 0 },
        ...(seesFinance
          ? [
              { to: '/withdrawals', label: 'Withdrawals', icon: Banknote, count: withdrawals?.length ?? 0 },
              { to: '/refunds', label: 'Refunds', icon: Undo2, count: refunds?.length ?? 0 },
            ]
          : []),
      ],
    },
    {
      title: 'Platform',
      items: [
        { to: '/users', label: 'Users', icon: Users },
        { to: '/challenges', label: 'Challenges', icon: Trophy },
        { to: '/organizations', label: 'Organizations', icon: Building2 },
        ...section('Integrations', Plug, [
          { to: '/health', label: 'Verification health' },
          { to: '/app-requests', label: 'App requests' },
        ]),
      ],
    },
    {
      title: 'Protect',
      items: [
        ...section('Security', ShieldAlert, [
          ...(seesLogs ? [{ to: '/security', label: 'Events' }, { to: '/blocked-ips', label: 'Blocked IPs' }] : []),
          ...(seesAppeals ? [{ to: '/appeals', label: 'Appeals', count: appeals?.length ?? 0 }] : []),
          { to: '/risk', label: 'Risk and Sybil', count: risks.filter((r) => r.status === 'Open').length },
        ]),
        ...(seesFinance
          ? section('Money', Landmark, [
              { to: '/escrow', label: 'Credits and settlements' },
              { to: '/revenue', label: 'Revenue' },
              { to: '/treasury', label: 'Treasury' },
            ])
          : []),
        ...(seesLogs
          ? section('Logs', ScrollText, [
              { to: '/logs', label: 'Server log' },
              { to: '/errors', label: 'Errors' },
            ])
          : []),
      ],
    },
    {
      title: 'Governance',
      items: [
        { to: '/history', label: 'History', icon: HistoryIcon },
        { to: '/audit', label: 'Audit log', icon: ClipboardList },
        ...(seesTeam ? [{ to: '/team', label: 'Team and roles', icon: BadgeCheck }, { to: '/settings', label: 'Settings', icon: Settings }] : []),
      ],
    },
  ]
}

/** The tab bar for a section's pages (Security, Money, Logs, Integrations), above the page. */
function SectionTabs() {
  const { pathname } = useLocation()
  const current = useNav()
    .flatMap((g) => g.items)
    .find((n) => n.pages && n.pages.length > 1 && inSection(n, pathname))
  if (!current?.pages) return null
  return (
    <nav aria-label={current.label} className="mx-auto max-w-[120rem] px-4 pt-6 sm:px-6 lg:px-12 2xl:px-16">
      <ul className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {current.pages.map((p) => (
          <li key={p.to}>
            <NavLink
              to={p.to}
              className={({ isActive }) =>
                cx('relative flex h-11 items-center gap-2 px-3 text-[15px] font-semibold whitespace-nowrap', isActive ? 'text-ink after:absolute after:inset-x-3 after:-bottom-px after:h-0.5 after:bg-ink' : 'text-slate hover:text-ink')
              }
            >
              {p.label}
              {!!p.count && <span className="tabular text-sm text-gold-ink">{p.count}</span>}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const groups = useNav()
  const { pathname } = useLocation()
  return (
    <nav aria-label="Admin" className="flex flex-col gap-6 px-3 py-5">
      {groups.map((g) => (
        <div key={g.title || 'top'}>
          {g.title && <div className="px-3 pb-1.5 text-xs font-semibold text-slate">{g.title}</div>}
          <ul className="space-y-0.5">
            {g.items.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.to === '/'}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      'flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] font-medium transition-colors',
                      isActive || (n.pages && inSection(n, pathname)) ? 'bg-ink text-white' : 'text-ink hover:bg-tile hover:text-ink',
                    )
                  }
                >
                  {({ isActive: exact }) => {
                    const isActive = exact || Boolean(n.pages && inSection(n, pathname))
                    return (
                    <>
                      <n.icon size={18} className={isActive ? 'text-white' : 'text-slate'} />
                      <span className="flex-1 truncate">{n.label}</span>
                      {!!n.count && (
                        <span
                          className={cx(
                            'grid min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold tabular',
                            isActive ? 'bg-white/10 text-white' : 'bg-gold-soft text-gold-ink',
                          )}
                        >
                          {n.count}
                        </span>
                      )}
                    </>
                    )
                  }}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/** ⌘K / Ctrl+K: jump to any page, user or challenge. */
function CommandPalette({ onClose }: { onClose: () => void }) {
  const groups = useNav()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const { reports } = useAdmin()
  const { data: users } = useAdminApi<AdminUser[]>(q.trim().length >= 2 ? `/admin/users?q=${encodeURIComponent(q.trim())}` : null)
  const { data: challenges } = useAdminApi<AdminChallenge[]>(q.trim().length >= 2 ? '/admin/challenges' : null)

  const items = [
    ...groups.flatMap((g) => g.items.flatMap((n) => (n.pages ? n.pages.map((p) => ({ label: p.label, hint: n.label, to: p.to })) : [{ label: n.label, hint: 'Page', to: n.to }]))),
    ...(users ?? []).map((u) => ({ label: u.person.name, hint: `User @${u.person.handle}`, to: `/users?u=${u.person.handle}` })),
    ...(challenges ?? []).map((c) => ({ label: c.title, hint: `Challenge, ${c.host}`, to: `/challenges?c=${c.id}` })),
    ...reports.map((r) => ({ label: `Report on @${r.author.handle}`, hint: r.reason, to: '/reports' })),
  ].filter((x) => `${x.label} ${x.hint}`.toLowerCase().includes(q.toLowerCase()))
  const shown = items.slice(0, 8)

  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from('[data-palette]', { y: -12, scale: 0.98, opacity: 0, duration: 0.22, ease: 'power3.out' })
    },
    { scope: root },
  )

  function go(to: string) {
    navigate(to)
    onClose()
  }

  return (
    <div ref={root} className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/60 p-4 pt-[12vh]-[2px]" onMouseDown={onClose}>
      <div
        data-palette
        role="dialog"
        aria-label="Search"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-3xl bg-surface shadow-(--shadow-sheet) ring-1 ring-line"
      >
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search size={18} className="text-slate" />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setI(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setI((x) => Math.min(x + 1, shown.length - 1))
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault()
                setI((x) => Math.max(x - 1, 0))
              }
              if (e.key === 'Enter' && shown[i]) go(shown[i].to)
              if (e.key === 'Escape') onClose()
            }}
            placeholder="Search pages, users, challenges"
            aria-label="Search"
            className="h-14 flex-1 bg-transparent text-[16px] outline-none"
          />
          <kbd className="rounded-md bg-ground px-1.5 py-0.5 text-xs text-slate">Esc</kbd>
        </div>
        <ul role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
          {shown.length === 0 && <li className="px-4 py-8 text-center text-slate">Nothing matches “{q}”.</li>}
          {shown.map((x, k) => (
            <li key={`${x.to}-${x.label}`} role="option" aria-selected={k === i}>
              <button
                type="button"
                onMouseEnter={() => setI(k)}
                onClick={() => go(x.to)}
                className={cx('flex w-full items-center justify-between gap-4 rounded-xl px-4 py-2.5 text-left', k === i && 'bg-ground')}
              >
                <span className="truncate font-semibold">{x.label}</span>
                <span className="shrink-0 text-sm text-slate">{x.hint}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function AdminShell() {
  const { session, signOut } = useAdminAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [drawer, setDrawer] = useState(false)
  const [palette, setPalette] = useState(false)
  const [menu, setMenu] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((v) => !v)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const me = { name: session?.name ?? 'Admin', handle: 'admin', hue: 250 }

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-line px-5">
          <Logo />
        </div>
        <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto">
          <Sidebar />
        </div>
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-label="Navigation">
          <div className="absolute inset-0 bg-ink/60" onClick={() => setDrawer(false)} />
          <div className="relative h-full w-72 overflow-y-auto bg-surface">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo />
              <button type="button" aria-label="Close menu" onClick={() => setDrawer(false)} className="grid size-9 place-items-center rounded-full hover:bg-tile">
                <X size={18} />
              </button>
            </div>
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6 lg:px-12 2xl:px-16">
          <button type="button" aria-label="Open menu" onClick={() => setDrawer(true)} className="grid size-10 place-items-center rounded-full hover:bg-tile lg:hidden">
            <Menu size={20} />
          </button>
          <button
            type="button"
            onClick={() => setPalette(true)}
            className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-ground px-3.5 text-left text-sm text-slate ring-1 ring-transparent transition-shadow hover:ring-line sm:max-w-sm"
          >
            <Search size={16} />
            <span className="flex-1 truncate">Search users, challenges, pages</span>
            <kbd className="hidden rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-line sm:inline">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
          <div className="relative">
            <button type="button" aria-haspopup="menu" aria-expanded={menu} aria-label="Admin menu" onClick={() => setMenu((v) => !v)} className="flex items-center gap-2 rounded-full p-1 pr-3 hover:bg-tile">
              <Avatar person={me} size={32} />
              <span className="hidden text-left text-sm leading-tight md:block">
                <span className="block font-semibold">{session?.name}</span>
                <span className="block text-slate">{session?.role}</span>
              </span>
            </button>
            {menu && (
              <div role="menu" className="absolute top-12 right-0 z-40 w-56 rounded-2xl bg-surface p-1.5 shadow-(--shadow-sheet)">
                <div className="px-3 py-2 text-sm">
                  <div className="font-semibold">{session?.email}</div>
                  <div className="text-slate">{session?.role}</div>
                </div>
                <div className="my-1 h-px bg-line" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    signOut()
                    navigate('/login')
                    toast({ tone: 'info', title: 'Signed out of admin' })
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold text-[oklch(52%_0.19_23)] hover:bg-miss-soft"
                >
                  <LogOut size={18} /> Sign out
                </button>
              </div>
            )}
          </div>
          </div>
        </header>
        <main id="main" key={pathname} className="min-w-0 flex-1 bg-ground">
          <SectionTabs />
          <Outlet />
        </main>
      </div>
      {palette && <CommandPalette onClose={() => setPalette(false)} />}
      <ScrollToTop />
    </div>
  )
}
