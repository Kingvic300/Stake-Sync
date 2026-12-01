import { Banknote, Building2, Compass, Gift, House, LayoutGrid, Plus, Trophy, Wallet } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { FlaggedNotice } from '../components/AccountStanding'
import { Logo } from '../components/Logo'
import { ReconnectPrompt } from '../components/ReconnectPrompt'
import { ScrollToTop } from '../components/ScrollToTop'
import { SocialPrompt } from '../components/SocialHandles'
import { cx, crNum } from '../lib/format'
import { useLedger } from '../state/ledger-context'
import { AccountMenu } from './AccountMenu'
import { NotificationsMenu } from './NotificationsMenu'
import { Assistant } from '../components/Assistant'
import { ThemeToggle } from '../components/ThemeToggle'

const nav = [
  { to: '/overview', label: 'Overview', short: 'Home', icon: House },
  { to: '/dashboard', label: 'My challenges', short: 'Mine', icon: LayoutGrid },
  { to: '/create', label: 'Create', icon: Plus },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy, desktopOnly: true },
  { to: '/orgs', label: 'Organizations', icon: Building2, desktopOnly: true },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
]

export function AppShell() {
  const ledger = useLedger()
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-ink focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-ground">
        <div className="mx-auto flex h-16 max-w-[120rem] items-center gap-2 px-4 sm:gap-6 sm:px-6 lg:px-12 2xl:px-16">
          <Logo to="/overview" compact />
          <nav aria-label="Main" className="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1">
            {nav.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) =>
                  cx(
                    'rounded-lg px-3 py-2 text-[15px] font-semibold whitespace-nowrap transition-colors',
                    isActive ? 'bg-tile text-ink' : 'text-slate hover:text-ink',
                  )
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
            {/* Both kinds of credits, each in its own colour and icon: blue banknote = bought, gold gift = welcome. */}
            <Link
              to="/wallet"
              aria-label={`${crNum(ledger.creditsBought)} bought credits, ${crNum(ledger.creditsWelcome, 'welcome')} welcome credits. Open wallet`}
              title={`${crNum(ledger.creditsBought)} bought credits (withdrawable) · ${crNum(ledger.creditsWelcome, 'welcome')} welcome credits (play money)`}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface px-2.5 text-[13px] font-semibold whitespace-nowrap ring-1 ring-line transition-shadow hover:ring-slate sm:gap-2.5 sm:px-3 sm:pr-4 sm:text-sm"
            >
              <span className="inline-flex items-center gap-1 text-cobalt-deep">
                <Banknote size={15} className="text-cobalt" aria-hidden />
                <span className="tabular">{crNum(ledger.creditsBought)}</span>
              </span>
              <span className="h-4 w-px bg-line" aria-hidden />
              <span className="inline-flex items-center gap-1 text-gold-ink">
                <Gift size={14} className="text-gold" aria-hidden />
                <span className="tabular">{crNum(ledger.creditsWelcome, 'welcome')}</span>
              </span>
            </Link>
            <ThemeToggle className="max-[419px]:hidden" />
            <NotificationsMenu />
            <AccountMenu />
          </div>
        </div>
      </header>
      <FlaggedNotice />

      <main id="main" className="flex-1 pb-24 lg:pb-12">
        <Outlet />
      </main>
      <Assistant raised />
      <ReconnectPrompt />
      <SocialPrompt />

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {nav.filter((n) => !('desktopOnly' in n)).map((n) => (
            <li key={n.to}>
              <NavLink
                to={n.to}
                className={({ isActive }) =>
                  cx(
                    'flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold',
                    isActive ? 'text-cobalt' : 'text-slate',
                  )
                }
              >
                {n.to === '/create' ? (
                  // Raised above the bar: the one action that starts something new.
                  <span className="grid size-12 -translate-y-4 place-items-center rounded-2xl bg-ink text-white shadow-lg ring-4 ring-surface transition-transform active:scale-95">
                    <n.icon size={22} />
                    <span className="sr-only">{n.label}</span>
                  </span>
                ) : (
                  <>
                    <n.icon size={21} />
                    {'short' in n && n.short ? n.short : n.label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <ScrollToTop />
    </div>
  )
}
