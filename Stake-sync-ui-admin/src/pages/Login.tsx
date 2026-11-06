import { ShieldCheck } from 'lucide-react'
import QRCode from 'qrcode'
import { CodeInput } from '../components/CodeInput'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { useAdminAuth, type AdminSession } from '../auth/context'
import { Logo } from '../components/Logo'
import { Button, Field } from '../components/ui'
import type { AdminRole } from '../data/admin'
import { api, apiEnabled } from '../lib/api'
import { inputClass } from '../lib/styles'

interface LoginResponse {
  accessToken: string
  refreshToken: string
  twoFactorRequired?: boolean
  user: { id: string; name: string; email: string; adminRole: AdminRole }
}

type Step = 'signin' | 'emailCode' | 'enroll'

const sixDigits = (v: string) => v.replace(/\D/g, '').slice(0, 6)

/**
 * No passwords: work email plus the 6-digit code from the admin's authenticator app. The first
 * time, before an app is linked, a setup code is emailed instead, then the app is linked here.
 */
export function Login() {
  const { session, signIn } = useAdminAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [step, setStep] = useState<Step>('signin')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState(false)
  const [pending, setPending] = useState<LoginResponse | null>(null)
  const [enroll, setEnroll] = useState<{ secret: string; qr: string } | null>(null)
  const codeRef = useRef<HTMLInputElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  /** Seconds until another setup code can be sent. */
  const [resendIn, setResendIn] = useState(0)
  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  useEffect(() => {
    if (step !== 'signin') codeRef.current?.focus()
  }, [step, enroll])

  if (session) return <Navigate to="/" replace />

  function finish(r: LoginResponse, accessToken = r.accessToken) {
    const s: AdminSession = { id: r.user.id, name: r.user.name, email: r.user.email, role: r.user.adminRole, accessToken, refreshToken: r.refreshToken }
    signIn(s)
    navigate(from, { replace: true })
  }

  async function startEnrollment(r: LoginResponse) {
    const setup = await api<{ secret: string; otpauthUrl: string }>('/auth/admin/2fa/setup', { method: 'POST', token: r.accessToken })
    const qr = await QRCode.toDataURL(setup.otpauthUrl, { margin: 1, width: 220 })
    setPending(r)
    setEnroll({ secret: setup.secret, qr })
    setCode('')
    setStep('enroll')
  }

  /** First time only: email a setup code. The answer never says whether the email is an admin. */
  async function sendSetupCode() {
    if (!emailOk) return setError('Enter your work email first.')
    setSending(true)
    setError('')
    try {
      await api('/auth/admin/setup-code', { method: 'POST', body: { email: email.trim() }, token: '' })
      setCode('')
      setStep('emailCode')
      setResendIn(30)
      codeRef.current?.focus()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Couldn’t send the code. Please try again.')
    } finally {
      setSending(false)
    }
  }

  async function submitApi() {
    if (!/^\d{6}$/.test(code)) {
      return setError(step === 'emailCode' ? 'Enter the 6-digit code from the email.' : 'Enter the 6-digit code your authenticator app shows.')
    }
    if (step === 'enroll') {
      const r = await api<{ accessToken: string }>('/auth/admin/2fa/enable', { method: 'POST', token: pending!.accessToken, body: { code } })
      return finish(pending!, r.accessToken)
    }
    if (!emailOk) return setError('Enter your work email.')
    const r = await api<LoginResponse>('/auth/admin/login', {
      method: 'POST',
      body: { email: email.trim(), ...(step === 'emailCode' ? { emailCode: code } : { code }) },
      token: '',
    })
    if (r.twoFactorRequired) return await startEnrollment(r)
    finish(r)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!apiEnabled) {
      setError('Admin sign-in is unavailable because the API is not configured.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await submitApi()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      // A wrong code is retyped from scratch.
      setCode('')
      codeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const titles: Record<Step, [string, string]> = {
    signin: ['Admin sign in', 'Your work email and the code from your authenticator app. For Stake-Sync staff only; every action here is recorded.'],
    emailCode: ['Check your email', `If ${email.trim()} is an admin account without an authenticator app yet, we’ve sent it a 6-digit setup code. It works once, for 15 minutes.`],
    enroll: ['Link your authenticator app', 'Scan the code with an authenticator app (Google Authenticator, 1Password, Authy), then enter the 6-digit code it shows. From now on you’ll sign in with your email and that app.'],
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,44%)]">
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <Logo />
        <main id="main" className="flex flex-1 items-center justify-center py-10">
          <form ref={formRef} onSubmit={submit} noValidate className="w-full max-w-[24rem]">
            <h1 className="text-4xl font-bold">{titles[step][0]}</h1>
            <p className="mt-2 text-slate">{titles[step][1]}</p>
            <div className="mt-8 space-y-4">
              {step === 'signin' && (
                <Field label="Work email">
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className={inputClass} />
                </Field>
              )}
              {step === 'enroll' && enroll && (
                <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface p-5">
                  <img src={enroll.qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded-lg" />
                  <p className="text-center text-sm text-slate">
                    Can’t scan? Enter this key:
                    <span className="mt-1 block font-mono text-[13px] font-semibold break-all text-ink select-all">{enroll.secret}</span>
                  </p>
                </div>
              )}
              <Field label={step === 'emailCode' ? 'Code from the email' : 'Authenticator code'}>
                <CodeInput
                  inputRef={codeRef}
                  label={step === 'emailCode' ? 'Code from the email' : 'Authenticator code'}
                  value={code}
                  invalid={Boolean(error)}
                  onChange={(v) => {
                    setCode(sixDigits(v))
                    if (error) setError('')
                  }}
                  // Six digits in: go, unless the email still needs fixing on the first step.
                  onComplete={() => (step !== 'signin' || emailOk) && !busy && setTimeout(() => formRef.current?.requestSubmit(), 0)}
                />
              </Field>
              {error && (
                <p role="alert" className="text-sm text-miss">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" size="lg" busy={busy} disabled={code.length !== 6 || (step === 'signin' && !emailOk)}>
                {step === 'signin' ? 'Sign in' : step === 'emailCode' ? 'Continue' : 'Link app and sign in'}
              </Button>
              {step === 'signin' ? (
                <button type="button" onClick={() => void sendSetupCode()} disabled={sending} className="w-full text-center text-sm font-semibold text-slate hover:text-ink disabled:opacity-60">
                  {sending ? 'Sending a setup code…' : 'First time here? Email me a setup code'}
                </button>
              ) : (
                <div className="flex items-center justify-center gap-6 text-sm font-semibold">
                  {step === 'emailCode' && (
                    <button type="button" onClick={() => void sendSetupCode()} disabled={sending || resendIn > 0} className="text-slate hover:text-ink disabled:text-slate disabled:opacity-60">
                      {sending ? 'Sending…' : resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStep('signin')
                      setCode('')
                      setError('')
                    }}
                    className="text-slate hover:text-ink"
                  >
                    Back to sign in
                  </button>
                </div>
              )}
            </div>
          </form>
        </main>
      </div>
      <aside className="hidden flex-col justify-end bg-ink p-12 text-white lg:flex">
        <ShieldCheck size={36} className="text-gold" />
        <p className="mt-6 max-w-md font-display text-4xl leading-tight font-bold">Fair calls, on the record.</p>
        <ul className="mt-6 max-w-md space-y-2 text-white/70">
          <li>Every decision needs a reason and is written to the audit log.</li>
          <li>High-impact actions need a second admin.</li>
          <li>No one here can move escrowed funds. Settlement runs on-chain.</li>
        </ul>
      </aside>
    </div>
  )
}
