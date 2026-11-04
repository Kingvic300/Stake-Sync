import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { Person, ProofState, Provider } from '../data/types'
import { cx } from '../lib/format'
import { buttonClass, proofMeta, verifiedBy, type Size, type Variant } from '../lib/styles'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  /** In-app route */
  to?: string
  /** External or mailto link */
  href?: string
  /** Work is in progress: keeps the label, shows a sheen, ignores further taps */
  busy?: boolean
}

export function Button({ variant, size, to, href, busy, className, children, ...rest }: ButtonProps) {
  const cls = buttonClass(variant, size, cx(className, busy && 'is-busy'))
  if (href) {
    const external = /^https?:/.test(href)
    return (
      <a
        href={href}
        className={cls}
        onClick={rest.onClick as unknown as React.MouseEventHandler<HTMLAnchorElement>}
        {...(external && { target: '_blank', rel: 'noreferrer' })}
      >
        {children}
      </a>
    )
  }
  if (to) {
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    )
  }
  return (
    <button type="button" className={cls} aria-busy={busy || undefined} {...rest}>
      {children}
    </button>
  )
}

export function Avatar({ person, size = 36, src }: { person: Person; size?: number; src?: string }) {
  const initials = person.name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
  // Their photo wherever they appear; initials if there isn't one or it won't load.
  const photo = src ?? person.avatarUrl ?? undefined
  const [broken, setBroken] = useState<string | null>(null)
  if (photo && broken !== photo) {
    return (
      <img
        src={photo}
        alt=""
        aria-hidden
        width={size}
        height={size}
        loading="lazy"
        onError={() => setBroken(photo)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      aria-hidden
      className="inline-grid shrink-0 place-items-center rounded-full font-display font-semibold"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `oklch(90% 0.06 ${person.hue})`,
        color: `oklch(34% 0.11 ${person.hue})`,
      }}
    >
      {initials}
    </span>
  )
}

const marks: Record<Provider, ReactNode> = {
  Camera: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="3" r="1.6" />
      <path d="M3 8.5h4l2.5-2.5 3.5 1M7 8.5 5.5 13M9.5 6l1 7" />
    </g>
  ),
  Health: (
    <path fill="currentColor" d="M8 14.2 2.6 9C1.1 7.5 1.1 5 2.6 3.6a3.2 3.2 0 0 1 4.6 0L8 4.4l.8-.8a3.2 3.2 0 0 1 4.6 0c1.5 1.4 1.5 3.9 0 5.4L8 14.2Z" />
  ),
  Photo: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <rect x="1.5" y="3" width="13" height="10" rx="2" />
      <circle cx="8" cy="8" r="2.4" />
    </g>
  ),
  Reading: (
    <path fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" d="M8 4.2C6.6 3 4.4 2.6 1.8 2.8v9.6c2.6-.2 4.8.2 6.2 1.4 1.4-1.2 3.6-1.6 6.2-1.4V2.8C11.6 2.6 9.4 3 8 4.2Zm0 0v9.6" />
  ),
  GitHub: (
    <path
      fill="currentColor"
      d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
    />
  ),
  Solana: (
    <g fill="currentColor">
      <path d="M3.2 3h11l-2.4 2.4h-11z" />
      <path d="M3.2 6.8h11l-2.4 2.4h-11z" transform="matrix(-1 0 0 1 15.4 0)" />
      <path d="M3.2 10.6h11L11.8 13h-11z" />
    </g>
  ),
  LeetCode: (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 2.5 4 8l5.5 5.5" />
      <path d="M7 8h6.5" />
    </g>
  ),
  Codeforces: (
    <g fill="currentColor">
      <rect x="1.5" y="6" width="3.6" height="8.5" rx="1" />
      <rect x="6.2" y="1.5" width="3.6" height="13" rx="1" />
      <rect x="10.9" y="4" width="3.6" height="10.5" rx="1" />
    </g>
  ),
  WakaTime: (
    <g fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="8" cy="8" r="6.3" />
      <path d="M8 4.5V8l2.4 1.6" />
    </g>
  ),
  Duolingo: (
    <g fill="currentColor">
      <path d="M3 6.5C3 3.5 5.2 1.5 8 1.5s5 2 5 5V11a3.5 3.5 0 0 1-3.5 3.5h-3A3.5 3.5 0 0 1 3 11V6.5Z" />
      <circle cx="6" cy="7" r="1.5" fill="white" />
      <circle cx="10" cy="7" r="1.5" fill="white" />
      <path d="M7 9.5h2L8 11z" fill="oklch(80% 0.16 80)" />
    </g>
  ),
  'Chess.com': (
    <g fill="currentColor">
      <circle cx="8" cy="3.6" r="2.1" />
      <path d="M5.8 6.6h4.4L9.4 10H6.6zM4 12.2c0-1 .8-1.7 1.8-1.7h4.4c1 0 1.8.7 1.8 1.7v1.6H4z" />
    </g>
  ),
  Post: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4.2c0-1 .8-1.7 1.7-1.7h7.6c1 0 1.7.8 1.7 1.7v5.1c0 1-.8 1.7-1.7 1.7H7l-3 2.5V11h.2c-1 0-1.7-.8-1.7-1.7z" />
      <path d="M5.5 5.6h5M5.5 8h3" />
    </g>
  ),
  Friends: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="5.5" cy="5" r="2.2" />
      <circle cx="11" cy="6" r="1.8" />
      <path d="M1.8 13.5c.4-2.4 1.9-3.8 3.7-3.8s3.3 1.4 3.7 3.8M9.6 10c.4-.2.9-.3 1.4-.3 1.5 0 2.7 1.2 3 3.3" />
    </g>
  ),
  'Check-in': (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M8 14.5s4.8-4.3 4.8-8a4.8 4.8 0 0 0-9.6 0c0 3.7 4.8 8 4.8 8Z" />
      <circle cx="8" cy="6.4" r="1.7" />
    </g>
  ),
  YouTube: (
    <g>
      <rect x="1" y="3" width="14" height="10" rx="3" fill="currentColor" />
      <path d="M6.6 5.7v4.6L10.6 8z" fill="white" />
    </g>
  ),
  Twitch: (
    <g fill="currentColor">
      <path d="M2.8 1.5 2 4v9h3v1.8h1.8L8.6 13h2.6L14 10.2V1.5zm10 8.1-1.8 1.8H8.2l-1.6 1.6v-1.6H4.2V2.7h8.6z" />
      <path d="M10.3 4.6h1.2v3.6h-1.2zM7.2 4.6h1.2v3.6H7.2z" />
    </g>
  ),
  Steam: (
    <g fill="currentColor">
      <path d="M8 1a7 7 0 0 0-6.9 6l3.7 1.5a2 2 0 0 1 1.3-.4l1.7-2.4v-.1a2.7 2.7 0 1 1 2.7 2.7h-.1L8 10a2 2 0 0 1-4 .2l-2.6-1A7 7 0 1 0 8 1Z" />
      <circle cx="10.5" cy="5.6" r="1.6" />
    </g>
  ),
  Todoist: (
    <g>
      <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="currentColor" />
      <path d="m4.5 6 2 1.2 4.5-2.6M4.5 8.7l2 1.2 4.5-2.6M4.5 11.4l2 1.2 4.5-2.6" fill="none" stroke="white" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  ),
  Lichess: (
    <path
      fill="currentColor"
      d="M6.2 1.6c3.6-.3 7 2.4 7.3 6.3.2 2.4-.6 4.6-2 6.1H5.3c.2-1.6 1.1-2.7 2.3-3.6-1.5.2-2.6.9-3.5 1.6L2.6 10c.8-1.9 1.8-3.4 3.2-4.5L5 3.4z"
    />
  ),
}

const markColor: Record<Provider, string> = {
  Camera: 'text-[oklch(55%_0.17_160)]',
  Health: 'text-[oklch(60%_0.2_15)]',
  Photo: 'text-[oklch(50%_0.12_250)]',
  Reading: 'text-[oklch(55%_0.15_45)]',
  GitHub: 'text-ink',
  Solana: 'text-[oklch(55%_0.2_300)]',
  LeetCode: 'text-[oklch(65%_0.16_60)]',
  Codeforces: 'text-[oklch(55%_0.16_250)]',
  WakaTime: 'text-ink',
  Duolingo: 'text-[oklch(68%_0.19_135)]',
  'Chess.com': 'text-[oklch(62%_0.14_135)]',
  Lichess: 'text-ink',
  Post: 'text-[oklch(52%_0.15_255)]',
  Friends: 'text-[oklch(55%_0.15_300)]',
  'Check-in': 'text-[oklch(58%_0.18_25)]',
  YouTube: 'text-[oklch(58%_0.23_27)]',
  Twitch: 'text-[oklch(52%_0.2_295)]',
  Steam: 'text-[oklch(35%_0.05_250)]',
  Todoist: 'text-[oklch(60%_0.2_30)]',
}

export function ProviderMark({ provider, size = 16, tone = true }: { provider: Provider; size?: number; tone?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden
      className={cx('shrink-0', tone && markColor[provider])}
    >
      {marks[provider]}
    </svg>
  )
}

export function Providers({ providers, className }: { providers: Provider[]; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-2 text-sm text-slate', className)}>
      <span className="inline-flex -space-x-1">
        {providers.map((p) => (
          <span key={p} className="grid size-6 place-items-center rounded-full bg-surface ring-2 ring-ground">
            <ProviderMark provider={p} size={13} />
          </span>
        ))}
      </span>
      <span>Verified by {verifiedBy(providers)}</span>
    </span>
  )
}

export function ProofChip({ state }: { state: ProofState }) {
  const m = proofMeta[state]
  return (
    <span className={cx('inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-xs font-semibold', m.chip)}>
      {m.icon}
      {m.label}
    </span>
  )
}

export function Tag({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'gold' | 'cobalt' | 'ink' }) {
  const tones = {
    plain: 'bg-ink/[0.06] text-ink',
    gold: 'bg-gold-soft text-gold-ink',
    cobalt: 'bg-cobalt-soft text-cobalt-deep',
    ink: 'bg-ink text-white',
  }
  return (
    <span className={cx('inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs font-semibold whitespace-nowrap', tones[tone])}>
      {children}
    </span>
  )
}

export function Fact({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-sm text-slate">{label}</dt>
      <dd className="mt-0.5 font-display text-xl font-semibold tabular">{value}</dd>
      {sub && <dd className="text-sm text-slate">{sub}</dd>}
    </div>
  )
}

export function Panel({
  children,
  className,
  as: As = 'section',
  flush,
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div' | 'article' | 'aside'
  /** No inner padding, for panels whose rows run edge to edge */
  flush?: boolean
}) {
  return <As className={cx('rounded-3xl bg-surface ring-1 ring-line/70', !flush && 'p-5 sm:p-7', className)}>{children}</As>
}

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 pb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-bold sm:text-5xl">{title}</h1>
        {intro && <p className="mt-3 text-lg text-slate">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 sm:shrink-0">{actions}</div>}
    </header>
  )
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed',
        checked ? 'bg-cobalt' : 'bg-line',
      )}
    >
      <span
        className={cx(
          'inline-block size-5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      {hint && <span className="mt-0.5 block text-sm text-slate">{hint}</span>}
      <span className="mt-2 block">{children}</span>
    </label>
  )
}

