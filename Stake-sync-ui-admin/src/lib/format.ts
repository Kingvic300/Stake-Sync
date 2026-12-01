export function usd(n: number, opts: { cents?: boolean } = {}) {
  const cents = opts.cents ?? !Number.isInteger(n)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  }).format(n)
}

/** Money for tight spaces: exact up to $100,000, then $1.2M / $3.4B style. */
export function usdShort(n: number) {
  if (Math.abs(n) < 100_000) return usd(n, { cents: true })
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 }).format(n)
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

/**
 * Admin amounts are dollars. Credits are worth $0.10 each (1 USDC = 10 credits), so a balance of
 * 1,000 credits shows here as $100. The server keeps dollars, so there is nothing to convert.
 */
export function cr(n: number) {
  return usd(n, { cents: true })
}

/** An amount in its own unit: USDC as dollars, credits as credits, anything else as that currency. */
export function money(n: number, unit: string, opts: { compact?: boolean } = {}) {
  // Credit amounts are dollars here too, so USDC and credits both show as dollars.
  if (unit === 'USDC' || unit === 'credits' || unit === 'bought' || unit === 'welcome') return opts.compact ? usdShort(n) : usd(n, { cents: true })
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency: unit, notation: opts.compact && Math.abs(n) >= 100_000 ? 'compact' : 'standard', maximumFractionDigits: 2 }).format(n)
  } catch {
    return `${n.toLocaleString('en-US')} ${unit}`
  }
}

/** "1 day", "3 days", "1,200 people". Pass `many` for irregular plurals. */
export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
}
