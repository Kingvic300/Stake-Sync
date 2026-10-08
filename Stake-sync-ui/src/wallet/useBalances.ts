import { useConnection, useWallet } from '@solana/wallet-adapter-react'
import { LAMPORTS_PER_SOL } from '@solana/web3.js'
import { useCallback, useEffect, useState } from 'react'
import { usdcMint } from './config'

export interface Balances {
  usdc: number | null
  sol: number | null
  loading: boolean
  error: string | null
  refresh: () => void
}

/** Live USDC and SOL balances for the connected wallet. */
export function useBalances(): Balances {
  const { connection } = useConnection()
  const { publicKey } = useWallet()
  const [state, setState] = useState<Omit<Balances, 'refresh'>>({ usdc: null, sol: null, loading: false, error: null })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!publicKey) return
    let alive = true
    Promise.all([
      connection.getBalance(publicKey),
      connection.getParsedTokenAccountsByOwner(publicKey, { mint: usdcMint }),
    ])
      .then(([lamports, tokens]) => {
        if (!alive) return
        const usdc = tokens.value.reduce((sum, t) => sum + (t.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0)
        setState({ usdc, sol: lamports / LAMPORTS_PER_SOL, loading: false, error: null })
      })
      .catch(() => alive && setState((s) => ({ ...s, loading: false, error: 'Couldn’t read your balance. Check your connection.' })))
    return () => {
      alive = false
    }
  }, [connection, publicKey, tick])

  const refresh = useCallback(() => setTick((t) => t + 1), [])
  if (!publicKey) return { usdc: null, sol: null, loading: false, error: null, refresh }
  return { ...state, loading: state.usdc === null && !state.error, refresh }
}
