/**
 * Veil Connect (pilot): the app's side of connect() and pay(). Veil's script (index.html) provides
 * window.VeilConnect. The app id is the test id on localhost:3000 and the live id everywhere else.
 * Veil only accepts localhost:3000 for the test id, so don't run the test from another port.
 */

export interface VeilPayment {
  hash: string
  reference: string
  network: string
}

interface VeilClient {
  connect(): Promise<{ address: string; network: string }>
  pay(p: { to: string; amount: string; asset: 'USDC'; reference: string }): Promise<VeilPayment>
  /** Veil's own cash-out: the person picks the amount and bank inside Veil. */
  cashOut(): Promise<unknown>
}

declare global {
  interface Window {
    VeilConnect?: { init(o: { app: string }): VeilClient }
  }
}

export const veilAppId = () => (window.location.hostname === 'localhost' ? 'stakesync-test' : 'stakesync')

/** The client, or null when Veil's script didn't load (blocked, offline). */
export function veilClient(): VeilClient | null {
  const lib = window.VeilConnect
  return lib ? lib.init({ app: veilAppId() }) : null
}

/** Veil's errors carry a code: cancelled, refused, blocked or config. */
export function veilErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code
  if (code === 'cancelled') return 'You closed the Veil window. Nothing was sent.'
  if (code === 'blocked') return 'Your browser blocked the Veil window. Try again from a click.'
  if (code === 'refused') return e instanceof Error ? e.message : 'Veil wouldn’t take that payment.'
  return 'Veil couldn’t finish that. Please try again.'
}
