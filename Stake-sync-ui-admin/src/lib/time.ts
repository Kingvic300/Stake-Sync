const now = () => Date.now()

export function timeAgo(iso: string) {
  const mins = Math.max(0, Math.round((now() - new Date(iso).getTime()) / 60_000))
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.round(mins / 60)}h ago`
  return `${Math.round(mins / 1440)}d ago`
}

/** "in 2h", "in 1d", or "overdue 3h" for SLA deadlines. */
export function untilLabel(iso: string) {
  const mins = Math.round((new Date(iso).getTime() - now()) / 60_000)
  const fmt = (m: number) => (m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`)
  return mins >= 0 ? `in ${fmt(mins)}` : `overdue ${fmt(-mins)}`
}

export function isOverdue(iso: string) {
  return new Date(iso).getTime() < now()
}

export function stamp(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export { now as clockNow }
