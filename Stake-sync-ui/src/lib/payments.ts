import bs58 from 'bs58'
import { api } from './api'

/** Privy is on when its app ID is set. Without it, people connect their own wallet instead. */
export const embeddedWalletsEnabled = Boolean(import.meta.env.VITE_PRIVY_APP_ID)

/**
 * Opens the payment partner (Onramper) to buy USDC into the person's own wallet, or sell it to
 * their bank. The partner shows the rate and fee and takes the payment; we never touch the money.
 */
export async function openOnramp(mode: 'buy' | 'sell', opts: { fiat?: string; amount?: number } = {}) {
  const { url } = await api<{ url: string }>('/payments/onramp', { method: 'POST', body: { mode, ...opts } })
  window.location.assign(url)
}

/** Proves a wallet belongs to the signed-in person: they sign a one-time message (free, moves no money). */
export async function linkWallet(address: string, signMessage: (message: Uint8Array) => Promise<Uint8Array>, kind: 'external' | 'embedded' = 'external') {
  const { message, nonce } = await api<{ message: string; nonce: string }>('/auth/wallet/link/nonce', { method: 'POST', body: { address } })
  const signature = await signMessage(new TextEncoder().encode(message))
  await api('/auth/wallet/link', { method: 'POST', body: { address, nonce, signature: bs58.encode(signature), kind } })
}
