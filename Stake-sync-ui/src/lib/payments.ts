import bs58 from 'bs58'
import { api } from './api'
import { network } from './network'

/** Privy is on when its app ID is set. Without it, people connect their own wallet instead. */
// Privy's embedded wallets are Solana wallets, so they're off on the Stellar network.
export const embeddedWalletsEnabled = Boolean(import.meta.env.VITE_PRIVY_APP_ID) && network.chain === 'solana'

/** Proves a wallet belongs to the signed-in person: they sign a one-time message (free, moves no money). */
export async function linkWallet(address: string, signMessage: (message: Uint8Array) => Promise<Uint8Array>, kind: 'external' | 'embedded' = 'external') {
  const { message, nonce } = await api<{ message: string; nonce: string }>('/auth/wallet/link/nonce', { method: 'POST', body: { address } })
  const signature = await signMessage(new TextEncoder().encode(message))
  await api('/auth/wallet/link', { method: 'POST', body: { address, nonce, signature: bs58.encode(signature), kind } })
}
