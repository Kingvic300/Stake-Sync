import { CreditCard, Landmark } from 'lucide-react'
import { useApiData } from '../lib/useApiData'
import { VeilPay, type VeilInfo } from '../wallet/veil/VeilPay'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'

/**
 * Buy credits. Veil is the only way to add money: the person pays USDC from their Veil wallet, and the
 * server confirms each payment on Stellar before adding credits. Bought credits can be withdrawn, along
 * with anything you win with them.
 */
export function BuyCreditsSheet(props: { onClose: () => void; start?: 'naira' | 'usdc' }) {
  const veil = useApiData<VeilInfo>('/credits/deposit/veil')
  // Wait for Veil's answer before drawing the sheet.
  const loading = !veil.data && !veil.error
  // Couldn't load (the toast says so): offer a retry, never "Coming soon" for what may be live.
  const failed = !veil.data?.enabled && Boolean(veil.error)
  const live = veil.data?.enabled && veil.data.address && veil.data.minUsdc && veil.data.maxUsdc ? veil.data : null

  return (
    <Sheet title="Buy credits" onClose={props.onClose}>
      {loading ? (
        <div className="space-y-3">
          <Bone className="h-10 w-full" />
          <Bone className="h-28 w-full" />
        </div>
      ) : failed ? (
        <div>
          <p className="text-[15px]">We couldn’t load the ways to buy credits. Check your connection and try again.</p>
          <Button variant="secondary" className="mt-5 w-full" onClick={() => veil.refresh()}>
            Try again
          </Button>
        </div>
      ) : live ? (
        <div className="mt-1">
          <VeilPay info={{ address: live.address!, minUsdc: live.minUsdc!, maxUsdc: live.maxUsdc! }} onDone={props.onClose} />
        </div>
      ) : (
        <Soon />
      )}
      {!loading && !failed && (
        <p className="mt-6 text-sm text-slate">Bought credits work in bought-credit challenges. You can withdraw them, and what you win with them, to your bank account.</p>
      )}
    </Sheet>
  )
}

function Soon() {
  return (
    <>
      <span className="inline-flex text-sm font-semibold text-gold-ink">Coming soon</span>
      <p className="mt-4 text-[15px]">Adding money with Veil isn’t open yet. It will be here once it is.</p>
      <ul className="mt-5 space-y-3 text-[15px]">
        <li className="flex items-center gap-3">
          <Landmark size={18} className="shrink-0 text-slate" /> Veil wallet in USDC
        </li>
        <li className="flex items-center gap-3">
          <CreditCard size={18} className="shrink-0 text-slate" /> Card and bank transfers are not offered
        </li>
      </ul>
    </>
  )
}
