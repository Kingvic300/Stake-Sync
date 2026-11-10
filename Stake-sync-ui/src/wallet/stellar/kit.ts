import { KitEventType, Networks, StellarWalletsKit, type ISupportedWallet } from '@creit.tech/stellar-wallets-kit'
import { defaultModules } from '@creit.tech/stellar-wallets-kit/modules/utils'
import { XBULL_ID, xBullModule } from '@creit.tech/stellar-wallets-kit/modules/xbull'
import { xBullWalletConnect } from '@creit.tech/xbull-wallet-connect'
import { WALLET_CONNECT_ID, WalletConnectModule, WalletConnectTargetChain } from '@creit.tech/stellar-wallets-kit/modules/wallet-connect'
import { api, ApiError } from '../../lib/api'
import type { SignBytes } from '../sendUsdc'

/**
 * Stellar wallets through Stellar Wallets Kit: Freighter, xBull, Albedo, LOBSTR, Rabet, Hana and
 * others. Loaded lazily with the wallet panels, like the Solana adapter.
 */
let started = false

export const PASSPHRASE = Networks.PUBLIC

/** Reown (WalletConnect) project ID from cloud.reown.com. Empty = no WalletConnect option. */
const WC_PROJECT_ID = (import.meta.env.VITE_WALLETCONNECT_PROJECT_ID as string | undefined)?.trim() ?? ''
export { WALLET_CONNECT_ID }
export const hasWalletConnect = !!WC_PROJECT_ID

function walletConnect() {
  const origin = window.location.origin
  return new WalletConnectModule({
    projectId: WC_PROJECT_ID,
    metadata: { name: 'Stake-Sync', description: 'Stake on your goals. Show up, get paid.', url: origin, icons: [`${origin}/favicon.svg`] },
    allowedChains: [WalletConnectTargetChain.PUBLIC],
  })
}

export function startKit() {
  if (started) return
  started = true
  const modules = [...defaultModules({ filterBy: (m) => m.productId !== XBULL_ID }), new XbullWebModule(), ...(hasWalletConnect ? [walletConnect()] : [])]
  StellarWalletsKit.init({ modules, network: Networks.PUBLIC })
}

/**
 * WalletConnect starts its relay client in the background, so right after a page load it isn't ready
 * yet. Waits (up to 10s) when it's the wallet in use, so connecting or signing doesn't fail early.
 */
export async function walletConnectReady() {
  if (!hasWalletConnect) return
  for (let i = 0; i < 40; i++) {
    const wc = (await StellarWalletsKit.refreshSupportedWallets()).find((w) => w.id === WALLET_CONNECT_ID)
    if (wc?.isAvailable) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('WalletConnect didn’t start. Check your connection and try again.')
}

/**
 * Calls back when someone closes WalletConnect's QR window without connecting, so the picker can
 * stop waiting. Returns the unsubscribe.
 */
export function onWalletConnectClosed(cb: () => void): () => void {
  try {
    const m = StellarWalletsKit.selectedModule as unknown as { modal?: { subscribeState?: (f: (s: { open: boolean }) => void) => () => void } }
    let opened = false
    return (
      m.modal?.subscribeState?.((s) => {
        if (s.open) opened = true
        else if (opened) cb()
      }) ?? (() => {})
    )
  } catch {
    return () => {}
  }
}

async function readyForSelected() {
  let id: string | undefined
  try {
    id = StellarWalletsKit.selectedModule?.productId
  } catch {
    // No wallet selected yet.
  }
  if (id === WALLET_CONNECT_ID) await walletConnectReady()
}

/**
 * xBull through its web wallet (wallet.xbull.app), never the browser extension. The kit's own xBull
 * connector prefers the extension when it's installed, and the extension's "Site connection" popup
 * hangs on its loading screen. The web wallet opens in a popup with Accept and Reject.
 */
/** The kit's error shape ({ code, message }), as its own connectors throw. */
function parseError(e: unknown) {
  const o = e as { code?: number; message?: string; error?: { code?: number; message?: string } } | undefined
  return { code: o?.error?.code ?? o?.code ?? -1, message: o?.error?.message ?? o?.message ?? (typeof e === 'string' ? e : 'Unhandled error from the wallet') }
}

class XbullWebModule extends xBullModule {
  private bridge() {
    return new xBullWalletConnect({ preferredTarget: 'website' })
  }

  override async getAddress() {
    const bridge = this.bridge()
    try {
      return { address: await bridge.connect() }
    } catch (e) {
      throw parseError(e)
    } finally {
      bridge.closeConnections()
    }
  }

  override async signTransaction(xdr: string, opts?: { networkPassphrase?: string; address?: string }) {
    const bridge = this.bridge()
    try {
      const signedTxXdr = await bridge.sign({ xdr, publicKey: opts?.address, network: opts?.networkPassphrase })
      return { signedTxXdr, signerAddress: opts?.address }
    } catch (e) {
      throw parseError(e)
    } finally {
      bridge.closeConnections()
    }
  }

  override async signMessage(message: string, opts?: { networkPassphrase?: string; address?: string }) {
    const bridge = this.bridge()
    try {
      return await bridge.signMessage(message, { address: opts?.address, networkPassphrase: opts?.networkPassphrase })
    } catch (e) {
      throw parseError(e)
    } finally {
      bridge.closeConnections()
    }
  }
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
  // xBull's web wallet popup was closed before Accept: its wait ends with no answer.
  if (/no elements in sequence/i.test(text)) return `${walletName ?? 'The wallet'} closed before you approved. Try again.`
  if (/not (installed|available)|no wallet/i.test(text)) return `${walletName ?? 'That wallet'} isn’t installed in this browser.`
  // An extension older than the connector expects, e.g. `getAddress is not a function`.
  if (/is not a function|undefined is not|cannot read prop/i.test(text)) return `${walletName ?? 'This wallet'}’s extension looks out of date. Update it (or pick another wallet), then try again.`
  if (/locked|unlock/i.test(text)) return `Unlock ${w}, then try again.`
  if (/no walletconnect session|session.*expired/i.test(text)) return 'Your WalletConnect session ended. Disconnect, then connect your wallet again.'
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
      await readyForSelected()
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
    await readyForSelected()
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
