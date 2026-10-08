import { Check, CreditCard, Landmark } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { useAuth, type WalletPath } from '../auth/context'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useGSAP } from '../lib/gsap'
import { inputBase, inputClass } from '../lib/styles'
import { WalletSkeleton } from './Skeleton'
import { BankTransferStep, CardStep, OtpStep } from './PaymentSteps'
import { Button } from './ui'

// Placeholder quotes until the on-ramp partner API is connected.
const currencies = [
  { code: 'NGN', symbol: '₦', name: 'Nigerian naira', perUsdc: 1545 },
  { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian cedi', perUsdc: 15.6 },
  { code: 'KES', symbol: 'KSh', name: 'Kenyan shilling', perUsdc: 129 },
  { code: 'USD', symbol: '$', name: 'US dollar', perUsdc: 1 },
] as const
const FEE = 0.015

type Phase = 'form' | 'working' | 'done' | 'bank' | 'card' | 'otp'

function money(n: number, digits = 2) {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

// All Solana code lives in this chunk; it only downloads when someone picks the wallet path.
const WalletPanel = lazy(() => import('../wallet/WalletPanel'))

/** Top up from a connected Solana wallet, or pay in local currency that arrives as USDC. */
export function AddMoney({
  path,
  onDone,
  onSuccess,
  compact,
}: {
  path: WalletPath
  /** Shows a Continue button after success */
  onDone?: (usdc: number) => void
  /** Called on success without adding a button, for flows with their own footer */
  onSuccess?: (usdc: number) => void
  compact?: boolean
}) {
  if (path === 'local') return <FromLocal onDone={onDone} onSuccess={onSuccess} compact={compact} />
  return (
    <Suspense fallback={<WalletSkeleton />}>
      <WalletPanel onDone={onDone} onSuccess={onSuccess} compact={compact} />
    </Suspense>
  )
}

function useDoneBurst(phase: Phase) {
  const root = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (phase !== 'done' || !prefersMotion()) return
      gsap
        .timeline()
        .from('[data-done-mark]', { scale: 0, rotate: -30, duration: 0.55, ease: 'back.out(2.4)' })
        .from('[data-done-text] > *', { y: 10, autoAlpha: 0, duration: 0.4, stagger: 0.08, ease: 'power2.out' }, '-=0.25')
    },
    { scope: root, dependencies: [phase] },
  )
  return root
}

function Done({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center py-6 text-center">
      <span data-done-mark className="grid size-16 place-items-center rounded-full bg-calm text-white">
        <Check size={30} strokeWidth={3} />
      </span>
      <div data-done-text>
        <h3 className="mt-5 text-2xl font-bold">{title}</h3>
        <p className="mt-2 text-slate">{body}</p>
      </div>
    </div>
  )
}

function FromLocal({ onDone, onSuccess, compact }: { onDone?: (usdc: number) => void; onSuccess?: (usdc: number) => void; compact?: boolean }) {
  const [code, setCode] = useState<(typeof currencies)[number]['code']>('NGN')
  const [amount, setAmount] = useState('31000')
  const [method, setMethod] = useState<'bank' | 'card'>('bank')
  const [phase, setPhase] = useState<Phase>('form')
  const [last4, setLast4] = useState('')
  const { session } = useAuth()
  const root = useDoneBurst(phase)

  const cur = currencies.find((c) => c.code === code)!
  const value = Number(amount) || 0
  const usdc = (value * (1 - FEE)) / cur.perUsdc
  const fee = value * FEE
  // Partner limit per payment; larger amounts need several top-ups or a verified business account.
  const MAX_USDC = 10_000
  const valid = usdc >= 1 && usdc <= MAX_USDC

  // Confirmation arrives from the payment partner's webhook in production.
  function confirm() {
    window.setTimeout(() => {
      setPhase('done')
      onSuccess?.(usdc)
    }, 1600)
  }

  const amountLabel = `${cur.symbol}${money(value, cur.perUsdc < 100 ? 2 : 0)}`
  if (phase === 'bank') {
    return <BankTransferStep amountLabel={amountLabel} usdcLabel={`${money(usdc)} USDC`} name={session?.name ?? ''} onBack={() => setPhase('form')} onPaid={confirm} />
  }
  if (phase === 'card') {
    return (
      <CardStep
        amountLabel={amountLabel}
        onBack={() => setPhase('form')}
        onSubmit={(l4) => {
          setLast4(l4)
          setPhase('otp')
        }}
      />
    )
  }
  if (phase === 'otp') return <OtpStep last4={last4} onBack={() => setPhase('card')} onVerified={confirm} />

  if (phase === 'done') {
    return (
      <div ref={root}>
        <Done
          title={`${money(usdc)} USDC added`}
          body={`We received ${cur.symbol}${money(value, 0)} and converted it. Your balance is ready.`}
        />
        {onDone && (
          <Button className="w-full" onClick={() => onDone(usdc)}>
            Continue
          </Button>
        )}
      </div>
    )
  }

  return (
    <div ref={root}>
      {!compact && (
        <p className="text-slate">
          Pay in your own currency. It’s converted to USDC, a digital dollar, so your stake keeps its value for the
          whole challenge.
        </p>
      )}
      <div className="mt-5 grid grid-cols-[7.5rem_1fr] gap-2">
        <label>
          <span className="sr-only">Currency</span>
          <select
            value={code}
            onChange={(e) => setCode(e.target.value as typeof code)}
            className={cx(inputClass, 'h-full appearance-none font-semibold')}
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Amount in {cur.name}</span>
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            className={cx(inputBase, 'font-display text-2xl font-semibold tabular')}
            aria-invalid={!valid}
          />
        </label>
      </div>

      <dl className="mt-4 space-y-2 rounded-2xl bg-ground p-4 text-[15px]">
        <div className="flex justify-between">
          <dt className="text-slate">Rate</dt>
          <dd className="tabular">
            1 USDC = {cur.symbol}
            {money(cur.perUsdc, cur.perUsdc < 100 ? 2 : 0)}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate">Partner fee (1.5%)</dt>
          <dd className="tabular">
            {cur.symbol}
            {money(fee, cur.perUsdc < 100 ? 2 : 0)}
          </dd>
        </div>
        <div className="flex justify-between border-t border-line pt-2 font-semibold">
          <dt>You’ll get</dt>
          <dd className="font-display text-lg tabular">{money(Math.max(0, usdc))} USDC</dd>
        </div>
      </dl>
      {!valid && (
        <p className="mt-2 text-sm text-miss">
          {usdc > MAX_USDC
            ? `The most you can add in one payment is ${MAX_USDC.toLocaleString('en-US')} USDC (about ${cur.symbol}${money(MAX_USDC * cur.perUsdc, 0)}).`
            : 'The minimum top-up is 1 USDC after fees.'}
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Pay with</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {(
            [
              ['bank', 'Bank transfer', Landmark],
              ['card', 'Debit card', CreditCard],
            ] as const
          ).map(([id, label, Icon]) => (
            <label
              key={id}
              className={cx(
                'flex cursor-pointer items-center gap-2.5 rounded-xl px-4 py-3 ring-1 ring-inset transition-colors',
                method === id ? 'bg-cobalt-soft ring-cobalt' : 'bg-surface ring-line hover:ring-slate/40',
              )}
            >
              <input type="radio" name="method" value={id} checked={method === id} onChange={() => setMethod(id)} className="sr-only" />
              <Icon size={18} className={method === id ? 'text-cobalt' : 'text-slate'} />
              <span className="font-semibold">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="mt-4 text-sm text-slate">
        Payments are handled by our licensed payment partner, who may ask you to verify your identity the first time.
      </p>
      <Button className="mt-5 w-full" onClick={() => setPhase(method)} disabled={!valid}>
        {method === 'bank' ? 'Get transfer details' : 'Enter card details'}
      </Button>
    </div>
  )
}
