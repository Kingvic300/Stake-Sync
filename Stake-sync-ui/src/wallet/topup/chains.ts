import { usdToCredits } from '../../lib/format'
/**
 * Top-ups from wallets on other chains. The server lists the chains that are on (each has a
 * company USDC wallet) and the person's tag; the app swaps to USDC in their wallet if needed, then
 * sends USDC to the company wallet with the tag, and reports the transaction until it's credited.
 */

export type TopupChainId = 'solana' | 'base' | 'bsc' | 'ethereum' | 'arbitrum' | 'polygon'

export interface TopupChain {
  id: TopupChainId
  name: string
  kind: 'evm' | 'solana'
  chainId: number
  usdc: string
  decimals: number
  native: string
  treasury: string
  explorer: string
}

/** Top-up limits in USDC (dollars). The box takes credits: 10 credits = 1 USDC. */
export const MIN_USD = 1
export const MAX_USD = 5000
export const MIN_CREDITS = usdToCredits(MIN_USD)
export const MAX_CREDITS = usdToCredits(MAX_USD)

/** USDT on each EVM chain, as a second coin people can pay with (it's swapped to USDC first). */
export const EVM_USDT: Partial<Record<TopupChainId, { address: string; decimals: number }>> = {
  ethereum: { address: '0xdac17f958d2ee523a2206206994597c13d831ec7', decimals: 6 },
  bsc: { address: '0x55d398326f99059ff775485246999027b3197955', decimals: 18 },
  arbitrum: { address: '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', decimals: 6 },
  polygon: { address: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', decimals: 6 },
}

/** What wallets need to add a chain they don't know yet. */
export const EVM_PARAMS: Partial<Record<TopupChainId, { rpc: string; nativeName: string }>> = {
  base: { rpc: 'https://mainnet.base.org', nativeName: 'Ether' },
  bsc: { rpc: 'https://bsc-dataseed.bnbchain.org', nativeName: 'BNB' },
  ethereum: { rpc: 'https://ethereum-rpc.publicnode.com', nativeName: 'Ether' },
  arbitrum: { rpc: 'https://arb1.arbitrum.io/rpc', nativeName: 'Ether' },
  polygon: { rpc: 'https://polygon-bor-rpc.publicnode.com', nativeName: 'POL' },
}

/** `n` whole units of a token with `decimals` → base units. */
export const toBase = (n: number, decimals: number) => BigInt(Math.round(n * 1e6)) * 10n ** BigInt(decimals) / 1_000_000n

/** Base units → a readable number. */
export const fromBase = (v: bigint, decimals: number) => Number(v) / 10 ** decimals

export const fmt = (n: number, max = 4) => n.toLocaleString('en-US', { maximumFractionDigits: max })
