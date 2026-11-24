import { Connection, LAMPORTS_PER_SOL, PublicKey, Transaction, TransactionInstruction, VersionedTransaction } from '@solana/web3.js'
import { Buffer } from 'buffer'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui'
import { ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'
import { CREDITS_PER_USD, cr, crNum, creditsToUsd } from '../../lib/format'
import { fmt, MAX_CREDITS, MAX_USD, MIN_CREDITS, MIN_USD, type TopupChain } from './chains'
import { useConfirmTopup } from './useConfirmTopup'

/**
 * Pay from a Solana wallet (Phantom, Solflare, Backpack). USDC is sent directly; SOL is swapped to
 * exactly the USDC needed through Jupiter in the person's own wallet first. The USDC transfer to the
 * company wallet carries a memo with their tag, which is how the server knows whose it is.
 */

interface SolanaInjected {
  connect(): Promise<{ publicKey: PublicKey }>
  signAndSendTransaction(tx: Transaction | VersionedTransaction): Promise<{ signature: string }>
}

declare global {
  interface Window {
    phantom?: { solana?: SolanaInjected & { isPhantom?: boolean } }
    solflare?: SolanaInjected & { isSolflare?: boolean }
    backpack?: SolanaInjected
  }
}

const RPC = (import.meta.env.VITE_SOLANA_MAINNET_RPC as string | undefined) || 'https://api.mainnet-beta.solana.com'
const JUPITER = ((import.meta.env.VITE_JUPITER_API as string | undefined) || 'https://lite-api.jup.ag/swap/v1').replace(/\/$/, '')
const WSOL = 'So11111111111111111111111111111111111111112'
const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL')
const MEMO_PROGRAM = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
/** SOL kept back for fees and account rent, so a swap never empties the wallet. */
const SOL_RESERVE = 0.01
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function wallets(): { name: string; w: SolanaInjected }[] {
  const out: { name: string; w: SolanaInjected }[] = []
  if (window.phantom?.solana) out.push({ name: 'Phantom', w: window.phantom.solana })
  if (window.solflare) out.push({ name: 'Solflare', w: window.solflare })
  if (window.backpack) out.push({ name: 'Backpack', w: window.backpack })
  return out
}

const ata = (owner: PublicKey, mint: PublicKey) => PublicKey.findProgramAddressSync([owner.toBuffer(), TOKEN_PROGRAM.toBuffer(), mint.toBuffer()], ATA_PROGRAM)[0]

async function usdcBalance(conn: Connection, owner: PublicKey, mint: PublicKey) {
  const r = await conn.getParsedTokenAccountsByOwner(owner, { mint })
  return r.value.reduce((n, a) => n + BigInt((a.account.data.parsed as { info: { tokenAmount: { amount: string } } }).info.tokenAmount.amount), 0n)
}

/** SOL needed for exactly `micro` USDC (Jupiter exact-out), with its worst case after slippage. */
async function quoteSol(mint: string, micro: bigint) {
  const r = await fetch(`${JUPITER}/quote?inputMint=${WSOL}&outputMint=${mint}&amount=${micro}&swapMode=ExactOut&slippageBps=50`)
  if (!r.ok) throw new ApiError('No swap route for that amount right now. Try another amount or pay in USDC.', 'no_route', 0)
  const q = (await r.json()) as { inAmount: string; otherAmountThreshold: string }
  return { sol: Number(q.inAmount) / LAMPORTS_PER_SOL, maxSol: Number(q.otherAmountThreshold) / LAMPORTS_PER_SOL, raw: q }
}

async function landed(conn: Connection, signature: string) {
  for (let i = 0; i < 90; i++) {
    const s = (await conn.getSignatureStatuses([signature])).value[0]
    if (s?.err) throw new ApiError('That transaction failed on the network. Nothing was sent except the network fee.', 'failed', 0)
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return
    await sleep(2_000)
  }
  throw new ApiError('That’s taking a long time to confirm. Check your wallet, then try again.', 'slow', 0)
}

export default function PayFromSolana({ chain, tag }: { chain: TopupChain; tag: string }) {
  const toast = useToast()
  const confirm = useConfirmTopup()
  const [found] = useState(wallets)
  const [wallet, setWallet] = useState<{ name: string; w: SolanaInjected; owner: PublicKey } | null>(null)
  const [credits, setCredits] = useState(10)
  const [coin, setCoin] = useState<'usdc' | 'sol'>('usdc')
  const [quote, setQuote] = useState<{ credits: number; sol: number } | null>(null)
  const [quoteError, setQuoteError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const ok = Number.isInteger(credits) && credits >= MIN_CREDITS && credits <= MAX_CREDITS

  useEffect(() => {
    if (!ok || coin !== 'sol') return
    let alive = true
    const load = () =>
      quoteSol(chain.usdc, BigInt(Math.round(creditsToUsd(credits) * 1_000_000)))
        .then((q) => alive && (setQuote({ credits, sol: q.sol }), setQuoteError(null)))
        .catch((e) => alive && setQuoteError(e instanceof ApiError ? e.message : 'Couldn’t get the SOL price. Check your connection.'))
    const t = setTimeout(load, 400)
    const every = setInterval(load, 30_000)
    return () => {
      alive = false
      clearTimeout(t)
      clearInterval(every)
    }
  }, [chain.usdc, coin, credits, ok])

  async function connect(name: string, w: SolanaInjected) {
    try {
      const { publicKey } = await w.connect()
      setWallet({ name, w, owner: new PublicKey(publicKey.toString()) })
    } catch {
      toast({ tone: 'error', title: 'Couldn’t connect', body: `${name} didn’t connect. Open it and try again.`, inbox: false })
    }
  }

  async function pay() {
    if (!wallet || !ok) return
    const conn = new Connection(RPC, 'confirmed')
    const mint = new PublicKey(chain.usdc)
    const need = BigInt(Math.round(creditsToUsd(credits) * 1_000_000))
    setBusy(true)
    try {
      let have = await usdcBalance(conn, wallet.owner, mint)
      if (coin === 'sol' && have < need) {
        const q = await quoteSol(chain.usdc, need - have)
        const sol = (await conn.getBalance(wallet.owner)) / LAMPORTS_PER_SOL
        if (sol < q.maxSol + SOL_RESERVE) throw new ApiError(`You need about ${fmt(q.maxSol + SOL_RESERVE)} SOL, including network fees. Your wallet has ${fmt(sol)}.`, 'short', 0)
        const r = await fetch(`${JUPITER}/swap`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ quoteResponse: q.raw, userPublicKey: wallet.owner.toBase58(), wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true, prioritizationFeeLamports: 'auto' }),
        })
        if (!r.ok) throw new ApiError('The swap couldn’t be prepared. Please try again.', 'swap', 0)
        const { swapTransaction } = (await r.json()) as { swapTransaction: string }
        setStatus('Approve the swap to USDC in your wallet…')
        const { signature } = await wallet.w.signAndSendTransaction(VersionedTransaction.deserialize(Buffer.from(swapTransaction, 'base64')))
        setStatus('Swapping to USDC…')
        await landed(conn, signature)
        have = await usdcBalance(conn, wallet.owner, mint)
      }
      if (have < need) throw new ApiError(`Your wallet has ${fmt(Number(have) / 1e6, 2)} USDC on Solana; this needs ${creditsToUsd(credits)}.`, 'short', 0)

      // TransferChecked (USDC, 6 decimals) to the company wallet's USDC account, plus the tag as a memo.
      const amount = Buffer.alloc(8)
      amount.writeBigUInt64LE(need)
      const transfer = new TransactionInstruction({
        programId: TOKEN_PROGRAM,
        keys: [
          { pubkey: ata(wallet.owner, mint), isSigner: false, isWritable: true },
          { pubkey: mint, isSigner: false, isWritable: false },
          { pubkey: ata(new PublicKey(chain.treasury), mint), isSigner: false, isWritable: true },
          { pubkey: wallet.owner, isSigner: true, isWritable: false },
        ],
        data: Buffer.concat([Buffer.from([12]), amount, Buffer.from([6])]),
      })
      const memo = new TransactionInstruction({ programId: MEMO_PROGRAM, keys: [], data: Buffer.from(`stakesync:${tag}`, 'utf8') })
      const { blockhash } = await conn.getLatestBlockhash('confirmed')
      const tx = new Transaction({ feePayer: wallet.owner, recentBlockhash: blockhash }).add(transfer, memo)
      setStatus(`Approve sending ${creditsToUsd(credits)} USDC in your wallet…`)
      const { signature } = await wallet.w.signAndSendTransaction(tx)
      setStatus('Sent. Confirming…')
      await confirm(chain, signature, creditsToUsd(credits), setStatus)
      setStatus(null)
    } catch (e) {
      const declined = /reject|declin|cancel/i.test(String((e as { message?: string })?.message ?? e))
      toast({ tone: 'error', title: declined ? 'Cancelled in your wallet' : 'Top-up didn’t go through', body: declined ? 'Nothing was sent.' : e instanceof ApiError ? e.message : 'Nothing was sent. Please try again.', inbox: false })
      setStatus(null)
    } finally {
      setBusy(false)
    }
  }

  const current = quote && quote.credits === credits ? quote : null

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
          {(
            [
              ['usdc', 'USDC'],
              ['sol', 'SOL'],
            ] as const
          ).map(([k, l]) => (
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
            ? `${ok ? creditsToUsd(credits) : '–'} USDC from your wallet on Solana.`
            : quoteError
              ? quoteError
              : current
                ? `About ${fmt(current.sol)} SOL, swapped to USDC in your wallet first. Stake-Sync only ever receives USDC.`
                : 'Getting the SOL price…'}
        </p>
      </fieldset>

      {wallet ? (
        <>
          <p className="mt-4 text-sm text-slate">
            Connected: {wallet.name} ({wallet.owner.toBase58().slice(0, 4)}…{wallet.owner.toBase58().slice(-4)}). You’ll also need a little SOL for network fees.
          </p>
          <Button className="mt-4 w-full" busy={busy} disabled={!ok || (coin === 'sol' && !current)} onClick={() => void pay()}>
            Buy {ok ? credits : ''} credits
          </Button>
        </>
      ) : found.length ? (
        <div className="mt-5 grid gap-2">
          {found.map(({ name, w }) => (
            <Button key={name} variant="secondary" className="w-full" onClick={() => void connect(name, w)}>
              Connect {name}
            </Button>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-2xl bg-tile p-4 text-[15px]">No Solana wallet found in this browser. Install Phantom, Solflare or Backpack, or open Stake-Sync in your wallet app’s browser.</p>
      )}
      {status && <p className="mt-3 text-sm font-semibold text-cobalt-deep" role="status">{status}</p>}
      <p className="mt-3 text-sm text-slate">Send from your own wallet here, not from an exchange: an exchange can’t add the memo that says the payment is yours.</p>
    </div>
  )
}
