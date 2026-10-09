import { ArrowLeft, Check, Eye, EyeOff, Mail } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/context'
import { Button, Field, ProviderMark } from '../../components/ui'
import { cx } from '../../lib/format'
import { takeNext } from '../../lib/next'
import { inputClass } from '../../lib/styles'

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  )
}

/** Google and GitHub share one row; the visible text stays short so it fits on phones. */
function SocialRow({ verb, onPick }: { verb: 'Log in' | 'Sign up'; onPick?: (provider: 'google' | 'github') => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="secondary" aria-label={`${verb} with Google`} onClick={() => onPick?.('google')}>
        <GoogleMark />
        Google
      </Button>
      <Button variant="secondary" aria-label={`${verb} with GitHub`} onClick={() => onPick?.('github')}>
        <ProviderMark provider="GitHub" size={18} />
        GitHub
      </Button>
    </div>
  )
}

function Divider() {
  return (
    <div className="my-6 flex items-center gap-3 text-sm text-slate">
      <span className="h-px flex-1 bg-line" />
      or with email
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

function Password({ value, onChange, error, autoComplete }: { value: string; onChange: (v: string) => void; error?: string; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={!!error}
        className={cx(inputClass, 'pr-12', error && 'ring-miss')}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute top-1/2 right-2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-slate hover:text-ink"
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  )
}

function ErrorText({ children }: { children?: string }) {
  if (!children) return null
  return (
    <span role="alert" className="mt-1.5 block text-sm text-[oklch(50%_0.18_23)]">
      {children}
    </span>
  )
}

function Checkbox({ checked, onChange, children, invalid }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; invalid?: boolean }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-[15px]">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={cx(
          'grid size-5 shrink-0 place-items-center rounded-md ring-1 ring-inset transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cobalt',
          checked ? 'bg-cobalt text-white ring-cobalt' : cx('bg-surface', invalid ? 'ring-miss' : 'ring-line'),
        )}
      >
        {checked && <Check size={13} strokeWidth={3.5} />}
      </span>
      {children}
    </label>
  )
}

/**
 * Shared frame for log in and sign up. Both forms have the same rows in the same order
 * (social, email, password, one option row, submit, switch link) so the two screens match in length.
 */
function AuthFrame({
  title,
  intro,
  verb,
  onSubmit,
  email,
  password,
  options,
  submit,
  footer,
  onSocial,
}: {
  onSocial?: (provider: 'google' | 'github') => void
  title: string
  intro: string
  verb: 'Log in' | 'Sign up'
  onSubmit: (e: FormEvent) => void
  email: ReactNode
  password: ReactNode
  options: ReactNode
  submit: string
  footer: ReactNode
}) {
  return (
    <>
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="mt-2 text-slate">{intro}</p>
      <div className="mt-8">
        <SocialRow verb={verb} onPick={onSocial} />
      </div>
      <Divider />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {email}
        {password}
        <div className="flex min-h-6 items-center justify-between gap-4">{options}</div>
        <Button type="submit" className="w-full">
          {submit}
        </Button>
      </form>
      <p className="mt-8 text-center text-[15px] text-slate">{footer}</p>
    </>
  )
}

export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const next = {
      email: emailOk(email) ? undefined : 'Enter the email you signed up with.',
      password: password ? undefined : 'Enter your password.',
    }
    setErrors(next)
    if (next.email || next.password) return
    signIn(email)
    navigate(from ?? takeNext() ?? '/overview', { replace: true })
  }

  return (
    <AuthFrame
      title="Welcome back"
      intro={from ? 'Log in to see that challenge.' : 'Log in to check on today’s progress.'}
      verb="Log in"
      onSubmit={submit}
      email={
        <Field label="Email">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-invalid={!!errors.email}
            className={cx(inputClass, errors.email && 'ring-miss')}
          />
          <ErrorText>{errors.email}</ErrorText>
        </Field>
      }
      password={
        <Field label="Password">
          <Password value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" />
          <ErrorText>{errors.password}</ErrorText>
        </Field>
      }
      options={
        <>
          <Checkbox checked={remember} onChange={setRemember}>
            Keep me logged in
          </Checkbox>
          <Link to="/forgot" className="text-[15px] font-semibold text-cobalt hover:underline">
            Forgot password?
          </Link>
        </>
      }
      submit="Log in"
      footer={
        <>
          New to Stake-Sync?{' '}
          <Link to="/signup" className="font-semibold text-cobalt hover:underline">
            Create an account
          </Link>
        </>
      }
    />
  )
}

export function Signup() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string; agreed?: boolean }>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const next = {
      email: emailOk(email) ? undefined : 'Enter a valid email, like you@example.com.',
      password: password.length >= 8 ? undefined : 'Use at least 8 characters.',
      agreed: !agreed,
    }
    setErrors(next)
    if (next.email || next.password || next.agreed) return
    signUp(email)
    navigate('/start', { replace: true })
  }

  return (
    <AuthFrame
      title="Create your account"
      intro="It takes a minute. Your first challenge can start today."
      verb="Sign up"
      onSubmit={submit}
      onSocial={() => {
        // Signing up with Google or GitHub needs the same agreement as email.
        if (!agreed) return setErrors((e) => ({ ...e, agreed: true }))
        signUp(email || 'you@example.com')
        navigate('/start', { replace: true })
      }}
      email={
        <Field label="Email">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            aria-invalid={!!errors.email}
            className={cx(inputClass, errors.email && 'ring-miss')}
          />
          <ErrorText>{errors.email}</ErrorText>
        </Field>
      }
      password={
        <Field label="Password">
          <Password value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
          <ErrorText>{errors.password ?? undefined}</ErrorText>
        </Field>
      }
      options={
        <Checkbox checked={agreed} onChange={setAgreed} invalid={errors.agreed}>
          <span>
            I agree to the{' '}
            <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">
              Terms
            </a>{' '}
            and{' '}
            <a href="/privacy" target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">
              Privacy Policy
            </a>
            {errors.agreed && <span className="block text-sm text-miss">Tick this to create your account.</span>}
          </span>
        </Checkbox>
      }
      submit="Create account"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-cobalt hover:underline">
            Log in
          </Link>
        </>
      }
    />
  )
}

export function Forgot() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000)
    return () => window.clearTimeout(id)
  }, [wait])

  function send(e?: FormEvent) {
    e?.preventDefault()
    if (!emailOk(email)) return setError('Enter the email you signed up with.')
    setError('')
    setSentTo(email)
    setWait(30)
  }

  return (
    <>
      <Link to="/login" className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-slate hover:text-ink">
        <ArrowLeft size={17} /> Back to log in
      </Link>
      {sentTo ? (
        <div className="mt-8">
          <span className="grid size-14 place-items-center rounded-2xl bg-cobalt-soft text-cobalt">
            <Mail size={24} />
          </span>
          <h1 className="mt-6 text-4xl font-bold">Check your email</h1>
          <p className="mt-3 text-slate">
            If an account exists for <span className="font-semibold text-ink">{sentTo}</span>, we’ve sent a link to reset your
            password. It works for 30 minutes.
          </p>
          <Button variant="secondary" className="mt-8 w-full" disabled={wait > 0} onClick={() => send()}>
            {wait > 0 ? `Resend in ${wait}s` : 'Resend the email'}
          </Button>
          <button type="button" onClick={() => setSentTo(null)} className="mt-4 w-full text-center text-[15px] font-semibold text-cobalt hover:underline">
            Use a different email
          </button>
        </div>
      ) : (
        <>
          <h1 className="mt-8 text-4xl font-bold">Reset your password</h1>
          <p className="mt-2 text-slate">Enter your email and we’ll send you a link to choose a new password.</p>
          <form onSubmit={send} noValidate className="mt-8 space-y-4">
            <Field label="Email">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoFocus
                aria-invalid={!!error}
                className={cx(inputClass, error && 'ring-miss')}
              />
              <ErrorText>{error}</ErrorText>
            </Field>
            <Button type="submit" className="w-full">
              Send reset link
            </Button>
          </form>
        </>
      )}
    </>
  )
}
