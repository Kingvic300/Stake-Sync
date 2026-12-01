import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth, type WalletPath } from '../auth/context'
import { embeddedWalletsEnabled } from '../lib/payments'
import { useLedger } from '../state/ledger-context'
import { CopyAddress } from './CopyAddress'
import { WalletSkeleton } from './Skeleton'
import { Button } from './ui'
import { network } from '../lib/network'
import { keepWaiting } from '../lib/lazyPage'

/** Smallest top-up worth sending: below this, network and exchange fees eat most of it. */
export const MIN_ADD_USD = 1

/** Whether `a` is an address on the network this app runs on (an old Solana wallet isn't, on Stellar). */
const onThisNetwork = (a: string) => (network.chain === 'stellar' ? /^G[A-Z2-7]{55}$/.test(a) : /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a))

// All Solana code lives in this chunk; it only downloads when someone picks the wallet path.
const WalletPanel = lazy(() => keepWaiting(import('../wallet/WalletPanel')))
const EmbeddedSetup = lazy(() => keepWaiting(import('../wallet/embedded/EmbeddedSetup')))

/** Send USDC to the person's own address (the default), or top up from a crypto wallet they connect. */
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
  if (path === 'local') return <ToAddress onDone={onDone} onSuccess={onSuccess} compact={compact} />
  return (
    <Suspense fallback={<WalletSkeleton />}>
      <WalletPanel onDone={onDone} onSuccess={onSuccess} compact={compact} />
    </Suspense>
  )
}

/**
 * Money comes in as USDC only: the person sends it on Solana to their own address, from an exchange
 * or another wallet. Sets up a wallet first if they don't have one.
 */
function ToAddress({ onDone, onSuccess, compact }: { onDone?: (usdc: number) => void; onSuccess?: (usdc: number) => void; compact?: boolean }) {
  const { session } = useAuth()
  const ledger = useLedger()
  const [ownWallet, setOwnWallet] = useState(!embeddedWalletsEnabled)
  const switchToOwnWallet = useCallback(() => setOwnWallet(true), [])
  // Never show an address from another network: USDC sent to it on this one can be lost.
  const address = session?.wallets?.find(onThisNetwork)

  useEffect(() => {
    if (address) onSuccess?.(ledger.available)
  }, [address, ledger.available, onSuccess])

  if (!address) {
    return (
      <div>
        <p className="text-slate">
          {ownWallet
            ? network.chain === 'stellar'
              ? 'Connect your Stellar wallet (LOBSTR, Freighter, xBull and others). Money you add goes straight into it.'
              : 'Connect your crypto wallet (Phantom, Solflare or Backpack). Money you add goes straight into it.'
            : 'We’ll set up your Stake-Sync balance in a few seconds. Only you can move what’s in it; no app or passwords to write down.'}
        </p>
        <div className="mt-4">
          <Suspense fallback={<WalletSkeleton />}>{ownWallet ? <WalletPanel compact /> : <EmbeddedSetup onUnavailable={switchToOwnWallet} />}</Suspense>
        </div>
        {embeddedWalletsEnabled && (
          <button type="button" onClick={() => setOwnWallet((v) => !v)} className="mt-3 w-full text-center text-sm font-semibold text-cobalt hover:underline">
            {ownWallet ? 'Set it up for me instead' : 'Advanced: use my own crypto wallet'}
          </button>
        )}
      </div>
    )
  }

  return (
    <div>
      {!compact && <p className="text-slate">Your balance is held in USDC, a digital US dollar, so it holds its value during a challenge.</p>}
      <div className="mt-5 rounded-2xl bg-ground p-4">
        <p className="text-sm font-semibold">Send USDC to this address</p>
        <p className="mt-2 font-mono text-[15px] break-all">{address}</p>
        <CopyAddress address={address} className="mt-2 -ml-1.5" />
      </div>
      <p className="mt-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold-ink">
        <strong>Minimum ${MIN_ADD_USD.toFixed(2)}.</strong> Send at least {MIN_ADD_USD} USDC. Less than that is mostly lost to exchange withdrawal fees.
      </p>
      <ul className="mt-4 space-y-1.5 text-sm text-slate">
        <li>Buy USDC on any exchange (for example Binance, Bybit or KuCoin), then withdraw it to this address.</li>
        <li>
          <strong className="text-ink">Choose the {network.chain === 'stellar' ? 'Stellar' : 'Solana'} network</strong> when you withdraw. USDC sent on another network, or any other coin, can be lost.
        </li>
        <li>It usually arrives within a minute.</li>
      </ul>
      <Link to="/add-money" target="_blank" className="mt-3 inline-block text-sm font-semibold text-cobalt hover:underline">
        New to USDC? Step-by-step guide
      </Link>
      {onDone && (
        <Button
          className="mt-5 w-full"
          onClick={() => {
            ledger.refresh()
            onDone(ledger.available)
          }}
        >
          I’ve sent it
        </Button>
      )}
    </div>
  )
}
