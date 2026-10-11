import { Connection, Transaction } from '@solana/web3.js'
import { api } from '../lib/api'
import { endpoint } from './config'

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** Signs a serialized transaction with the person's wallet and returns the signed bytes. */
export type SignBytes = (transaction: Uint8Array) => Promise<Uint8Array>

/** For wallet-adapter wallets (Phantom, Solflare, Backpack). */
export const adapterSigner =
  (signTransaction: (tx: Transaction) => Promise<Transaction>): SignBytes =>
  async (bytes) =>
    (await signTransaction(Transaction.from(bytes))).serialize()

/**
 * Sends USDC from the person's wallet to another wallet. The API prepares the transaction (the
 * platform pays the network fee), the person's wallet signs it, and the API checks the result
 * on-chain before recording it.
 */
/**
 * Signs a transaction the API prepared (base64, already signed by the platform as fee payer) with
 * the person's wallet and sends it. Returns the signature for the API's confirm step.
 */
export async function signAndSubmit(transaction: string, sign: SignBytes, connection: Connection = new Connection(endpoint, 'confirmed')) {
  const signed = await sign(fromBase64(transaction))
  return connection.sendRawTransaction(signed)
}

export async function sendUsdc(to: string, amount: number, sign: SignBytes, connection: Connection = new Connection(endpoint, 'confirmed')) {
  const r = await api<{ sendId: string; transaction: string; to: string }>('/payments/send', { method: 'POST', body: { to, amount } })
  const signed = await sign(fromBase64(r.transaction))
  const signature = await connection.sendRawTransaction(signed)
  const done = await api<{ status: 'sent' | 'pending' }>('/payments/send/confirm', { method: 'POST', body: { sendId: r.sendId, to: r.to, signature } })
  return { signature, status: done.status }
}
