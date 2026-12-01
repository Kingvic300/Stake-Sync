import { useEffect, useState } from 'react'
import { Button } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'
import { CREDITS_PER_USD, cr, crNum, creditsToUsd } from '../../lib/format'
import { EVM_PARAMS, EVM_USDT, fmt, fromBase, MAX_CREDITS, MAX_USD, MIN_CREDITS, MIN_USD, toBase, type TopupChain } from './chains'
import { useConfirmTopup } from './useConfirmTopup'

/**
 * Pay from an EVM wallet (MetaMask, Trust, Coinbase Wallet, Rabby, OKX…) on Base, BNB Chain,
 * Ethereum, Arbitrum or Polygon. Pays in USDC directly, or swaps the chain's coin or USDT to USDC in
 * the person's own wallet first (LI.FI finds the route). Then a USDC transfer to the company wallet
 * carries their tag in its calldata, which is how the server knows whose it is.
 */

interface Eip1193 {
  request(args: { method: string; params?: unknown }): Promise<unknown>
}
interface EvmWallet {
  id: string
  name: string
  icon?: string
  provider: Eip1193
}

/** An older wallet that injects itself as window.ethereum without announcing. */
const injected = () => (window as unknown as { ethereum?: Eip1193 }).ethereum

/** Wallets announce themselves (EIP-6963); an older injected wallet is the fallback. */
function useEvmWallets() {
  const [wallets, setWallets] = useState<EvmWallet[]>([])
  useEffect(() => {
    const found = new Map<string, EvmWallet>()
    const onAnnounce = (e: Event) => {
      const d = (e as CustomEvent<{ info: { uuid: string; name: string; icon: string; rdns: string }; provider: Eip1193 }>).detail
      found.set(d.info.rdns || d.info.uuid, { id: d.info.rdns || d.info.uuid, name: d.info.name, icon: d.info.icon, provider: d.provider })
      setWallets([...found.values()])
    }
    window.addEventListener('eip6963:announceProvider', onAnnounce)
    window.dispatchEvent(new Event('eip6963:requestProvider'))
    const t = setTimeout(() => {
      const eth = injected()
      if (!found.size && eth) setWallets([{ id: 'injected', name: 'Browser wallet', provider: eth }])
    }, 500)
    return () => {
      window.removeEventListener('eip6963:announceProvider', onAnnounce)
      clearTimeout(t)
    }
  }, [])
  return wallets
}

const NATIVE = '0x0000000000000000000000000000000000000000'
const hex = (v: bigint) => `0x${v.toString(16)}`
const word = (h: string) => h.toLowerCase().replace(/^0x/, '').padStart(64, '0')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function balanceOf(p: Eip1193, token: string, owner: string) {
  if (token === NATIVE) return BigInt((await p.request({ method: 'eth_getBalance', params: [owner, 'latest'] })) as string)
  return BigInt((await p.request({ method: 'eth_call', params: [{ to: token, data: `0x70a08231${word(owner)}` }, 'latest'] })) as string)
}

async function allowance(p: Eip1193, token: string, owner: string, spender: string) {
  return BigInt((await p.request({ method: 'eth_call', params: [{ to: token, data: `0xdd62ed3e${word(owner)}${word(spender)}` }, 'latest'] })) as string)
}

async function send(p: Eip1193, tx: { from: string; to: string; data: string; value?: string; gas?: string }) {
  return (await p.request({ method: 'eth_sendTransaction', params: [tx] })) as string
}

/** Waits for the wallet's network to include the transaction; throws if it failed. */
async function mined(p: Eip1193, hash: string) {
  for (let i = 0; i < 150; i++) {
    const r = (await p.request({ method: 'eth_getTransactionReceipt', params: [hash] }).catch(() => null)) as { status: string } | null
    if (r) {
      if (r.status !== '0x1') throw new ApiError('That transaction failed on the network. Nothing was taken except the network fee.', 'failed', 0)
      return
    }
    await sleep(2_000)
  }
  throw new ApiError('That’s taking a long time to confirm. Check your wallet, then try again.', 'slow', 0)
}

async function switchChain(p: Eip1193, chain: TopupChain) {
  const want = hex(BigInt(chain.chainId))
  const now = (await p.request({ method: 'eth_chainId' })) as string
  if (now.toLowerCase() === want) return
  try {
    await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: want }] })
  } catch (e) {
    if ((e as { code?: number }).code !== 4902) throw e
    const extra = EVM_PARAMS[chain.id]!
    await p.request({
      method: 'wallet_addEthereumChain',
      params: [{ chainId: want, chainName: chain.name, rpcUrls: [extra.rpc], nativeCurrency: { name: extra.nativeName, symbol: chain.native, decimals: 18 }, blockExplorerUrls: [chain.explorer.replace(/tx\/$/, '')] }],
    })
  }
}

interface SwapQuote {
  fromAmount: bigint
  approval: string | null
  tx: { to: string; data: string; value: string; gasLimit?: string }
}

/** A same-chain swap that delivers at least `usdcOut` USDC back to the person's own wallet. */
async function swapQuote(chain: TopupChain, fromToken: string, usdcOut: bigint, owner: string): Promise<SwapQuote> {
  const q = new URLSearchParams({
    fromChain: String(chain.chainId),
    toChain: String(chain.chainId),
    fromToken,
    toToken: chain.usdc,
    // 1% over, so slippage still leaves enough; any extra USDC stays in their wallet.
    toAmount: (usdcOut + usdcOut / 100n).toString(),
    fromAddress: owner,
    toAddress: owner,
    slippage: '0.005',
  })
  const r = await fetch(`https://li.quest/v1/quote/toAmount?${q}`)
  const j = (await r.json().catch(() => ({}))) as { message?: string; estimate?: { fromAmount: string; approvalAddress?: string }; transactionRequest?: { to: string; data: string; value?: string; gasLimit?: string } }
  if (!r.ok || !j.estimate || !j.transactionRequest) throw new ApiError('No swap route for that amount right now. Try another amount or pay in USDC.', 'no_route', 0)
  return { fromAmount: BigInt(j.estimate.fromAmount), approval: j.estimate.approvalAddress ?? null, tx: { ...j.transactionRequest, value: j.transactionRequest.value ?? '0x0' } }
}

type Coin = 'usdc' | 'native' | 'usdt'

export default function PayFromEvm({ chain, tag }: { chain: TopupChain; tag: string }) {
  const wallets = useEvmWallets()
  const toast = useToast()
  const confirm = useConfirmTopup()
  const [wallet, setWallet] = useState<{ w: EvmWallet; address: string } | null>(null)
  const [credits, setCredits] = useState(10)
  const [coin, setCoin] = useState<Coin>('usdc')
  const [quote, setQuote] = useState<{ key: string; amount: number } | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const ok = Number.isInteger(credits) && credits >= MIN_CREDITS && credits <= MAX_CREDITS
  const usdt = EVM_USDT[chain.id]
  const coins: [Coin, string][] = [['usdc', 'USDC'], ['native', chain.native], ...(usdt ? ([['usdt', 'USDT']] as [Coin, string][]) : [])]
  const fromToken = coin === 'native' ? NATIVE : coin === 'usdt' ? usdt!.address : chain.usdc
  const fromDecimals = coin === 'native' ? 18 : coin === 'usdt' ? usdt!.decimals : chain.decimals
  const usd = creditsToUsd(credits)
  const key = `${chain.id}:${coin}:${credits}`

  // What it costs in the chosen coin, refreshed while the sheet is open.
  useEffect(() => {
    if (!ok || coin === 'usdc') return
    let alive = true
    const owner = wallet?.address ?? '0x1111111111111111111111111111111111111111'
    const load = () =>
      swapQuote(chain, fromToken, toBase(usd, chain.decimals), owner)
        .then((q) => alive && (setQuote({ key, amount: fromBase(q.fromAmount, fromDecimals) }), setQuoteError(null)))
        .catch((e) => alive && setQuoteError(e instanceof ApiError ? e.message : 'Couldn’t get a price. Check your connection.'))
    const t = setTimeout(load, 400)
    const every = setInterval(load, 30_000)
    return () => {
      alive = false
      clearTimeout(t)
      clearInterval(every)
    }
  }, [chain, coin, credits, fromToken, fromDecimals, key, ok, wallet?.address])

  async function connect(w: EvmWallet) {
    try {
      const [address] = (await w.provider.request({ method: 'eth_requestAccounts' })) as string[]
      if (address) setWallet({ w, address: address.toLowerCase() })
    } catch {
      toast({ tone: 'error', title: 'Couldn’t connect', body: `${w.name} didn’t connect. Open it and try again.`, inbox: false })
    }
  }

  async function pay() {
    if (!wallet || !ok) return
    const p = wallet.w.provider
    const owner = wallet.address
    const need = toBase(usd, chain.decimals)
    setBusy(true)
    try {
      setStatus(`Switching your wallet to ${chain.name}…`)
      await switchChain(p, chain)
      let have = await balanceOf(p, chain.usdc, owner)
      if (coin !== 'usdc' && have < need) {
        const q = await swapQuote(chain, fromToken, need - have, owner)
        const balance = await balanceOf(p, fromToken, owner)
        if (balance < q.fromAmount) throw new ApiError(`You need about ${fmt(fromBase(q.fromAmount, fromDecimals))} ${coin === 'native' ? chain.native : 'USDT'}, plus a little ${chain.native} for network fees.`, 'short', 0)
        if (fromToken !== NATIVE && q.approval) {
          const current = await allowance(p, fromToken, owner, q.approval)
          if (current < q.fromAmount) {
            // USDT on Ethereum refuses to change a non-zero allowance, so clear it first.
            if (current > 0n && chain.id === 'ethereum') {
              setStatus('Approve resetting the USDT allowance in your wallet…')
              await mined(p, await send(p, { from: owner, to: fromToken, data: `0x095ea7b3${word(q.approval)}${word('0')}` }))
            }
            setStatus('Approve the swap in your wallet…')
            await mined(p, await send(p, { from: owner, to: fromToken, data: `0x095ea7b3${word(q.approval)}${word(q.fromAmount.toString(16))}` }))
          }
        }
        setStatus(`Approve the swap to USDC in your wallet…`)
        const swapHash = await send(p, { from: owner, to: q.tx.to, data: q.tx.data, value: q.tx.value, ...(q.tx.gasLimit ? { gas: q.tx.gasLimit } : {}) })
        setStatus('Swapping to USDC…')
        await mined(p, swapHash)
        have = await balanceOf(p, chain.usdc, owner)
      }
      if (have < need) throw new ApiError(`Your wallet has ${fmt(fromBase(have, chain.decimals), 2)} USDC on ${chain.name}; this needs ${usd}.`, 'short', 0)
      setStatus(`Approve sending ${usd} USDC in your wallet…`)
      // transfer(treasury, amount) with the person's tag as 8 extra bytes.
      const data = `0xa9059cbb${word(chain.treasury)}${word(need.toString(16))}${BigInt(tag).toString(16).padStart(16, '0')}`
      const hash = await send(p, { from: owner, to: chain.usdc, data })
      setStatus('Sent. Confirming…')
      await confirm(chain, hash, usd, setStatus)
      setStatus(null)
    } catch (e) {
      const declined = (e as { code?: number }).code === 4001
      toast({ tone: 'error', title: declined ? 'Cancelled in your wallet' : 'Top-up didn’t go through', body: declined ? 'Nothing was sent.' : e instanceof ApiError ? e.message : 'Nothing was sent. Please try again.', inbox: false })
      setStatus(null)
    } finally {
      setBusy(false)
    }
  }

  const current = quote && quote.key === key ? quote : null

  return (
    <div>
      <label className="block">
        <span className="text-sm font-semibold">Credits to buy</span>
        <span className="mt-0.5 block text-sm text-slate">{CREDITS_PER_USD} credits = 1 USDC. The least you can buy is {cr(MIN_USD)}; the most is {crNum(MAX_USD)}.</span>
        <span className="relative mt-2 block">
          <input
            inputMode="numeric"
            value={credits || ''}
            onChange={(e) => setCredits(Number(e.target.value.replace(/\D/g, '').slice(0, 5)) || 0)}
            aria-invalid={!ok}
            className={cx(inputClass, 'pr-20 font-display text-lg font-semibold tabular')}
          />
          <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-slate">credits</span>
        </span>
      </label>

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold">Pay with</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {coins.map(([k, l]) => (
            <button
              key={k}
              type="button"
              aria-pressed={coin === k}
              onClick={() => setCoin(k)}
              className={cx('h-10 rounded-full px-4 text-sm font-semibold ring-1 ring-inset', coin === k ? 'bg-ink text-white ring-ink' : 'ring-line hover:ring-slate')}
            >
              {l}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-slate">
          {coin === 'usdc'
            ? `${ok ? usd : '–'} USDC from your wallet on ${chain.name}.`
            : quoteError
              ? quoteError
              : current
                ? `About ${fmt(current.amount)} ${coin === 'native' ? chain.native : 'USDT'}, swapped to USDC in your wallet first. Stake-Sync only ever receives USDC.`
                : 'Getting the price…'}
        </p>
      </fieldset>

      {wallet ? (
        <>
          <p className="mt-4 text-sm text-slate">
            Connected: {wallet.w.name} ({wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}). You’ll also need a little {chain.native} for network fees.
          </p>
          <Button className="mt-4 w-full" busy={busy} disabled={!ok || (coin !== 'usdc' && !current)} onClick={() => void pay()}>
            Buy {ok ? credits : ''} credits
          </Button>
        </>
      ) : wallets.length ? (
        <div className="mt-5 grid gap-2">
          {wallets.map((w) => (
            <Button key={w.id} variant="secondary" className="w-full" onClick={() => void connect(w)}>
              {w.icon && <img src={w.icon} alt="" className="mr-2 size-5 rounded" />}
              Connect {w.name}
            </Button>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-2xl bg-tile p-4 text-[15px]">
          No wallet found in this browser. Install MetaMask, Trust Wallet or Coinbase Wallet, or open Stake-Sync in your wallet app’s browser.
        </p>
      )}
      {status && <p className="mt-3 text-sm font-semibold text-cobalt-deep" role="status">{status}</p>}
      <p className="mt-3 text-sm text-slate">Send from your own wallet here, not from an exchange: an exchange can’t add the tag that says the payment is yours.</p>
    </div>
  )
}
