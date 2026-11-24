import { useEffect, useState } from 'react'
import { api, ApiError } from '../../lib/api'
import { cr } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useLedger } from '../../state/ledger-context'
import { useToast } from '../../toast/context'
import { Button } from '../../components/ui'
import { VeilMark } from '../../components/VeilMark'
import { veilClient, veilErrorText } from './veilClient'

export interface VeilInfo {
  enabled: boolean
  address?: string
  asset?: 'USDC'
  minUsdc?: number
  maxUsdc?: number
}

/** A payment the server has reserved for this amount: one reference, valid for 30 minutes. */
interface Intent {
  reference: string
  to: string
  amount: string
}

const validAmount = (amount: string, min: number, max: number) => {
  const n = Number(amount)
  const decimals = amount.split('.')[1]?.length ?? 0
  return amount !== '' && Number.isFinite(n) && n >= min && n <= max && decimals <= 7
}

/**
 * Pay from a Veil wallet. Entering an amount reserves the payment in the background; Veil opens only when
 * Pay is tapped, once. The server confirms the payment on Stellar before adding credits.
 */
export function VeilPay({ info, onDone }: { info: Required<Pick<VeilInfo, 'address' | 'minUsdc' | 'maxUsdc'>>; onDone?: () => void }) {
  const toast = useToast()
  const ledger = useLedger()
  const [amount, setAmount] = useState('')
  const [intent, setIntent] = useState<Intent | null>(null)
  const [reserving, setReserving] = useState(false)
  const [busy, setBusy] = useState<'pay' | 'confirm' | null>(null)
  const [note, setNote] = useState('')
  const ok = validAmount(amount, info.minUsdc, info.maxUsdc)

  // Reserve the payment once the amount is valid and the person has stopped typing.
  useEffect(() => {
    setIntent(null)
    setNote('')
    if (!ok) return
    setReserving(true)
    const t = setTimeout(() => {
      api<Intent>('/credits/deposit/veil/intent', { method: 'POST', body: { amount: Number(amount) } })
        .then((r) => setIntent(r))
        .catch((e) => {
          setNote('')
          toast({ tone: 'error', title: 'Couldn’t prepare this payment', body: e instanceof ApiError ? e.message : 'Please try again in a moment.', inbox: false })
        })
        .finally(() => setReserving(false))
    }, 400)
    return () => {
      clearTimeout(t)
      setReserving(false)
    }
    // Only the amount matters here; `ok` follows from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount])

  // Pay is called straight from the tap, with no await before it, so Veil's window isn't blocked.
  function pay() {
    if (!ok || !intent) return void setNote(ok ? 'Preparing your payment. Try again in a moment.' : `Enter between ${info.minUsdc} and ${info.maxUsdc.toLocaleString('en-US')} USDC (up to 7 decimals).`)
    const client = veilClient()
    if (!client) return void setNote('Veil didn’t load. Refresh the page and try again.')
    setBusy('pay')
    setNote('')
    client
      .pay({ to: intent.to, amount: intent.amount, asset: 'USDC', reference: intent.reference })
      .then((r) => {
        setBusy('confirm')
        return confirm(r.hash, intent.reference)
      })
      .catch((e) => setNote(e instanceof ApiError ? e.message : veilErrorText(e)))
      .finally(() => setBusy(null))
  }

  // The server checks the hash on Stellar. A payment can take a few seconds to show, so ask again for a while.
  async function confirm(hash: string, reference: string) {
    for (let i = 0; i < 20; i++) {
      const r = await api<{ status: 'credited' | 'pending'; credits: number }>('/credits/deposit/veil/confirm', { method: 'POST', body: { hash, reference } })
      if (r.status === 'credited') {
        ledger.refresh()
        setAmount('')
        setIntent(null)
        toast({ title: `${cr(r.credits)} added`, body: 'Your Veil payment is confirmed on Stellar.' })
        onDone?.()
        return
      }
      await new Promise((res) => setTimeout(res, 3000))
    }
    toast({ title: 'Still confirming', body: 'Stellar hasn’t shown the payment yet. It will be added once it does.' })
  }

  const payLabel = busy === 'confirm' ? 'Confirming on Stellar…' : reserving ? 'Preparing…' : 'Pay with Veil'

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <VeilMark size={36} />
        <span className="font-semibold">Veil</span>
      </div>
      <p className="text-[15px]">Pay in USDC from your Veil wallet. You approve each payment with your passkey in Veil. 1 USDC buys 10 credits.</p>
      <p className="mt-2 text-sm text-slate">Keep a backup of your passkey in Veil. If you lose it without a backup, Veil can’t move your money, and Stake-Sync can’t either.</p>
      <div className="mt-5 space-y-3">
        <label className="block">
          <span className="text-sm text-slate">Amount (USDC)</span>
          <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={`${info.minUsdc} to ${info.maxUsdc.toLocaleString('en-US')}`} />
        </label>
        <Button className="w-full" busy={busy !== null || reserving} disabled={!ok || !intent} onClick={pay}>
          {payLabel}
        </Button>
      </div>
      {note && <p className="mt-3 text-sm text-[oklch(52%_0.19_23)]">{note}</p>}
      <p className="mt-4 text-xs text-slate">Payments are handled by Veil under its own terms and privacy policy. Stake-Sync’s <a className="font-semibold text-cobalt hover:underline" href="/terms">Terms</a> and <a className="font-semibold text-cobalt hover:underline" href="/privacy">Privacy Policy</a> apply to your credits.</p>
    </div>
  )
}
