import { Check, CloudOff, Heart, Scale, Snowflake, X } from 'lucide-react'
import type { ReactNode } from 'react'
import type { DayRecord, ProofState } from '../data/types'
import { cx, plural } from '../lib/format'
import { proofMeta } from '../lib/styles'

const sizes = {
  lg: 'gap-2 sm:gap-2.5',
  md: 'gap-1.5 sm:gap-2',
  sm: 'gap-[3px] dot-sm',
}

/** What sits inside each dot. Pending spins its ring and upcoming is a small point, so neither needs one. */
const icons: Partial<Record<ProofState, ReactNode>> = {
  verified: <Check strokeWidth={3.5} />,
  failed: <X strokeWidth={3.5} />,
  frozen: <Snowflake strokeWidth={2.75} />,
  disputed: <Scale strokeWidth={2.75} />,
  unavailable: <CloudOff strokeWidth={2.75} />,
}

/**
 * One day as a dot: filled with a tick when verified, a red ring with a cross when missed, a
 * spinning dashed ring while it's being checked, a small point for days still to come.
 * Styles live in index.css (.day-dot) so grids elsewhere can reuse them.
 */
export function DayDot({ state, today, label, className }: { state: ProofState; today?: boolean; label?: string; className?: string }) {
  return (
    <span data-state={state} title={label} className={cx('day-dot', today && 'is-today', className)}>
      {icons[state]}
    </span>
  )
}

interface Props {
  days: DayRecord[]
  today?: number
  size?: keyof typeof sizes
  columns?: number
  className?: string
}

/** The challenge calendar: one dot per day, styled by proof state. */
export function DayGrid({ days, today, size = 'md', columns = 10, className }: Props) {
  return (
    <ol
      className={cx('grid', sizes[size], className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      aria-label="Daily progress"
    >
      {days.map((d) => (
        <li
          key={d.day}
          data-day={d.day}
          data-state={d.state}
          title={`Day ${d.day}: ${d.day === today ? 'today, ' : ''}${proofMeta[d.state].label}`}
          className={cx('day-tile day-dot', d.day === today && 'is-today')}
        >
          {icons[d.state]}
          <span className="sr-only">
            Day {d.day}: {d.day === today ? 'today, ' : ''}
            {proofMeta[d.state].label}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function GridLegend({ states }: { states: ProofState[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate">
      {states.map((s) => (
        <li key={s} className="inline-flex items-center gap-1.5">
          <DayDot state={s} className="dot-sm size-4" />
          {s === 'unavailable' ? 'Provider down' : proofMeta[s].label}
        </li>
      ))}
    </ul>
  )
}

export function Strikes({
  total,
  used,
  size = 20,
  className,
}: {
  total: number
  used: number
  size?: number
  className?: string
}) {
  if (total === 0) return <span className="text-sm text-slate">No free strikes</span>
  const left = total - used
  return (
    <span
      className={cx('inline-flex items-center gap-1', className)}
      role="img"
      aria-label={`${left} of ${plural(total, 'strike')} left`}
    >
      {Array.from({ length: total }, (_, i) => {
        const alive = i < left
        return (
          <Heart
            key={i}
            data-heart={i}
            size={size}
            strokeWidth={2.2}
            className={cx('heart', alive ? 'fill-miss text-miss' : 'fill-transparent text-line')}
          />
        )
      })}
    </span>
  )
}
