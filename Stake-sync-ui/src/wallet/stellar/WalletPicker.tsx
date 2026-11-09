import { AlertCircle, ArrowUpRight, ChevronDown, ChevronRight, Loader2, ShieldCheck } from 'lucide-react'
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { Sheet } from '../../components/Sheet'
import { Bone } from '../../components/Skeleton'
import { cx } from '../../lib/format'
import { adaptXbull, describeWalletError, onWalletConnectClosed, StellarWalletsKit, type SupportedWallet, WALLET_CONNECT_ID, walletConnectReady } from './kit'
import { finish, isOpenFor, registerHost, subscribe } from './picker-store'

/**
 * Our own "choose a Stellar wallet" sheet, in place of the kit's modal: the app's own look, wallets
 * you have first, and a plain error on the wallet that failed (the kit's modal showed raw ones like
 * "t.getAddress is not a function" from an out-of-date xBull extension).
 *
 * `pickStellarWallet()` (picker-store.ts) opens it.
 */

const RECENT = 'stakesync.stellar.recent'
function recentIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function rememberRecent(id: string) {
  try {
    localStorage.setItem(RECENT, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 5)))
  } catch {
    // Storage blocked: the order just isn't remembered.
  }
}

/** What kind of wallet it is, in words. */
function kind(w: SupportedWallet) {
  if (w.id === WALLET_CONNECT_ID) return 'xBull and other phone wallets. Scan a QR code'
  if (w.id === 'albedo') return 'Web wallet, no install needed'
  if (w.id === 'xbull') return 'Extension or web app'
  if (w.id === 'lobstr') return 'Extension'
  if (w.type === 'HW_WALLET') return 'Hardware wallet'
  return 'Browser extension'
}

/**
 * Mount anywhere a Stellar wallet can be connected. Several can be mounted at once; only the first
 * draws the sheet.
 */
export function StellarPickerHost() {
  const id = useId()
  useEffect(() => registerHost(id), [id])
  const open = useSyncExternalStore(subscribe, () => isOpenFor(id))
  return open ? <Picker onClose={() => finish(null)} /> : null
}

function Picker({ onClose }: { onClose: () => void }) {
  const [wallets, setWallets] = useState<SupportedWallet[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; text: string } | null>(null)
  const [more, setMore] = useState(false)
  // Each connect attempt's number; a late answer from an attempt that was given up on is ignored.
  const attempt = useRef(0)

  useEffect(() => {
    let alive = true
    StellarWalletsKit.refreshSupportedWallets()
      .then((list) => alive && setWallets(list.filter((w) => w.type !== 'HW_WALLET')))
      .catch(() => alive && setWallets([]))
    return () => {
      alive = false
    }
  }, [])

  async function choose(w: SupportedWallet) {
    if (busy) return
    const wc = w.id === WALLET_CONNECT_ID
    if (!w.isAvailable && !wc) {
      window.open(w.url, '_blank', 'noopener')
      return
    }
    const mine = ++attempt.current
    setBusy(w.id)
    setError(null)
    let stopWatching = () => {}
    try {
      if (w.id === 'xbull') adaptXbull()
      if (wc) await walletConnectReady()
      StellarWalletsKit.setWallet(w.id)
      // Closing the QR window doesn't end WalletConnect's wait, so stop waiting here instead.
      if (wc)
        stopWatching = onWalletConnectClosed(() => {
          if (attempt.current !== mine) return
          attempt.current++
          setBusy(null)
        })
      const { address } = await StellarWalletsKit.fetchAddress()
      if (attempt.current !== mine) return
      if (!address) throw new Error(`${w.name} didn’t share an address.`)
      rememberRecent(w.id)
      finish({ address, id: w.id, name: w.name, icon: w.icon || null })
    } catch (e) {
      if (attempt.current !== mine) return
      setError({ id: w.id, text: describeWalletError(e, w.name) })
      setBusy(null)
    } finally {
      stopWatching()
    }
  }

  // Opened inside a wallet's own browser: connect to it straight away.
  const wrapper = wallets?.find((w) => w.isPlatformWrapper && w.isAvailable)
  useEffect(() => {
    if (wrapper) void choose(wrapper)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrapper?.id])

  const recent = recentIds()
  const rank = (w: SupportedWallet) => {
    const r = recent.indexOf(w.id)
    return r === -1 ? 100 : r
  }
  // WalletConnect counts as ready even while its client is still starting; choose() waits for it.
  const usable = (w: SupportedWallet) => w.isAvailable || w.id === WALLET_CONNECT_ID
  const ready = (wallets ?? []).filter(usable).sort((a, b) => rank(a) - rank(b))
  const missing = (wallets ?? []).filter((w) => !usable(w))

  return (
    <Sheet title="Connect a Stellar wallet" onClose={onClose} width={440}>
      <p className="text-[15px] text-slate">Pick the wallet that holds your USDC. You approve every payment in the wallet itself.</p>

      {error && (
        <div role="alert" className="mt-4 flex gap-3 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>{error.text}</p>
        </div>
      )}

      {!wallets ? (
        <div className="mt-5 space-y-2">
          <Bone className="h-16 w-full" />
          <Bone className="h-16 w-full" />
          <Bone className="h-16 w-full" />
        </div>
      ) : (
        <>
          {ready.length > 0 && (
            <section className="mt-5">
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate uppercase">Ready to connect</h3>
              <ul className="space-y-2">
                {ready.map((w) => (
                  <li key={w.id}>
                    <WalletRow wallet={w} recent={recent[0] === w.id} busy={busy === w.id} disabled={!!busy && busy !== w.id} failed={error?.id === w.id} onClick={() => void choose(w)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {missing.length > 0 && (
            <section className="mt-5">
              <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="flex w-full items-center justify-between rounded-xl py-2 text-sm font-semibold text-slate hover:text-ink">
                <span>{ready.length ? `Other wallets (${missing.length})` : `Get a Stellar wallet (${missing.length})`}</span>
                <ChevronDown size={16} className={cx('transition-transform', (more || !ready.length) && 'rotate-180')} />
              </button>
              {(more || !ready.length) && (
                <ul className="mt-1 grid grid-cols-2 gap-2">
                  {missing.map((w) => (
                    <li key={w.id}>
                      <a href={w.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 rounded-xl p-2.5 ring-1 ring-line ring-inset transition-colors hover:bg-ground">
                        <WalletIcon wallet={w} size={28} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{w.name}</span>
                        <ArrowUpRight size={14} className="shrink-0 text-slate" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {!ready.length && !missing.length && <p className="mt-5 text-[15px]">No Stellar wallets could be loaded. Refresh the page and try again.</p>}
        </>
      )}

      <p className="mt-6 flex items-start gap-2 text-sm text-slate">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-calm" />
        Stake-Sync never sees your secret key or recovery phrase. New to Stellar? LOBSTR and Freighter are the easiest to start with.
      </p>
    </Sheet>
  )
}

function WalletIcon({ wallet, size }: { wallet: SupportedWallet; size: number }) {
  const [broken, setBroken] = useState(false)
  if (!wallet.icon || broken) {
    return (
      <span className="grid shrink-0 place-items-center rounded-xl bg-tile text-sm font-bold text-slate" style={{ width: size, height: size }}>
        {wallet.name.slice(0, 1)}
      </span>
    )
  }
  return <img src={wallet.icon} alt="" width={size} height={size} onError={() => setBroken(true)} className="shrink-0 rounded-xl bg-white object-contain ring-1 ring-line" style={{ width: size, height: size }} />
}

function WalletRow({ wallet, recent, busy, disabled, failed, onClick }: { wallet: SupportedWallet; recent: boolean; busy: boolean; disabled: boolean; failed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy}
      className={cx(
        'flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset transition-colors',
        busy ? 'bg-cobalt-soft ring-cobalt/40' : failed ? 'ring-gold/60 hover:bg-ground' : 'ring-line hover:bg-ground',
        disabled && 'opacity-50',
      )}
    >
      <WalletIcon wallet={wallet} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{wallet.name}</span>
          {recent && <span className="rounded-full bg-calm-soft px-2 py-0.5 text-xs font-semibold text-calm">Last used</span>}
        </span>
        <span className="block truncate text-sm text-slate">{busy ? (wallet.id === WALLET_CONNECT_ID ? 'Scan the QR code with xBull or your wallet app' : `Approve the request in ${wallet.name}`) : failed ? 'Tap to try again' : kind(wallet)}</span>
      </span>
      {busy ? <Loader2 size={18} className="shrink-0 animate-spin text-cobalt" /> : <ChevronRight size={18} className="shrink-0 text-slate" />}
    </button>
  )
}
