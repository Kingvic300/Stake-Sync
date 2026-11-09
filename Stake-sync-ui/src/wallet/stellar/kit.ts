import { KitEventType, Networks, StellarWalletsKit, type ISupportedWallet } from '@creit.tech/stellar-wallets-kit'
import { defaultModules } from '@creit.tech/stellar-wallets-kit/modules/utils'
import { api, ApiError } from '../../lib/api'
import type { SignBytes } from '../sendUsdc'

/**
 * Stellar wallets through Stellar Wallets Kit: Freighter, xBull, Albedo, LOBSTR, Rabet, Hana and
 * others. Loaded lazily with the wallet panels, like the Solana adapter.
 */
let started = false

export const PASSPHRASE = Networks.PUBLIC

export function startKit() {
  if (started) return
  started = true
  StellarWalletsKit.init({ modules: defaultModules(), network: Networks.PUBLIC })
}

export { KitEventType, StellarWalletsKit }
export type SupportedWallet = ISupportedWallet

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** Plain-language versions of what wallets say when something goes wrong. */
export function describeWalletError(e: unknown, walletName?: string) {
  const text = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e)
  const w = walletName ?? 'your wallet'
  if (/reject|declin|denied|cancel|closed/i.test(text)) return 'You declined the request in your wallet.'
  if (/not (installed|available)|no wallet/i.test(text)) return `${walletName ?? 'That wallet'} isn’t installed in this browser.`
  // An extension older than the connector expects, e.g. xBull's `getAddress is not a function`.
  if (/is not a function|undefined is not|cannot read prop/i.test(text)) return `${walletName ?? 'This wallet'}’s extension looks out of date. Update it (or pick another wallet), then try again.`
  if (/locked|unlock/i.test(text)) return `Unlock ${w}, then try again.`
  if (/timeout|timed out/i.test(text)) return `${walletName ?? 'Your wallet'} didn’t answer. Open it and try again.`
  return text && text !== '[object Object]' ? text : 'The wallet couldn’t complete that. Try again.'
}

/**
 * Signs a transaction the API prepared. Bytes in and out, like the Solana signer, so every flow that
 * takes a SignBytes works unchanged: the bytes are the transaction's XDR.
 */
export function stellarSigner(address: string): SignBytes {
  return async (bytes) => {
    try {
      const { signedTxXdr } = await StellarWalletsKit.signTransaction(toB64(bytes), { networkPassphrase: PASSPHRASE, address })
      return fromB64(signedTxXdr)
    } catch (e) {
      throw new ApiError(describeWalletError(e), 'wallet_declined', 0)
    }
  }
}

/** Signs the API's sign-in or link message. Returns the raw signature bytes. */
export async function signStellarMessage(address: string, message: Uint8Array) {
  try {
    const { signedMessage } = await StellarWalletsKit.signMessage(new TextDecoder().decode(message), { networkPassphrase: PASSPHRASE, address })
    // Wallets return the signature as base64 (most) or hex (some).
    return /^[0-9a-f]{128}$/i.test(signedMessage) ? Uint8Array.from(signedMessage.match(/../g)!.map((h) => parseInt(h, 16))) : fromB64(signedMessage)
  } catch (e) {
    throw new ApiError(describeWalletError(e), 'wallet_declined', 0)
  }
}

/** The API adds the network fee (Stake-Sync pays it) and sends the signed transaction. */
export async function submitStellar(signed: Uint8Array) {
  const r = await api<{ signature: string }>('/chain/submit', { method: 'POST', body: { transaction: toB64(signed) } })
  return r.signature
}
