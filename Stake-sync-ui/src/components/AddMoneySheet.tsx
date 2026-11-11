import { useState } from 'react'
import { Coins, CreditCard, Wallet as WalletIcon } from 'lucide-react'
import { Button } from './ui'
import { useAuth, type WalletPath } from '../auth/context'
import { cx } from '../lib/format'
import { useLedger } from '../state/ledger-context'
import { AddMoney } from './AddMoney'
import { BuyCreditsSheet } from './BuyCreditsSheet'
import { Sheet } from './Sheet'
import { useToast } from '../toast/context'

/**
 * Add money as USDC: send it to your address, or top up from a wallet you connect. Opens over the current flow
 * so nobody loses their place, and reports the amount added.
 */
export function AddMoneySheet({ onClose, onAdded, need }: { onClose: () => void; onAdded?: (usdc: number) => void; need?: number }) {
  const ledger = useLedger()
  if (!ledger.realMoney) return <BuyCreditsSoon onClose={onClose} />
  return <AddUsdc onClose={onClose} onAdded={onAdded} need={need} />
}

/** Until mainnet: credits are the only balance, and buying more is coming soon. */
function BuyCreditsSoon({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Buy credits" onClose={onClose}>
      <span className="inline-flex text-sm font-semibold text-gold-ink">Coming soon</span>
      <p className="mt-4 text-[15px]">Soon you’ll be able to top up your credits with a card, or by paying from your crypto wallet. Your wallet is only used to buy credits. Joining a challenge never charges it.</p>
      <ul className="mt-5 space-y-3 text-[15px]">
        <li className="flex items-center gap-3">
          <CreditCard size={18} className="shrink-0 text-slate" /> Pay by card
        </li>
        <li className="flex items-center gap-3">
          <WalletIcon size={18} className="shrink-0 text-slate" /> Pay from your crypto wallet
        </li>
        <li className="flex items-center gap-3">
          <Coins size={18} className="shrink-0 text-slate" /> Until then, stake your free welcome credits
        </li>
      </ul>
      <div className="mt-6 grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button to="/explore" onClick={onClose}>
          Find a challenge
        </Button>
      </div>
    </Sheet>
  )
}

function AddUsdc({ onClose, onAdded, need }: { onClose: () => void; onAdded?: (usdc: number) => void; need?: number }) {
  const ledger = useLedger()
  const toast = useToast()
  const { session } = useAuth()
  const [path, setPath] = useState<WalletPath>(session?.walletPath ?? 'local')
  // Naira can't become USDC here: Paystack holds it, and it buys credits for credit challenges instead.
  const [naira, setNaira] = useState(false)
  if (naira) return <BuyCreditsSheet onClose={onClose} />
  return (
    <Sheet title={need ? `Add at least $${need.toFixed(2)}` : 'Add money'} onClose={onClose}>
      <div className={cx('grid grid-cols-2 gap-1 rounded-xl bg-ground p-1')} role="tablist" aria-label="How to add money">
        {(
          [
            ['local', 'Send USDC'],
            ['connect', 'Connect a wallet'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={path === k}
            onClick={() => setPath(k)}
            className={cx('h-10 rounded-lg text-sm font-semibold transition-colors', path === k ? 'bg-surface shadow-sm' : 'text-slate hover:text-ink')}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="mt-5">
        <AddMoney
          key={path}
          path={path}
          compact
          onDone={(usdc) => {
            ledger.refresh() // USDC sent to the wallet from elsewhere shows up here
            toast(path === 'local' ? { title: 'Watching for your USDC', body: 'Your balance updates as soon as it arrives, usually within a minute.' } : { title: 'Wallet ready', body: `It holds $${usdc.toFixed(2)}.` })
            onAdded?.(usdc)
            onClose()
          }}
        />
      </div>
      <div className="mt-6 rounded-2xl bg-ground p-4">
        <p className="text-[15px] font-semibold">Paying in naira?</p>
        <p className="mt-1 text-sm text-slate">Buy credits by card, bank transfer or USSD on Paystack. Credits are for credit challenges and can be withdrawn to your bank.</p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => setNaira(true)}>
          <CreditCard size={16} /> Buy credits with naira
        </Button>
      </div>
    </Sheet>
  )
}
