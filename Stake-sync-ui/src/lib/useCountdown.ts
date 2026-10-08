import { useEffect, useState } from 'react'
import { NOW } from '../data/mock'

const offset = new Date(NOW).getTime() - Date.now()
const clock = () => Date.now() + offset

/** Time left until `deadline` on the placeholder clock, refreshed every 30 seconds. */
export function useCountdown(deadline: string) {
  const [now, setNow] = useState(clock)
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  const ms = Math.max(0, new Date(deadline).getTime() - now)
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const d = Math.floor(h / 24)
  return { ms, label: d >= 1 ? `${d} day${d > 1 ? 's' : ''} left` : `${h}h ${m}m left`, urgent: ms < 6 * 3_600_000 }
}
