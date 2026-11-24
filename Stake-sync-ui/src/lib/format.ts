export function usd(n: number, opts: { cents?: boolean } = {}) {
  const cents = opts.cents ?? !Number.isInteger(n)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(n)
}

/** Real dollars (USDC in an outside wallet) for tight spaces: exact up to $100,000, then $1.2M style. */
export function usdShort(n: number) {
  if (Math.abs(n) < 100_000) return usd(n, { cents: true })
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(n)
}

/**
 * Credits and dollars. The server keeps every amount in dollars. One credit is worth $0.10, so
 * 1 USDC (= $1) buys 10 credits. Convert only at the edges: show credits with the cr helpers below,
 * and turn typed credit amounts back into dollars with creditsToUsd before sending them.
 */
export const CREDITS_PER_USD = 10;

/**
 * Credits per dollar. Bought credits are worth $0.10 each (10 per $1). Welcome credits are play money
 * and stay 1 per unit, exactly as they were, so pass the pool wherever a welcome amount is shown or typed.
 */
export const creditsPerUsd = (pool?: string | null) => (pool === 'welcome' ? 1 : CREDITS_PER_USD);
export const usdToCredits = (usdAmount: number, pool?: string | null) => usdAmount * creditsPerUsd(pool);
export const creditsToUsd = (credits: number, pool?: string | null) => credits / creditsPerUsd(pool);

/** The number part of a credit amount, from its stored value: "20", "12.50", "1,240". */
export function crNum(usdAmount: number, pool?: string | null) {
  const credits = Math.round(usdToCredits(usdAmount, pool) * 100) / 100;
  const whole = Number.isInteger(credits);
  return credits.toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 });
}

/**
 * Stakes, balances, pools and rewards, shown in credits from their stored value:
 * "20 credits", "1 credit", "12.50 credits".
 */
export function cr(usdAmount: number, pool?: string | null) {
  return `${crNum(usdAmount, pool)} ${Math.abs(usdToCredits(usdAmount, pool)) === 1 ? 'credit' : 'credits'}`;
}

/** Credits for tight spaces: exact up to 100,000 credits, then "1.2M credits". */
export function crShort(usdAmount: number, pool?: string | null) {
  const credits = usdToCredits(usdAmount, pool);
  if (Math.abs(credits) < 100_000) return cr(usdAmount, pool);
  return `${new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(credits)} credits`;
}

export function compact(n: number) {
  return new Intl.NumberFormat('en-US', { notation: 'compact' }).format(n)
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function daysUntil(iso: string, from = new Date()) {
  return Math.ceil((new Date(iso).getTime() - from.getTime()) / 86_400_000)
}

export function relative(iso: string) {
  const d = daysUntil(iso)
  if (d <= 0) return 'today'
  if (d === 1) return 'tomorrow'
  return `in ${d} days`
}

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

/** "1 day", "3 days", "1,200 people". Pass `many` for irregular plurals. */
export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}
