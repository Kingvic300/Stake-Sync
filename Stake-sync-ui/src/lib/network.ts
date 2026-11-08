import type { Cluster } from '@solana/web3.js'

/**
 * Stake-Sync runs on Stellar: the main API (VITE_API_URL) escrows on Stellar mainnet. Solana mainnet
 * is retired; challenges already there stay on Solana. A separate Solana devnet API can still be
 * offered with VITE_DEVNET_API_URL (+ VITE_DEVNET_RPC).
 */
export type NetworkId = 'devnet' | 'mainnet' | 'stellar'

export interface Network {
  id: NetworkId
  label: string
  /** Which chain's wallets and escrow this network uses. */
  chain: 'solana' | 'stellar'
  /** Solana cluster; unused on Stellar. */
  cluster: Cluster
  /** Empty when this network isn't available yet */
  api: string
  rpc: string
  /** Test money: shown so nobody mistakes it for real dollars */
  test: boolean
}

const env = import.meta.env
const trim = (u?: string) => (u ?? '').replace(/\/$/, '')

export const NETWORKS: Record<NetworkId, Network> = {
  devnet: {
    id: 'devnet',
    label: 'Devnet',
    chain: 'solana',
    cluster: 'devnet',
    api: trim(env.VITE_DEVNET_API_URL),
    rpc: env.VITE_DEVNET_RPC || '',
    test: true,
  },
  mainnet: {
    id: 'mainnet',
    label: 'Mainnet',
    chain: 'solana',
    cluster: 'mainnet-beta',
    /** Retired: the main API escrows on Stellar now. */
    api: '',
    rpc: '',
    test: false,
  },
  /** Stellar mainnet: Freighter, xBull, Albedo, LOBSTR and other Stellar wallets; USDC on Stellar. */
  stellar: {
    id: 'stellar',
    label: 'Stellar',
    chain: 'stellar',
    cluster: 'mainnet-beta',
    api: trim(env.VITE_STELLAR_API_URL || env.VITE_API_URL),
    rpc: '',
    test: false,
  },
}

const KEY = 'stakesync.network'

function stored(): NetworkId | null {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'devnet' || v === 'mainnet' || v === 'stellar' ? v : null
  } catch {
    return null
  }
}

function pick(): Network {
  const want = stored()
  if (want && NETWORKS[want].api) return NETWORKS[want]
  return NETWORKS.stellar.api ? NETWORKS.stellar : NETWORKS.devnet
}

/** The network this page load uses. Changing it reloads the app. */
export const network = pick()

export function switchNetwork(id: NetworkId) {
  if (id === network.id || !NETWORKS[id].api) return
  try {
    localStorage.setItem(KEY, id)
  } catch {
    // Storage blocked: the switch can't persist, so there's nothing to reload into.
    return
  }
  window.location.assign('/overview')
}
