import type { Provider } from '../data/types'

const labels: Record<string, Provider> = {
  github: 'GitHub',
  solana: 'Solana',
  leetcode: 'LeetCode',
  codeforces: 'Codeforces',
  wakatime: 'WakaTime',
  camera: 'Camera',
  health: 'Health',
  photo: 'Photo',
}

export function providerLabel(provider: string): Provider {
  return labels[provider.toLowerCase()] ?? (provider as Provider)
}

export function providerKey(provider: Provider): string {
  return provider.toLowerCase()
}
