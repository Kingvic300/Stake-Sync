/**
 * The Stellar wallet picker's open/closed state, outside React so any component can ask for a
 * wallet. `pickStellarWallet()` resolves with the chosen wallet and address, or null if closed.
 */

export interface Picked {
  address: string
  id: string
  name: string
  icon: string | null
}

let pending: { resolve: (p: Picked | null) => void } | null = null
let hosts: string[] = []
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export function pickStellarWallet(): Promise<Picked | null> {
  pending?.resolve(null)
  return new Promise((resolve) => {
    pending = { resolve }
    emit()
  })
}

export function finish(p: Picked | null) {
  pending?.resolve(p)
  pending = null
  emit()
}

/** Several hosts can be mounted; only the first one draws the sheet. Returns the unregister. */
export function registerHost(id: string) {
  hosts = [...hosts, id]
  emit()
  return () => {
    hosts = hosts.filter((h) => h !== id)
    emit()
  }
}

export const isOpenFor = (id: string) => pending !== null && hosts[0] === id
