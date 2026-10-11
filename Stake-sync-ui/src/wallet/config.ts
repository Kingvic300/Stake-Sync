import { clusterApiUrl, PublicKey, type Cluster } from '@solana/web3.js'
import { network } from '../lib/network'

export const cluster: Cluster = network.cluster
export const endpoint: string = network.rpc || clusterApiUrl(cluster)

// Circle's official USDC mints
const USDC: Partial<Record<Cluster, string>> = {
  'mainnet-beta': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  devnet: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU',
}
// VITE_USDC_MINT only overrides the network the single-network env vars point at.
const override = import.meta.env.VITE_SOLANA_CLUSTER === cluster ? import.meta.env.VITE_USDC_MINT : ''
export const usdcMint = new PublicKey(override || USDC[cluster] || USDC.devnet!)

export function shortAddress(a: string) {
  return `${a.slice(0, 4)}…${a.slice(-4)}`
}
