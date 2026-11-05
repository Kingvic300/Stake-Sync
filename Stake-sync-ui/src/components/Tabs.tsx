import { useRef, type ReactNode } from 'react'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useGSAP } from '../lib/gsap'

interface Props<T extends string> {
  tabs: { id: T; label: string; count?: number; icon?: ReactNode }[]
  active: T
  onChange: (id: T) => void
  label: string
}

/**
 * Segmented tabs: a pill slides behind the selected one. Scrolls sideways on narrow screens, and the
 * selected tab is scrolled into view. Arrow keys move between tabs.
 */
export function Tabs<T extends string>({ tabs, active, onChange, label }: Props<T>) {
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)

  useGSAP(
    () => {
      const el = root.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`)
      if (!el || !pill.current) return
      const to = { x: el.offsetLeft, width: el.offsetWidth }
      if (prefersMotion() && pill.current.dataset.ready) {
        gsap.to(pill.current, { ...to, duration: 0.35, ease: 'power3.out' })
      } else {
        gsap.set(pill.current, to)
        pill.current.dataset.ready = '1'
      }
      // Bring the selected tab into view sideways only; never scroll the page.
      const sc = root.current?.parentElement
      if (sc && sc.scrollWidth > sc.clientWidth) {
        const left = el.offsetLeft - 16
        const right = el.offsetLeft + el.offsetWidth + 16 - sc.clientWidth
        if (left < sc.scrollLeft) sc.scrollTo({ left, behavior: prefersMotion() ? 'smooth' : 'auto' })
        else if (right > sc.scrollLeft) sc.scrollTo({ left: right, behavior: prefersMotion() ? 'smooth' : 'auto' })
      }
    },
    { scope: root, dependencies: [active, tabs.length] },
  )

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = tabs.findIndex((t) => t.id === active)
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
    onChange(next.id)
    root.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus()
  }

  return (
    <div className="max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div ref={root} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="relative inline-flex gap-1 rounded-2xl bg-surface p-1 ring-1 ring-line/70">
        <span ref={pill} aria-hidden className="absolute top-1 bottom-1 left-0 w-0 rounded-xl bg-ink shadow-sm" />
        {tabs.map((t) => {
          const on = t.id === active
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              data-tab={t.id}
              aria-selected={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(t.id)}
              className={cx(
                'relative z-[1] inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold whitespace-nowrap transition-colors duration-200',
                on ? 'text-white' : 'text-slate hover:bg-ground hover:text-ink',
              )}
            >
              {t.icon && <span className={cx('shrink-0', on ? 'text-white/85' : 'text-slate')}>{t.icon}</span>}
              {t.label}
              {t.count !== undefined && (
                <span className={cx('min-w-6 rounded-full px-1.5 text-center text-xs leading-5 font-semibold tabular', on ? 'bg-white/15 text-white' : 'bg-ground text-slate')}>{t.count}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
