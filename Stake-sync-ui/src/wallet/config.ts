import { clusterApiUrl, PublicKey, type Cluster } from '@solana/web3.js'

export const cluster = (import.meta.env.VITE_SOLANA_CLUSTER || 'mainnet-beta') as Cluster
export const endpoint: string = import.meta.env.VITE_SOLANA_RPC || clusterApiUrl(cluster)

// Circle's official USDC mints
const USDC: Partial<Record<Cluster, string>> = {
  'mainnet-beta': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  devnet: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
}
export const usdcMint = new PublicKey(import.meta.env.VITE_USDC_MINT || USDC[cluster] || USDC.devnet!)

export function shortAddress(a: string) {
  return `${a.slice(0, 4)}…${a.slice(-4)}`
}
