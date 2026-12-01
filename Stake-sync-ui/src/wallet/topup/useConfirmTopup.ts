import { useCallback } from 'react'
import { api, ApiError } from '../../lib/api'
import { cr } from '../../lib/format'
import { useLedger } from '../../state/ledger-context'
import { useToast } from '../../toast/context'
import type { TopupChain } from './chains'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Reports a sent top-up and keeps asking until the chain has confirmed it and the credits are in.
 * The server also re-checks on its own, so closing the app mid-way still credits it.
 */
export function useConfirmTopup() {
  const ledger = useLedger()
  const toast = useToast()
  return useCallback(
    async (chain: TopupChain, tx: string, credits: number, onStatus: (s: string) => void) => {
      const started = Date.now()
      for (let i = 0; Date.now() - started < 10 * 60_000; i++) {
        try {
          const r = await api<{ status: 'credited' | 'pending'; credits: number }>('/credits/deposit/wallet/confirm', { method: 'POST', body: { chain: chain.id, tx } })
          if (r.status === 'credited') {
            ledger.refresh()
            toast({ title: `${cr(r.credits)} added`, body: `Your USDC on ${chain.name} arrived.` })
            return true
          }
        } catch (e) {
          if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) {
            toast({ tone: 'error', title: 'That top-up wasn’t credited', body: e.message, inbox: false })
            return false
          }
        }
        onStatus(`Waiting for ${chain.name} to confirm it. This usually takes under a minute${chain.id === 'polygon' || chain.id === 'ethereum' ? ', sometimes a few' : ''}.`)
        await sleep(i < 6 ? 5_000 : 15_000)
      }
      toast({ title: 'Still confirming', body: `Your ${cr(credits)} will be added as soon as ${chain.name} confirms it. You can close this.` })
      return false
    },
    [ledger, toast],
  )
}
