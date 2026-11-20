import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useAuth, type Socials } from '../auth/context'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { reportError } from '../lib/report'
import { filledCount, parseHandle, rememberPromptSeen, SOCIAL_NETWORKS, SOCIAL_RULES, socialPromptDue, type SocialNetwork } from '../lib/socials'
import { inputClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button } from './ui'

const icons: Record<SocialNetwork, ReactNode> = {
  x: <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.73H5.58L16.67 19.2Z" fill="currentColor" />,
  linkedin: (
    <path
      d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"
      fill="currentColor"
    />
  ),
  instagram: (
    <g fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.6" cy="6.4" r="0.6" fill="currentColor" stroke="none" />
    </g>
  ),
}

export function SocialIcon({ network, size = 18 }: { network: SocialNetwork; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className="shrink-0">
      {icons[network]}
    </svg>
  )
}

type Draft = Record<SocialNetwork, string>

/** The three handle fields, their checks and saving. Shared by the prompt and the profile settings. */
function useSocialForm(layout = 'space-y-4') {
  const { session, refreshUser } = useAuth()
  const toast = useToast()
  const saved: Draft = { x: session?.socials?.x ?? '', linkedin: session?.socials?.linkedin ?? '', instagram: session?.socials?.instagram ?? '' }
  const [values, setValues] = useState<Draft>(saved)
  const [touched, setTouched] = useState<Partial<Record<SocialNetwork, boolean>>>({})
  const [busy, setBusy] = useState(false)

  const parsed = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, parseHandle(n, values[n])])) as Record<SocialNetwork, string | null>
  const invalid = SOCIAL_NETWORKS.filter((n) => parsed[n] === null)
  const dirty = SOCIAL_NETWORKS.some((n) => parsed[n] !== saved[n])
  const willHave: Socials = Object.fromEntries(SOCIAL_NETWORKS.map((n) => [n, parsed[n] || undefined]))

  /** Saves the handles. Resolves true when saved; shows why not otherwise. */
  async function save(extra: { socialPromptSeen?: boolean } = {}) {
    if (invalid.length) {
      setTouched(Object.fromEntries(invalid.map((n) => [n, true])))
      return false
    }
    setBusy(true)
    try {
      await api('/me', { method: 'PATCH', body: { xHandle: parsed.x, linkedinHandle: parsed.linkedin, instagramHandle: parsed.instagram, ...extra } })
      await refreshUser().catch((e) => reportError(e, { where: 'refresh after socials' }))
      setValues({ x: parsed.x ?? '', linkedin: parsed.linkedin ?? '', instagram: parsed.instagram ?? '' })
      setTouched({})
      toast({ title: 'Social links saved' })
      return true
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t save your social links', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      return false
    } finally {
      setBusy(false)
    }
  }

  const fields = (
    <div className={layout}>
      {SOCIAL_NETWORKS.map((n) => {
        const rule = SOCIAL_RULES[n]
        const bad = touched[n] && parsed[n] === null
        const id = `social-${n}`
        return (
          <div key={n}>
            <label htmlFor={id} className="text-sm font-semibold">
              {rule.label}
            </label>
            <div className="relative mt-2">
              <span className={cx('pointer-events-none absolute top-1/2 left-4 -translate-y-1/2', values[n] ? 'text-ink' : 'text-slate')}>
                <SocialIcon network={n} size={17} />
              </span>
              <input
                id={id}
                value={values[n]}
                onChange={(e) => setValues((v) => ({ ...v, [n]: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, [n]: true }))}
                placeholder={rule.placeholder}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="url"
                aria-invalid={bad || undefined}
                aria-describedby={bad ? `${id}-error` : undefined}
                className={cx(inputClass, 'pl-11', bad && 'ring-2 ring-miss focus:ring-miss')}
              />
            </div>
            {bad && (
              <p id={`${id}-error`} className="mt-1.5 text-sm text-miss">
                {rule.hint}
              </p>
            )}
          </div>
        )
      })}
    </div>
  )

  return { fields, save, busy, dirty, valid: invalid.length === 0, willHave }
}

/** Social links section for Profile → Settings. */
export function SocialLinksSection() {
  const form = useSocialForm('grid gap-4 lg:grid-cols-3 lg:items-start')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!form.dirty || form.busy) return
    await form.save()
  }

  return (
    <section className="rounded-3xl bg-surface p-6 lg:col-span-2">
      <h2 className="text-xl font-bold">Social links</h2>
      <p className="mt-1 text-sm text-slate">Your X, LinkedIn and Instagram. Paste a profile link or type the handle.</p>
      <form onSubmit={submit} className="mt-5">
        {form.fields}
        <div className="mt-5 flex justify-end">
          <Button type="submit" size="sm" disabled={!form.dirty} busy={form.busy}>
            Save links
          </Button>
        </div>
      </form>
    </section>
  )
}

function SocialPromptSheet({ onClose }: { onClose: (saved: boolean) => void }) {
  const form = useSocialForm()
  const have = filledCount(form.willHave)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (form.busy) return
    if (await form.save({ socialPromptSeen: true })) onClose(true)
  }

  return (
    <Sheet
      title="Add your socials"
      onClose={() => onClose(false)}
      width={460}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => onClose(false)}>
            Not now
          </Button>
          <Button type="submit" form="social-prompt" className="flex-1" disabled={!form.dirty} busy={form.busy}>
            Save
          </Button>
        </div>
      }
    >
      <p className="text-[15px] text-slate">Link your X, LinkedIn and Instagram so people can follow your progress. Add any you use; you can change them later in Profile → Settings.</p>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex h-1.5 flex-1 gap-1" aria-hidden>
          {SOCIAL_NETWORKS.map((n, i) => (
            <span key={n} className={cx('flex-1 rounded-full transition-colors', i < have ? 'bg-cobalt' : 'bg-line')} />
          ))}
        </div>
        <span className="text-sm text-slate tabular">{have} of 3 added</span>
      </div>
      <form id="social-prompt" onSubmit={submit} className="mt-5">
        {form.fields}
      </form>
    </Sheet>
  )
}

/**
 * Asks for X, LinkedIn and Instagram handles until all three are filled in.
 * Closing it snoozes it: 3 days with none added, 5 days with one, 7 days with two.
 */
export function SocialPrompt() {
  const { session, live } = useAuth()
  const { search } = useLocation()
  const [open, setOpen] = useState(false)
  // Closed during this visit: wait for the next due date even if the server didn't hear.
  const [closed, setClosed] = useState(false)
  // Not while they're on Profile → Settings, where the same form already is.
  const onSettings = new URLSearchParams(search).get('tab') === 'settings'
  const due = live && !closed && !onSettings && socialPromptDue(session)

  useEffect(() => {
    if (!due || open) return
    // Let the page settle first, so it doesn't land on top of the first paint.
    const t = window.setTimeout(() => setOpen(true), 2500)
    return () => window.clearTimeout(t)
  }, [due, open])

  function close(saved: boolean) {
    setOpen(false)
    setClosed(true)
    rememberPromptSeen(session?.username)
    // A save already told the server; a plain close says so here.
    if (!saved) api('/me', { method: 'PATCH', body: { socialPromptSeen: true } }).catch((e) => reportError(e, { where: 'snooze social prompt' }))
  }

  return open ? <SocialPromptSheet onClose={close} /> : null
}

/** Links to someone's X, LinkedIn and Instagram, for their public profile. Nothing when none are set. */
export function SocialLinks({ socials, className }: { socials?: { [K in SocialNetwork]?: string | null }; className?: string }) {
  const set = SOCIAL_NETWORKS.filter((n) => socials?.[n])
  if (!set.length) return null
  return (
    <ul className={cx('flex flex-wrap gap-2', className)} aria-label="Social links">
      {set.map((n) => {
        const h = socials![n]!
        return (
          <li key={n} className="min-w-0">
            <a
              href={SOCIAL_RULES[n].url(h)}
              target="_blank"
              rel="me noopener noreferrer"
              aria-label={`${SOCIAL_RULES[n].label}: ${h}`}
              className="inline-flex max-w-full items-center gap-2 rounded-full bg-ground py-1.5 pr-3.5 pl-2.5 text-sm font-semibold transition-colors hover:bg-tile focus-visible:outline-2"
            >
              <SocialIcon network={n} size={15} />
              <span className="truncate">{n === 'linkedin' ? h : `@${h}`}</span>
            </a>
          </li>
        )
      })}
    </ul>
  )
}
