import { Check, ChevronLeft, Sprout, Wallet } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { useAuth, type WalletPath } from '../../auth/context'
import { AddMoney } from '../../components/AddMoney'
import { ConnectProviderSheet } from '../../components/ConnectProvider'
import { ComingSoonTag } from '../../components/ComingSoonTag'
import { useComingSoon } from '../../lib/comingSoon'
import { isLinked } from '../../lib/connections'
import { Button, Field, ProviderMark } from '../../components/ui'
import { categories } from '../../data/categories'
import type { Category, Provider } from '../../data/types'
import { cx } from '../../lib/format'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
import { takeNext } from '../../lib/next'
import { ApiError } from '../../lib/api'
import { embeddedWalletsEnabled } from '../../lib/payments'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'
import { useLedger } from '../../state/ledger-context'

// Goals first, so the apps we ask for match them. Money comes last: free challenges don't need it.
type Step = 'profile' | 'interests' | 'accounts' | 'experience' | 'money'
const order: Step[] = ['profile', 'interests', 'accounts', 'experience', 'money']

/** Apps people can connect here, and what each one proves. */
const TOOLS: Partial<Record<Provider, string>> = {
  Duolingo: 'Your daily streak and XP',
  'Chess.com': 'Games you play and win',
  Lichess: 'Games you play and win',
  GitHub: 'Commits, pull requests and releases',
  LeetCode: 'Accepted submissions',
  Codeforces: 'Accepted solutions and problem ratings',
  WakaTime: 'Minutes of coding a day',
  Post: 'Daily posts on X, LinkedIn, Bluesky or TikTok',
  YouTube: 'Uploads and Shorts on your channel',
  Todoist: 'Tasks you finish',
}

/** Which apps matter for each goal. Goals that aren't listed use the camera, health data or photos. */
const TOOLS_FOR: Partial<Record<Category, Provider[]>> = {
  Coding: ['GitHub', 'LeetCode', 'Codeforces', 'WakaTime', 'Post'],
  Web3: ['GitHub', 'Post'],
  Building: ['GitHub', 'WakaTime', 'Post'],
  'Content Creation': ['Post', 'YouTube'],
  Productivity: ['Todoist'],
  Writing: ['Post'],
  Social: ['Post'],
  Learning: ['Duolingo', 'LeetCode'],
  Languages: ['Duolingo'],
  Gaming: ['Chess.com', 'Lichess'],
}

function toolsFor(interests: Category[]): Provider[] {
  if (!interests.length) return ['Duolingo', 'Chess.com', 'GitHub', 'LeetCode']
  return [...new Set(interests.flatMap((c) => TOOLS_FOR[c] ?? []))]
}

export function Onboarding() {
  const { session, live, completeOnboarding, updateProfile } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  // Progress lives in the URL too, so opening this page in a wallet app's browser picks up the same step.
  const [params, setParams] = useSearchParams()
  const [step, setStep] = useState<Step>(() => {
    const s = params.get('step') as Step
    return order.includes(s) && (s !== 'money' || params.get('path')) ? s : 'profile'
  })
  const [name, setName] = useState(session?.name ?? '')
  const [username, setUsername] = useState(session?.username ?? (session?.email.split('@')[0] ?? '').toLowerCase().replace(/[^a-z0-9_]/g, ''))
  const [bio, setBio] = useState(session?.bio ?? '')
  const [path, setPath] = useState<WalletPath | null>(() => {
    const p = params.get('path')
    return p === 'connect' || p === 'local' ? p : null
  })
  const [interests, setInterests] = useState<Category[]>(() =>
    (params.get('interests')?.split(',') ?? []).filter((c): c is Category => (categories as string[]).includes(c)),
  )
  const [linked, setLinked] = useState<string[]>(session?.connected ?? [])
  const [funded, setFunded] = useState(false)
  const [connecting, setConnecting] = useState<Provider | null>(null)
  const [saving, setSaving] = useState(false)
  const [profileError, setProfileError] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const dir = useRef(1)
  const index = order.indexOf(step)
  // Credits only until mainnet: no wallet or money steps, since joining never touches a wallet.
  const { realMoney } = useLedger()
  const shown = realMoney ? order : order.slice(0, 3)

  useGSAP(
    () => {
      gsap.to('[data-progress]', { scaleX: (index + 1) / shown.length, duration: prefersMotion() ? 0.5 : 0, ease: 'power3.out' })
      if (!prefersMotion()) return
      gsap.from('[data-step] > *', {
        x: 28 * dir.current,
        autoAlpha: 0,
        duration: 0.45,
        stagger: 0.05,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility',
      })
    },
    { scope: root, dependencies: [step] },
  )

  useEffect(() => {
    const next = new URLSearchParams({ step, ...(path ? { path } : {}), ...(interests.length ? { interests: interests.join(',') } : {}) })
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
  }, [step, path, interests, params, setParams])

  function go(next: Step) {
    dir.current = order.indexOf(next) > index ? 1 : -1
    setStep(next)
  }

  function finish() {
    completeOnboarding(path ?? 'local', interests)
    navigate(takeNext() ?? '/overview', { replace: true })
  }

  const first = name.trim().split(' ')[0]
  const usernameOk = /^[a-z0-9_]{3,20}$/.test(username)

  // Every step's primary action lives in the same pinned footer, so it never moves.
  const primary: { label: string; disabled?: boolean; form?: string } = {
    profile: { label: saving ? 'Saving' : 'Continue', disabled: !name.trim() || !usernameOk, form: 'profile-form' },
    interests: { label: interests.length ? 'Continue' : 'Skip for now' },
    accounts: { label: linked.length > (session?.connected?.length ?? 0) ? 'Continue' : 'Skip for now' },
    experience: { label: 'Continue', disabled: !path },
    money: { label: funded ? 'Go to my dashboard' : 'Skip for now' },
  }[step]

  function onPrimary() {
    if (step === 'interests') go('accounts')
    else if (step === 'accounts') {
      if (realMoney) go('experience')
      else finish()
    }
    else if (step === 'experience') go('money')
    else if (step === 'money') finish()
  }

  const tools = toolsFor(interests)
  const comingSoon = useComingSoon()

  return (
    <div ref={root} className="flex min-h-[calc(100dvh-5.75rem)] flex-col">
      <div className="mb-8 flex items-center gap-3">
        {index > 0 ? (
          <button
            type="button"
            onClick={() => go(order[index - 1])}
            aria-label="Back"
            className="-ml-2 grid size-9 place-items-center rounded-full text-slate hover:bg-ink/5 hover:text-ink"
          >
            <ChevronLeft size={20} />
          </button>
        ) : null}
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-tile" role="progressbar" aria-valuemin={1} aria-valuemax={shown.length} aria-valuenow={index + 1} aria-label={`Step ${index + 1} of ${shown.length}`}>
          <span data-progress className="block h-full origin-left scale-x-0 rounded-full bg-cobalt" />
        </div>
        <span className="text-sm text-slate tabular">
          {index + 1} of {shown.length}
        </span>
      </div>

      <div data-step key={step}>
        {step === 'profile' && (
          <form
            id="profile-form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim() || !usernameOk || saving) return
              setSaving(true)
              setProfileError(false)
              try {
                await updateProfile({ name: name.trim(), username, bio: bio.trim() || undefined })
                go('experience')
              } catch (err) {
                setProfileError(true)
                toast({ tone: 'error', title: err instanceof ApiError ? err.message : 'We couldn’t save that. Please try again.', inbox: false })
              } finally {
                setSaving(false)
              }
            }}
          >
            <h1 className="text-4xl font-bold">What should we call you?</h1>
            <p className="mt-3 text-slate">This is how you’ll appear on leaderboards and in challenge chats.</p>
            <div className="mt-8 space-y-4">
              <Field label="Your name">
                <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={inputClass} />
              </Field>
              <Field label="Username" hint="3 to 20 letters, numbers or underscores">
                <div className="relative">
                  <span className="absolute top-1/2 left-4 -translate-y-1/2 text-slate">@</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    autoComplete="username"
                    aria-invalid={!usernameOk || profileError}
                    className={cx(inputClass, 'pl-9', profileError && 'ring-miss')}
                  />
                </div>
              </Field>
              <Field label="Short bio" hint="Optional. You can change it later.">
                <textarea
                  rows={2}
                  maxLength={160}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="What you’re working on, in a line"
                  className={cx(inputClass, 'resize-none')}
                />
              </Field>
            </div>
          </form>
        )}

        {step === 'experience' && (
          <>
            <h1 className="text-4xl font-bold">Last thing, {first}. Have you used a crypto wallet before?</h1>
            <p className="mt-3 text-slate">
              Stakes are in USDC, a digital US dollar you can buy on any exchange. You only need this to put money on a challenge; free ones work
              without it. We’ll set you up either way.
            </p>
            <div className="mt-8 space-y-3">
              <Choice
                icon={<Wallet size={22} />}
                title="Yes, I have a crypto wallet"
                body="Connect Phantom, Solflare or Backpack and top up from it."
                selected={path === 'connect'}
                onClick={() => setPath('connect')}
              />
              <Choice
                icon={<Sprout size={22} />}
                title="No, I’m new to this"
                body={
                  live && !embeddedWalletsEnabled
                    ? 'You’ll connect a free wallet app to hold your balance, then send it USDC from an exchange.'
                    : 'We’ll set up your balance for you. Then send it USDC from any exchange.'
                }
                selected={path === 'local'}
                onClick={() => setPath('local')}
              />
            </div>
          </>
        )}

        {step === 'money' && path && (
          <>
            <h1 className="text-4xl font-bold">{path === 'connect' ? 'Connect your wallet' : 'Add money to your account'}</h1>
            {path === 'local' && (!live || !!session?.wallets?.length) && (
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-calm">
                <Check size={16} strokeWidth={3} /> {live ? 'Your wallet is linked.' : 'Your Stake-Sync wallet is ready.'} Only you can move what’s in it.
              </p>
            )}
            <div className="mt-6">
              <AddMoney path={path} onSuccess={() => setFunded(true)} />
            </div>
          </>
        )}

        {step === 'interests' && (
          <>
            <h1 className="text-4xl font-bold">Hi {first}. What are you locking in on?</h1>
            <p className="mt-3 text-slate">Pick a few. We’ll show you challenges that fit, and only ask for the apps that matter.</p>
            <div className="mt-8 flex flex-wrap gap-2">
              {categories.map((c) => {
                const on = interests.includes(c)
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setInterests((v) => (on ? v.filter((x) => x !== c) : [...v, c]))}
                    className={cx(
                      'inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold ring-1 ring-inset transition-colors',
                      on ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate/40',
                    )}
                  >
                    {on && <Check size={15} strokeWidth={3} />}
                    {c}
                  </button>
                )
              })}
            </div>
          </>
        )}

        {step === 'accounts' && (
          <>
            <h1 className="text-4xl font-bold">{tools.length ? 'Got any of these?' : 'Nothing to connect'}</h1>
            <p className="mt-3 text-slate">
              {tools.length
                ? 'Connect what you already use and those challenges check themselves. It’s optional: you can skip this and connect later, only when a challenge needs it.'
                : 'Your goals are checked with your phone (camera, steps or location), a photo, or friends confirming your day, so there’s no app to link.'}
            </p>
            {tools.length > 0 && (
              <ul className="mt-8 space-y-2">
                {tools.map((p) => {
                  const on = isLinked(p, linked)
                  return (
                    <li key={p} className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5 ring-1 ring-line">
                      <ProviderMark provider={p} size={22} />
                      <div className="flex-1">
                        <div className="font-semibold">{p === 'Post' ? 'X, LinkedIn, Bluesky or TikTok' : p}</div>
                        <div className="text-sm text-slate">{TOOLS[p]}</div>
                      </div>
                      {on ? (
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-calm">
                          <Check size={16} strokeWidth={3} /> Connected
                        </span>
                      ) : comingSoon(p) ? (
                        <ComingSoonTag />
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setConnecting(p)}>
                          Connect
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="mt-4 text-sm text-slate">
              We only read what a challenge checks, never your password. Each account can be linked to one Stake-Sync profile.
              {tools.length > 0 && ' Anything else is checked by your phone’s location, a photo, or friends confirming your day.'}
            </p>
            {connecting && (
              <ConnectProviderSheet provider={connecting} onClose={() => setConnecting(null)} onConnected={(x) => setLinked((v) => [...v, x])} />
            )}
          </>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 mt-auto bg-ground/95 px-4 pt-6 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
        <Button
          type={primary.form ? 'submit' : 'button'}
          form={primary.form}
          className="w-full"
          size="lg"
          disabled={primary.disabled}
          busy={step === 'profile' && saving}
          onClick={primary.form ? undefined : onPrimary}
        >
          {primary.label}
        </Button>
      </div>
    </div>
  )
}

function Choice({ icon, title, body, selected, onClick }: { icon: ReactNode; title: string; body: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'flex w-full items-start gap-4 rounded-2xl p-5 text-left ring-1 ring-inset transition-[background-color,box-shadow]',
        selected ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'bg-surface ring-line hover:ring-slate/40',
      )}
    >
      <span className={cx('grid size-11 shrink-0 place-items-center rounded-xl', selected ? 'bg-cobalt text-white' : 'bg-ground text-ink')}>
        {icon}
      </span>
      <span>
        <span className="block text-lg font-semibold">{title}</span>
        <span className="mt-0.5 block text-[15px] text-slate">{body}</span>
      </span>
    </button>
  )
}
