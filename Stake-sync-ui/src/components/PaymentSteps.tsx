import { ArrowLeft, Check, Copy, CreditCard, Lock } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { cardBrand, expiryValid, formatCard, formatExpiry, luhn } from '../lib/card'
import { cx } from '../lib/format'
import { inputBase, inputClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { Button, Field, Toggle } from './ui'

/** Reference the partner matches the incoming transfer against. Issued by the API in production. */
function newReference() {
  return `SS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-slate hover:text-ink">
      <ArrowLeft size={17} /> Change amount or method
    </button>
  )
}

function useCopy() {
  const toast = useToast()
  const [copied, setCopied] = useState<string | null>(null)
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      toast({ title: `${key} copied`, inbox: false })
    } catch {
      toast({ tone: 'error', title: 'Couldn’t copy', body: 'Select the text and copy it instead.', inbox: false })
    }
  }
  return { copied, copy }
}

/**
 * Bank transfer to a dedicated account the payment partner issues for this person.
 * The account is theirs to reuse; the reference ties this transfer to this top-up.
 */
export function BankTransferStep({
  amountLabel,
  usdcLabel,
  name,
  onBack,
  onPaid,
}: {
  amountLabel: string
  usdcLabel: string
  name: string
  onBack: () => void
  onPaid: () => void
}) {
  const { copied, copy } = useCopy()
  const [waiting, setWaiting] = useState(false)
  const [left, setLeft] = useState(30 * 60)
  const [reference] = useState(newReference)
  const account = { bank: 'Partner Bank', number: '9012345678', name: `Stake-Sync / ${name || 'Your name'}` }

  useEffect(() => {
    const id = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(id)
  }, [])

  const rows: [string, string, boolean][] = [
    ['Amount', amountLabel, true],
    ['Bank', account.bank, false],
    ['Account number', account.number, true],
    ['Account name', account.name, false],
    ['Reference', reference, true],
  ]

  return (
    <div>
      <Back onBack={onBack} />
      <h3 className="mt-5 text-xl font-bold">Transfer {amountLabel}</h3>
      <p className="mt-1 text-[15px] text-slate">
        Send exactly this amount from your bank app. You’ll get <span className="font-semibold text-ink">{usdcLabel}</span>.
      </p>

      <dl className="mt-5 divide-y divide-line rounded-2xl bg-ground px-4">
        {rows.map(([k, v, canCopy]) => (
          <div key={k} className="flex items-center justify-between gap-3 py-3">
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="flex items-center gap-2">
              <span className={cx('text-right font-semibold', (k === 'Account number' || k === 'Amount') && 'font-display text-lg tracking-wide tabular')}>{v}</span>
              {canCopy && (
                <button
                  type="button"
                  onClick={() => copy(k, v.replace(/[^\dA-Z-]/gi, '') || v)}
                  aria-label={`Copy ${k.toLowerCase()}`}
                  className="grid size-8 place-items-center rounded-lg text-slate hover:bg-surface hover:text-ink"
                >
                  {copied === k ? <Check size={15} strokeWidth={3} className="text-calm" /> : <Copy size={15} />}
                </button>
              )}
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-sm text-slate">
        {left > 0
          ? `These details are reserved for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}. Include the reference if your bank allows it.`
          : 'These details have expired. Go back to get new ones.'}
      </p>

      <Button className="mt-5 w-full" onClick={() => { setWaiting(true); onPaid() }} busy={waiting} disabled={left === 0}>
        {waiting ? 'Waiting for your transfer' : 'I’ve sent the money'}
      </Button>
      <p className="mt-3 text-center text-xs text-slate">Transfers usually arrive within a minute. We’ll notify you either way.</p>
    </div>
  )
}

const brandStyle = {
  Visa: 'bg-[oklch(40%_0.15_265)] text-white',
  Mastercard: 'bg-[oklch(25%_0.02_270)] text-white',
  Verve: 'bg-[oklch(45%_0.15_150)] text-white',
}

/** Card details go to the payment partner's hosted fields in production; never to our servers. */
export function CardStep({ amountLabel, onBack, onSubmit }: { amountLabel: string; onBack: () => void; onSubmit: (last4: string) => void }) {
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [name, setName] = useState('')
  const [save, setSave] = useState(true)
  const [touched, setTouched] = useState(false)
  const brand = cardBrand(number)
  const digits = number.replace(/\D/g, '')

  const errors = {
    number: !luhn(digits) ? 'Check the card number. It doesn’t look complete or valid.' : '',
    expiry: !expiryValid(expiry) ? 'Use the expiry date on the card, like 08/28.' : '',
    cvv: !/^\d{3,4}$/.test(cvv) ? 'The 3-digit code on the back of the card.' : '',
    name: !name.trim() ? 'Enter the name on the card.' : '',
  }
  const ok = !Object.values(errors).some(Boolean)

  function submit(e: FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (ok) onSubmit(digits.slice(-4))
  }

  return (
    <form onSubmit={submit} noValidate>
      <Back onBack={onBack} />
      <h3 className="mt-5 text-xl font-bold">Pay {amountLabel} by card</h3>

      <div className="mt-5 space-y-4">
        <Field label="Card number">
          <div className="relative">
            <input
              inputMode="numeric"
              autoComplete="cc-number"
              value={number}
              onChange={(e) => setNumber(formatCard(e.target.value))}
              placeholder="0000 0000 0000 0000"
              aria-invalid={touched && !!errors.number}
              className={cx(inputBase, 'pr-28 font-display text-lg tracking-wider tabular', touched && errors.number && 'ring-miss')}
            />
            <span className="absolute top-1/2 right-3 -translate-y-1/2">
              {brand ? (
                <span className={cx('rounded-md px-2 py-1 text-xs font-bold', brandStyle[brand])}>{brand}</span>
              ) : (
                <CreditCard size={20} className="text-slate" />
              )}
            </span>
          </div>
          {touched && errors.number && <span className="mt-1.5 block text-sm text-miss">{errors.number}</span>}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Expiry">
            <input
              inputMode="numeric"
              autoComplete="cc-exp"
              value={expiry}
              onChange={(e) => setExpiry(formatExpiry(e.target.value))}
              placeholder="MM/YY"
              aria-invalid={touched && !!errors.expiry}
              className={cx(inputClass, 'tabular', touched && errors.expiry && 'ring-miss')}
            />
            {touched && errors.expiry && <span className="mt-1.5 block text-sm text-miss">{errors.expiry}</span>}
          </Field>
          <Field label="CVV">
            <input
              inputMode="numeric"
              autoComplete="cc-csc"
              type="password"
              value={cvv}
              onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="123"
              aria-invalid={touched && !!errors.cvv}
              className={cx(inputClass, 'tabular', touched && errors.cvv && 'ring-miss')}
            />
            {touched && errors.cvv && <span className="mt-1.5 block text-sm text-miss">{errors.cvv}</span>}
          </Field>
        </div>
        <Field label="Name on card">
          <input
            autoComplete="cc-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={touched && !!errors.name}
            className={cx(inputClass, touched && errors.name && 'ring-miss')}
          />
          {touched && errors.name && <span className="mt-1.5 block text-sm text-miss">{errors.name}</span>}
        </Field>
        <div className="flex items-center justify-between gap-4 rounded-2xl bg-ground px-4 py-3">
          <span className="text-[15px]">Save this card for next time</span>
          <Toggle checked={save} onChange={setSave} label="Save this card for next time" />
        </div>
      </div>

      <p className="mt-4 flex items-start gap-2 text-sm text-slate">
        <Lock size={15} className="mt-0.5 shrink-0" />
        Card details go straight to our licensed payment partner. Stake-Sync never sees or stores your full card number.
      </p>
      <Button type="submit" className="mt-5 w-full">
        Pay {amountLabel}
      </Button>
    </form>
  )
}

/** One-time code from the card issuer (3-D Secure). */
export function OtpStep({ last4, onBack, onVerified }: { last4: string; onBack: () => void; onVerified: () => void }) {
  const [code, setCode] = useState(['', '', '', '', '', ''])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resend, setResend] = useState(30)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const toast = useToast()

  useEffect(() => {
    inputs.current[0]?.focus()
  }, [])
  useEffect(() => {
    if (resend <= 0) return
    const id = window.setTimeout(() => setResend((s) => s - 1), 1000)
    return () => window.clearTimeout(id)
  }, [resend])

  function set(i: number, v: string) {
    const digits = v.replace(/\D/g, '')
    if (digits.length > 1) {
      // Pasted the whole code
      const next = digits.slice(0, 6).split('')
      setCode([...next, ...Array(6 - next.length).fill('')])
      inputs.current[Math.min(next.length, 5)]?.focus()
      return
    }
    setCode((c) => c.map((x, j) => (j === i ? digits : x)))
    setError('')
    if (digits && i < 5) inputs.current[i + 1]?.focus()
  }

  function verify(e: FormEvent) {
    e.preventDefault()
    if (code.join('').length < 6) return setError('Enter all 6 digits.')
    setBusy(true)
    onVerified()
  }

  return (
    <form onSubmit={verify}>
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-slate hover:text-ink">
        <ArrowLeft size={17} /> Use a different card
      </button>
      <h3 className="mt-5 text-xl font-bold">Enter the code from your bank</h3>
      <p className="mt-1 text-[15px] text-slate">Your bank sent a 6-digit code to the phone linked to the card ending {last4}.</p>
      <div className="mt-5 flex justify-between gap-2" role="group" aria-label="One-time code">
        {code.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              inputs.current[i] = el
            }}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            value={d}
            aria-label={`Digit ${i + 1}`}
            onChange={(e) => set(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !d && i > 0) inputs.current[i - 1]?.focus()
            }}
            className={cx(inputBase, 'h-14 w-full max-w-14 text-center font-display text-2xl font-bold tabular', error && 'ring-miss')}
          />
        ))}
      </div>
      {error && <p className="mt-2 text-sm text-miss">{error}</p>}
      <Button type="submit" className="mt-6 w-full" busy={busy}>
        {busy ? 'Confirming with your bank' : 'Confirm payment'}
      </Button>
      <button
        type="button"
        disabled={resend > 0}
        onClick={() => {
          setResend(30)
          toast({ tone: 'info', title: 'New code sent', body: `To the phone linked to the card ending ${last4}.`, inbox: false })
        }}
        className="mt-3 w-full text-center text-sm font-semibold text-cobalt hover:underline disabled:text-slate disabled:no-underline"
      >
        {resend > 0 ? `Resend code in ${resend}s` : 'Resend code'}
      </button>
    </form>
  )
}
