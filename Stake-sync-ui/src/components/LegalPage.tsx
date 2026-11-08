import { ArrowUpRight, Mail } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { cx } from '../lib/format'
import { ScrollTrigger, useGSAP } from '../lib/gsap'
import { Select } from './Select'

export interface LegalSection {
  id: string
  title: string
  body: ReactNode
}

const DOCS = [
  { id: 'terms', to: '/terms', label: 'Terms and Conditions' },
  { id: 'privacy', to: '/privacy', label: 'Privacy Policy' },
] as const

/**
 * Long-form legal document across the full page width: a header with the key points as cards,
 * then a sticky contents list (a select on phones) beside numbered sections. Each section puts its
 * heading in its own column so the text keeps a readable line length on wide screens. The
 * contents entry for the section in view is highlighted.
 */
export function LegalPage({
  doc,
  title,
  summary,
  highlights,
  sections,
}: {
  doc: (typeof DOCS)[number]['id']
  title: string
  summary: ReactNode
  /** The short version, as a few cards in the header. */
  highlights: { title: string; body: string }[]
  sections: LegalSection[]
}) {
  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(sections[0].id)
  const other = DOCS.find((d) => d.id !== doc)!

  useGSAP(
    () => {
      sections.forEach((s) => {
        ScrollTrigger.create({
          trigger: `#${s.id}`,
          start: 'top 30%',
          end: 'bottom 30%',
          onToggle: (self) => self.isActive && setActive(s.id),
        })
      })
    },
    { scope: root },
  )

  function jump(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    history.replaceState(null, '', `#${id}`)
  }

  const index = sections.findIndex((s) => s.id === active)

  return (
    <div ref={root}>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 pt-10 pb-12 sm:px-6 md:pt-16 md:pb-16 lg:px-12 2xl:px-16">
          <nav aria-label="Legal documents" className="inline-flex rounded-full bg-ground p-1">
            {DOCS.map((d) => (
              <Link
                key={d.id}
                to={d.to}
                aria-current={d.id === doc ? 'page' : undefined}
                className={cx('rounded-full px-4 py-2 text-sm font-semibold transition-colors', d.id === doc ? 'bg-ink text-white' : 'text-slate hover:text-ink')}
              >
                {d.label}
              </Link>
            ))}
          </nav>

          <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
            <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] leading-[1] font-extrabold">{title}</h1>
            <p className="text-lg text-slate sm:text-xl">{summary}</p>
          </div>

          <ul className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {highlights.map((h, i) => (
              <li key={h.title} className="rounded-3xl bg-ground p-5 sm:p-6">
                <span className="font-display text-sm font-semibold text-cobalt tabular">{String(i + 1).padStart(2, '0')}</span>
                <h2 className="mt-2 font-sans text-lg font-semibold">{h.title}</h2>
                <p className="mt-1 text-[15px] text-slate">{h.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div className="mx-auto grid max-w-[120rem] grid-cols-[minmax(0,1fr)] gap-10 px-4 pt-10 pb-24 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-14 lg:px-12 lg:pt-14 2xl:grid-cols-[18rem_minmax(0,1fr)] 2xl:px-16">
        <nav aria-label="Contents" className="lg:sticky lg:top-24 lg:self-start">
          <label className="lg:hidden">
            <span className="text-sm font-semibold">Jump to section</span>
            <Select
              label="Jump to section"
              value={active}
              onChange={jump}
              className="mt-2"
              options={sections.map((s, i) => ({ value: s.id, label: `${i + 1}. ${s.title}` }))}
            />
          </label>
          <div className="hidden lg:block">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">Contents</span>
              <span className="text-xs text-slate tabular">
                {index + 1} of {sections.length}
              </span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-tile">
              <span className="block h-full rounded-full bg-cobalt transition-[width] duration-300" style={{ width: `${((index + 1) / sections.length) * 100}%` }} />
            </div>
            <ol className="mt-4 space-y-0.5">
              {sections.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      jump(s.id)
                    }}
                    aria-current={active === s.id ? 'location' : undefined}
                    className={cx(
                      'flex gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
                      active === s.id ? 'bg-surface font-semibold text-ink ring-1 ring-line' : 'text-slate hover:bg-surface hover:text-ink',
                    )}
                  >
                    <span className={cx('w-5 shrink-0 tabular', active === s.id ? 'text-cobalt' : 'text-slate')}>{i + 1}</span>
                    <span className="min-w-0">{s.title}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <article className="min-w-0">
          {sections.map((s, i) => (
            <section
              key={s.id}
              id={s.id}
              className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-4 border-t border-line py-10 first:border-t-0 first:pt-0 xl:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] xl:gap-12"
            >
              <h2 className="text-2xl font-bold xl:sticky xl:top-24 xl:self-start">
                <span className="block font-display text-sm font-semibold text-cobalt tabular">{String(i + 1).padStart(2, '0')}</span>
                {s.title}
              </h2>
              <div className="legal max-w-[78ch] space-y-4 text-[17px] leading-relaxed text-ink">{s.body}</div>
            </section>
          ))}

          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 rounded-3xl bg-ink p-6 text-white sm:p-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
            <div>
              <h2 className="font-sans text-xl font-semibold">Questions about this document?</h2>
              <p className="mt-1 text-white/70">Email us and a person will reply. We usually answer within two working days.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="mailto:stakesync2@gmail.com"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-gold px-5 text-[15px] font-semibold text-ink transition-opacity hover:opacity-90"
              >
                <Mail size={18} /> stakesync2@gmail.com
              </a>
              <Link to={other.to} className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-white ring-1 ring-white/15 hover:bg-white/10">
                {other.label} <ArrowUpRight size={18} />
              </Link>
            </div>
          </div>
        </article>
      </div>
    </div>
  )
}
