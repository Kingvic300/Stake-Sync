import { PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/context'
import { Bone } from '../components/Skeleton'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { cluster, newConnection } from './config'
import { buildSwap, quoteSolForUsdc, SOL_RESERVE, type SolCostQuote } from './jupiter'
import SignButton from './SignButton'
import { signAndSubmit, type SignBytes } from './sendUsdc'

/** A little extra USDC on top of the shortfall, so rounding never leaves the stake a cent short. */
const BUFFER_USDC = 0.05

const sol = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 4 })

/**
 * When someone's USDC doesn't cover a stake but their SOL does: swap just the missing USDC from
 * their SOL through Jupiter, then run the normal stake. Their own wallet signs both, so
 * Stake-Sync never holds the money. Jupiter only trades on mainnet, so this hides on devnet.
 * Renders nothing when SOL can't cover it either; the caller shows "Add money" then.
 */
export default function PayWithSol({
  shortfall,
  label,
  onPay,
  fallback,
  alternative,
}: {
  shortfall: number
  label: string
  onPay: (sign: SignBytes) => Promise<void>
  /** Shown instead when SOL can't cover it (or on devnet): usually "Add money" */
  fallback: ReactNode
  /** Shown under the SOL button as the other way to pay */
  alternative: ReactNode
}) {
  const toast = useToast()
  const { session } = useAuth()
  const ledger = useLedger()
  const owner = session?.wallets?.[0]
  const need = Math.round((shortfall + BUFFER_USDC) * 100) / 100
  const [state, setState] = useState<{ for: number; balance: number; quote: SolCostQuote } | 'none' | null>(null)

  useEffect(() => {
    if (cluster !== 'mainnet-beta' || !owner || need <= 0) return
    let alive = true
    Promise.all([newConnection().getBalance(new PublicKey(owner)), quoteSolForUsdc(need)])
      .then(([lamports, quote]) => alive && setState({ for: need, balance: lamports / LAMPORTS_PER_SOL, quote }))
      .catch(() => alive && setState('none'))
    return () => {
      alive = false
    }
  }, [owner, need])

  if (cluster !== 'mainnet-beta' || !owner) return <>{fallback}</>
  if (state === null || (state !== 'none' && state.for !== need)) return <Bone className="h-12 w-full rounded-xl" />
  if (state === 'none' || state.balance < state.quote.maxSol + SOL_RESERVE) return <>{fallback}</>
  const { quote } = state

  async function pay(sign: SignBytes) {
    // 1. Swap the missing USDC from SOL, and wait until it's settled on chain.
    try {
      const swapTx = await buildSwap(quote, new PublicKey(owner!))
      const signature = await signAndSubmit(swapTx, sign)
      const confirmed = await newConnection().confirmTransaction(signature, 'confirmed')
      if (confirmed.value.err) throw new Error('swap_failed')
    } catch (err) {
      const declined = /reject|declin|cancel/i.test(String(err))
      toast({
        tone: 'error',
        title: declined ? 'Conversion cancelled' : 'Couldn’t convert your SOL',
        body: declined ? 'You declined it in your wallet, so nothing changed.' : 'The price may have moved. Nothing was converted or staked; please try again.',
        inbox: false,
      })
      return
    }
    ledger.refresh()
    // 2. The normal stake, now that the USDC is there.
    await onPay(sign)
  }

  return (
    <div className="space-y-2">
      <SignButton label={label} busyLabel="Converting, then staking" onSign={pay} />
      {alternative}
      <p className="text-center text-sm text-slate">
        Uses about {sol(quote.sol)} SOL (at most {sol(quote.maxSol)}) for the {need.toLocaleString('en-US', { style: 'currency', currency: 'USD' })} you’re short. Your wallet asks twice: once to
        convert, once to stake.
      </p>
    </div>
  )
}
