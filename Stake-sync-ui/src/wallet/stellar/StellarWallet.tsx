import { useCallback, useEffect, useState, useSyncExternalStore, type ComponentProps } from 'react'
import { useAuth } from '../../auth/context'
import { CopyAddress } from '../../components/CopyAddress'
import { Button } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { linkWallet } from '../../lib/payments'
import { useLedger } from '../../state/ledger-context'
import { useToast } from '../../toast/context'
import { shortAddress } from '../config'
import { SendForm } from '../SendForm'
import type { SignBytes } from '../sendUsdc'
import { makeMainWallet } from '../walletApi'
import { KitEventType, signStellarMessage, startKit, stellarSigner, StellarWalletsKit } from './kit'
import { pickStellarWallet } from './picker-store'
import { StellarPickerHost } from './WalletPicker'

// ---------- connection state, shared by every Stellar component on the page ----------

interface Conn {
  address: string | null
  walletName: string | null
  walletIcon: string | null
  connecting: boolean
}

const KEY = 'stakesync.stellar.wallet'
let state: Conn = { address: null, walletName: null, walletIcon: null, connecting: false }
const listeners = new Set<() => void>()
const set = (patch: Partial<Conn>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

function remember(c: Conn) {
  try {
    if (c.address) localStorage.setItem(KEY, JSON.stringify({ address: c.address, walletName: c.walletName, walletIcon: c.walletIcon }))
    else localStorage.removeItem(KEY)
  } catch {
    // Storage blocked: they'll reconnect next visit.
  }
}

let booted = false
function boot() {
  if (booted) return
  booted = true
  startKit()
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Conn> | null
    if (saved?.address) set({ address: saved.address, walletName: saved.walletName ?? null, walletIcon: saved.walletIcon ?? null })
  } catch {
    // Nothing saved.
  }
  StellarWalletsKit.on(KitEventType.STATE_UPDATED, (e) => {
    if (e.payload.address && e.payload.address !== state.address) {
      set({ address: e.payload.address })
      remember(state)
    }
  })
  StellarWalletsKit.on(KitEventType.DISCONNECT, () => {
    set({ address: null, walletName: null, walletIcon: null })
    remember(state)
  })
}

export function useStellar() {
  boot()
  const conn = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
  // Errors are shown inside the picker, on the wallet that failed.
  const connect = useCallback(async () => {
    set({ connecting: true })
    try {
      const picked = await pickStellarWallet()
      if (picked) {
        set({ address: picked.address, walletName: picked.name, walletIcon: picked.icon })
        remember(state)
      }
    } finally {
      set({ connecting: false })
    }
  }, [])

  const disconnect = useCallback(async () => {
    await StellarWalletsKit.disconnect().catch(() => undefined)
    set({ address: null, walletName: null, walletIcon: null })
    remember(state)
  }, [])

  const signer: SignBytes | null = conn.address ? stellarSigner(conn.address) : null
  return { ...conn, connect, disconnect, signer }
}

// ---------- balances from Horizon ----------

const HORIZON = 'https://horizon.stellar.org'
const USDC_ISSUER = 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN'

interface Balances {
  usdc: number | null
  xlm: number | null
  /** The account exists on the network (it holds the 1 XLM minimum). */
  active: boolean
  trustline: boolean
}

function useStellarBalances(address: string | null) {
  const [b, setB] = useState<{ for: string; v: Balances | null; error: boolean } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!address) return
    let alive = true
    fetch(`${HORIZON}/accounts/${address}`)
      .then(async (r) => {
        if (r.status === 404) return { usdc: 0, xlm: 0, active: false, trustline: false }
        if (!r.ok) throw new Error(String(r.status))
        const a = (await r.json()) as { balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[] }
        const usdc = a.balances.find((x) => x.asset_code === 'USDC' && x.asset_issuer === USDC_ISSUER)
        const xlm = a.balances.find((x) => x.asset_type === 'native')
        return { usdc: usdc ? Number(usdc.balance) : 0, xlm: xlm ? Number(xlm.balance) : 0, active: true, trustline: Boolean(usdc) }
      })
      .then((v) => alive && setB({ for: address, v, error: false }))
      .catch(() => alive && setB({ for: address, v: null, error: true }))
    return () => {
      alive = false
    }
  }, [address, tick])
  const refresh = useCallback(() => setTick((t) => t + 1), [])
  const current = b && b.for === address ? b : null
  return { balances: current?.v ?? null, loading: !!address && !current, error: !!current?.error, refresh }
}

const money = (n: number, digits = 2) => n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })

// ---------- wallet panel ----------

/** Connect, confirm ownership and see balances, for the Stellar network. */
function StellarWalletBodyInner({ onDone, onSuccess, compact }: { onDone?: (usdc: number) => void; onSuccess?: (usdc: number) => void; compact?: boolean }) {
  const { address, walletName, walletIcon, connecting, connect, disconnect } = useStellar()
  const { balances, loading, error, refresh } = useStellarBalances(address)
  const { session, live } = useAuth()
  const toast = useToast()

  useEffect(() => {
    if (error) toast({ tone: 'error', title: 'Couldn’t load your balance', body: 'Check your connection and try again.', action: { label: 'Try again', onClick: refresh }, inbox: false })
  }, [error, refresh, toast])

  const usdc = balances?.usdc ?? 0
  const ready = !!address && (!live || !!session?.wallets?.includes(address))
  useEffect(() => {
    if (ready) onSuccess?.(usdc)
  }, [ready, usdc, onSuccess])

  if (!address) {
    return (
      <div>
        {!compact && (
          <p className="text-slate">
            Connect Freighter, xBull, Albedo, LOBSTR or another Stellar wallet. Your stake is taken from it only when you join a challenge, and only after you approve.
          </p>
        )}
        <Button className="mt-5 w-full" onClick={() => void connect()} busy={connecting}>
          {connecting ? 'Waiting for your wallet' : 'Choose your wallet'}
        </Button>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-calm-soft px-4 py-3 text-sm">
        <span className="flex min-w-0 items-center gap-2.5">
          {walletIcon && <img src={walletIcon} alt="" className="size-8 shrink-0 rounded-lg" />}
          <span className="min-w-0">
            <span className="block truncate font-semibold text-calm">{walletName ?? 'Stellar wallet'} connected</span>
            <CopyAddress address={address} className="-ml-1.5 whitespace-nowrap" />
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-3 whitespace-nowrap">
          <button type="button" onClick={() => void disconnect().then(connect)} className="font-semibold text-slate hover:text-ink">
            Switch
          </button>
          <button type="button" onClick={() => void disconnect()} className="font-semibold text-slate hover:text-ink">
            Disconnect
          </button>
        </span>
      </div>

      <LinkStellarWallet address={address} walletName={walletName} />

      <dl className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-surface p-4">
          <dt className="text-sm text-slate">USDC for stakes</dt>
          <dd className="mt-1 font-display text-2xl font-semibold tabular">
            {loading ? <span className="inline-block h-7 w-20 animate-pulse rounded-md bg-tile" /> : money(usdc)}
          </dd>
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <dt className="text-sm text-slate">XLM</dt>
          <dd className="mt-1 font-display text-2xl font-semibold tabular">
            {loading ? <span className="inline-block h-7 w-16 animate-pulse rounded-md bg-tile" /> : money(balances?.xlm ?? 0, 2)}
          </dd>
          <dd className="mt-1 text-xs text-slate">Stake-Sync pays network fees, so XLM is only for your account’s minimum.</dd>
        </div>
      </dl>

      {!loading && balances && !balances.active && (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          This wallet isn’t activated yet. Send it at least 2 XLM from an exchange, then add USDC to it (in your wallet, add the USDC asset from Circle).
        </p>
      )}
      {!loading && balances?.active && !balances.trustline && (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          Add USDC to this wallet first: in {walletName ?? 'your wallet'}, add the USDC asset issued by Circle ({shortAddress(USDC_ISSUER)}). Then send USDC to {shortAddress(address)}.
        </p>
      )}
      {!loading && balances?.trustline && usdc === 0 && (
        <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          This wallet has no USDC yet. Send USDC on Stellar to {shortAddress(address)} from an exchange or another wallet.
        </p>
      )}
      {!loading && usdc > 0 && (
        <p className="mt-4 text-[15px] text-slate">Joining a challenge moves its stake from this wallet into escrow. You’ll approve each one in {walletName ?? 'your wallet'}.</p>
      )}

      {onDone && (
        <Button className="mt-5 w-full" disabled={!ready} onClick={() => onDone(usdc)}>
          Continue
        </Button>
      )}
    </div>
  )
}

/** Signing a short message proves the wallet is theirs; free, moves no money. */
function LinkStellarWallet({ address, walletName }: { address: string; walletName: string | null }) {
  const { session, live, refreshUser } = useAuth()
  const ledger = useLedger()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!live || session?.wallets?.includes(address)) return null

  async function link() {
    setBusy(true)
    try {
      await linkWallet(address, (m) => signStellarMessage(address, m))
      if (session?.wallets?.length) await makeMainWallet(address)
      await refreshUser()
      ledger.refresh()
      toast({ title: 'Wallet linked', body: 'It’s now your main wallet: your balance, stakes and payouts use it.' })
    } catch (err) {
      toast({ tone: 'error', title: 'Wallet not linked', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-2xl bg-cobalt-soft p-4">
      <p className="font-semibold">One more step: confirm this wallet is yours</p>
      <p className="mt-1 text-[15px] text-slate">{walletName ?? 'Your wallet'} will ask you to sign a short message. It’s free and doesn’t move any money.</p>
      <Button className="mt-3 w-full" onClick={() => void link()} busy={busy}>
        {busy ? 'Waiting for your wallet' : 'Confirm it’s mine'}
      </Button>
    </div>
  )
}

// ---------- signing and sending ----------

function StellarSignInner({ label, busyLabel, disabled, className, onSign, primary }: { label: string; busyLabel?: string; disabled?: boolean; className?: string; onSign: (sign: SignBytes) => Promise<void>; primary?: string }) {
  const { address, connecting, connect, signer } = useStellar()
  const [busy, setBusy] = useState(false)
  const cls = cx('w-full', className)
  if (!address || !signer) {
    return (
      <Button className={cls} onClick={() => void connect()} busy={connecting}>
        {connecting ? 'Waiting for your wallet' : primary ? `Connect ${shortAddress(primary)} to continue` : 'Connect your wallet to continue'}
      </Button>
    )
  }
  if (primary && address !== primary) {
    return <p className="rounded-2xl bg-gold-soft p-3 text-center text-sm text-gold-ink">Switch to {shortAddress(primary)} in your wallet app; that’s where your money is.</p>
  }
  return (
    <Button
      className={cls}
      disabled={disabled}
      busy={busy}
      onClick={async () => {
        if (busy) return
        setBusy(true)
        try {
          await onSign(signer)
        } finally {
          setBusy(false)
        }
      }}
    >
      {busy ? (busyLabel ?? 'Waiting for your wallet') : label}
    </Button>
  )
}

function StellarSendBodyInner({ amount, amountOk, onSent }: { amount: number; amountOk: boolean; onSent: (to: string) => void }) {
  const { address, connecting, connect, signer } = useStellar()
  const primary = useAuth().session?.wallets?.[0]
  if (!primary) {
    return (
      <p className="rounded-2xl bg-ground p-4 text-[15px] text-slate">
        Link a wallet first: choose <span className="font-semibold text-ink">Add money</span>, then <span className="font-semibold text-ink">Crypto wallet</span>.
      </p>
    )
  }
  const blocked = !address ? (
    <Button className="w-full" onClick={() => void connect()} busy={connecting}>
      {connecting ? 'Waiting for your wallet' : `Connect ${shortAddress(primary)} to send`}
    </Button>
  ) : address !== primary ? (
    <p className="rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
      Your money is in {shortAddress(primary)}, but {shortAddress(address)} is connected. Switch to {shortAddress(primary)} in your wallet app to send.
    </p>
  ) : undefined
  return <SendForm amount={amount} amountOk={amountOk} sign={signer} blocked={blocked} onSent={onSent} />
}

// ---------- exports, each carrying the wallet picker so "Connect" works wherever they're shown ----------

export function StellarWalletBody(props: ComponentProps<typeof StellarWalletBodyInner>) {
  return (
    <>
      <StellarWalletBodyInner {...props} />
      <StellarPickerHost />
    </>
  )
}

export function StellarSign(props: ComponentProps<typeof StellarSignInner>) {
  return (
    <>
      <StellarSignInner {...props} />
      <StellarPickerHost />
    </>
  )
}

export function StellarSendBody(props: ComponentProps<typeof StellarSendBodyInner>) {
  return (
    <>
      <StellarSendBodyInner {...props} />
      <StellarPickerHost />
    </>
  )
}
