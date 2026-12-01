import { Link } from 'react-router'
import { cx } from '../lib/format'

/** `compact`: on narrow phones only the mark shows, so a crowded top bar still fits (Overview shows the name instead). */
export function Logo({ className, to = '/', invert, compact }: { className?: string; to?: string; invert?: boolean; compact?: boolean }) {
  return (
    <Link to={to} className={cx('inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap', className)} aria-label="Stake-Sync home">
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden>
        <rect width="32" height="32" rx="8" className={invert ? 'fill-white' : 'fill-ink'} />
        <rect x="7" y="7" width="8" height="8" rx="2" className="fill-cobalt" />
        <rect x="17" y="7" width="8" height="8" rx="2" className="fill-cobalt" />
        <rect x="7" y="17" width="8" height="8" rx="2" className="fill-cobalt" />
        <rect x="17" y="17" width="8" height="8" rx="2" className="fill-gold" />
      </svg>
      <span className={cx('font-display text-[19px] font-bold', compact && 'max-[419px]:sr-only')}>Stake-Sync</span>
    </Link>
  )
}
