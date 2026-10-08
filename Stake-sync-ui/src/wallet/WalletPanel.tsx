import { useWallet } from '@solana/wallet-adapter-react'
import { useEffect } from 'react'
import { Button } from '../components/ui'
import { cluster, shortAddress } from './config'
import { useWalletUi } from './context'
import { SolanaProvider } from './SolanaProvider'
import { useBalances } from './useBalances'

function money(n: number, digits = 2) {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/**
 * Lazy-loaded entry for everything Solana. Mounting it brings in the wallet adapter,
 * web3.js and the wallet picker; autoConnect restores a wallet the person already approved.
 */
export default function WalletPanel(props: { onDone?: (usdc: number) => void; onSuccess?: (usdc: number) => void; compact?: boolean }) {
  return (
    <SolanaProvider>
      <WalletBody {...props} />
    </SolanaProvider>
  )
}

function WalletBody({ onDone, onSuccess, compact }: { onDone?: (usdc: number) => void; onSuccess?: (usdc: number) => void; compact?: boolean }) {
  const { publicKey, wallet, disconnect, connecting } = useWallet()
  const { openModal } = useWalletUi()
  const { usdc, sol, loading, error, refresh } = useBalances()

  // A connected wallet counts as set up for flows that track completion.
  const connected = !!publicKey
  useEffect(() => {
    if (connected) onSuccess?.(usdc ?? 0)
  }, [connected, usdc, onSuccess])

  if (!publicKey) {
    return (
      <div>
        {!compact && (
          <p className="text-slate">
            Connect Phantom, Solflare, Backpack or any Solana wallet. Your stake is taken from it only when you join a
            challenge, and only after you approve.
          </p>
        )}
        <Button className="mt-5 w-full" onClick={openModal} busy={connecting}>
          {connecting ? 'Waiting for your wallet' : 'Choose your wallet'}
        </Button>
      </div>
    )
  }

  const empty = usdc === 0
  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-calm-soft px-4 py-3 text-sm">
        <span className="inline-flex min-w-0 items-center gap-2 font-semibold text-calm">
          {wallet && <img src={wallet.adapter.icon} alt="" className="size-5 rounded-md" />}
          <span className="truncate">{wallet?.adapter.name} connected</span>
        </span>
        <span className="flex items-center gap-3">
          <span className="text-slate tabular">{shortAddress(publicKey.toBase58())}</span>
          <button type="button" onClick={() => disconnect()} className="font-semibold text-slate hover:text-ink">
            Disconnect
          </button>
        </span>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <dt className="text-sm text-slate">USDC for stakes</dt>
          <dd className="mt-1 font-display text-2xl font-semibold tabular">
            {loading ? <span className="inline-block h-7 w-20 animate-pulse rounded-md bg-tile" /> : money(usdc ?? 0)}
          </dd>
        </div>
        <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <dt className="text-sm text-slate">SOL for network fees</dt>
          <dd className="mt-1 font-display text-2xl font-semibold tabular">
            {loading ? <span className="inline-block h-7 w-16 animate-pulse rounded-md bg-tile" /> : money(sol ?? 0, 4)}
          </dd>
        </div>
      </dl>
      {error && (
        <p className="mt-3 text-sm text-miss">
          {error}{' '}
          <button type="button" onClick={refresh} className="font-semibold underline">
            Try again
          </button>
        </p>
      )}

      {!loading && empty && (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          This wallet has no USDC yet. Send some to {shortAddress(publicKey.toBase58())} from an exchange, or add money
          in local currency instead.
          {cluster === 'devnet' && (
            <>
              {' '}
              On devnet, get test USDC from{' '}
              <a href="https://faucet.circle.com" target="_blank" rel="noreferrer" className="font-semibold underline">
                Circle’s faucet
              </a>
              .
            </>
          )}
        </p>
      )}
      {!loading && !empty && (
        <p className="mt-4 text-[15px] text-slate">
          Joining a challenge moves its stake from this wallet into escrow. You’ll approve each one in {wallet?.adapter.name}.
        </p>
      )}

      {onDone && (
        <Button className="mt-5 w-full" onClick={() => onDone(usdc ?? 0)}>
          Continue
        </Button>
      )}
      {cluster !== 'mainnet-beta' && (
        <p className="mt-3 text-center text-xs text-slate">Connected to Solana {cluster}</p>
      )}
    </div>
  )
}

