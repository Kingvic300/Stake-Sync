import { useState } from 'react'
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

/** Pay from a Veil wallet: link the wallet once, then pay. The server checks each payment on Stellar. */
export function VeilPay({ info }: { info: Required<Pick<VeilInfo, 'address' | 'minUsdc' | 'maxUsdc'>> }) {
  const toast = useToast()
  const ledger = useLedger()
  const [linked, setLinked] = useState(false)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState<'connect' | 'pay' | 'confirm' | null>(null)
  const [note, setNote] = useState('')

  // Connect is its own click: Veil opens its window only from a direct tap.
  function connect() {
    const client = veilClient()
    if (!client) return void setNote('Veil didn’t load. Refresh the page and try again.')
    setBusy('connect')
    setNote('')
    client
      .connect()
      .then((r) => api('/credits/deposit/veil/wallet', { method: 'POST', body: { address: r.address } }))
      .then(() => {
        setLinked(true)
        setNote('')
      })
      .catch((e) => setNote(e instanceof ApiError ? e.message : veilErrorText(e)))
      .finally(() => setBusy(null))
  }

  // Pay is called straight from the click, with no await before it.
  function pay() {
    const n = Number(amount)
    const decimals = amount.split('.')[1]?.length ?? 0
    if (!Number.isFinite(n) || n < info.minUsdc || n > info.maxUsdc || decimals > 7) {
      return void setNote(`Enter between ${info.minUsdc} and ${info.maxUsdc.toLocaleString('en-US')} USDC (up to 7 decimals).`)
    }
    const client = veilClient()
    if (!client) return void setNote('Veil didn’t load. Refresh the page and try again.')
    setBusy('pay')
    setNote('')
    client
      .pay({ to: info.address, amount: String(amount), asset: 'USDC', reference: 'stakesync-topup' })
      .then((r) => {
        setBusy('confirm')
        return confirm(r.hash)
      })
      .catch((e) => setNote(e instanceof ApiError ? e.message : veilErrorText(e)))
      .finally(() => setBusy(null))
  }

  // The server checks the hash on Stellar. A payment can take a few seconds to show, so ask again for a while.
  async function confirm(hash: string) {
    for (let i = 0; i < 20; i++) {
      const r = await api<{ status: 'credited' | 'pending'; credits: number }>('/credits/deposit/veil/confirm', { method: 'POST', body: { hash } })
      if (r.status === 'credited') {
        ledger.refresh()
        setAmount('')
        toast({ title: `${cr(r.credits)} added`, body: 'Your Veil payment is confirmed on Stellar.' })
        return
      }
      await new Promise((res) => setTimeout(res, 3000))
    }
    toast({ title: 'Still confirming', body: 'Stellar hasn’t shown the payment yet. It will be added once it does.' })
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <VeilMark size={36} />
        <span className="font-semibold">Veil</span>
      </div>
      <p className="text-[15px]">Pay in USDC from your Veil wallet. You confirm each payment with your passkey in Veil. 1 USDC buys 1 credit.</p>
      {!linked ? (
        <Button className="mt-5 w-full" busy={busy === 'connect'} onClick={connect}>
          Connect Veil
        </Button>
      ) : (
        <div className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm text-slate">Amount (USDC)</span>
            <input className={inputClass} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder={`${info.minUsdc} to ${info.maxUsdc.toLocaleString('en-US')}`} />
          </label>
          <Button className="w-full" busy={busy === 'pay' || busy === 'confirm'} onClick={pay}>
            {busy === 'confirm' ? 'Confirming on Stellar…' : 'Pay with Veil'}
          </Button>
        </div>
      )}
      {note && <p className="mt-3 text-sm text-[oklch(52%_0.19_23)]">{note}</p>}
      <p className="mt-4 text-xs text-slate">Payments are handled by Veil under its own terms and privacy policy. Stake-Sync’s <a className="font-semibold text-cobalt hover:underline" href="/terms">Terms</a> and <a className="font-semibold text-cobalt hover:underline" href="/privacy">Privacy Policy</a> apply to your credits.</p>
    </div>
  )
}
