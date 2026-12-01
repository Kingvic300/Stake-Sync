import { useEffect, useRef, useState } from 'react'
import { gsap, prefersMotion } from '../lib/gsap'

/**
 * A number that counts up to its value whenever the value arrives or changes. React owns the
 * text, so late API data and refreshes always show the right figure.
 */
export function CountUp({ value, digits = 0, prefix = '', suffix = '' }: { value: number; digits?: number; prefix?: string; suffix?: string }) {
  const motion = prefersMotion()
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    if (!motion) {
      from.current = value
      return
    }
    const n = { v: from.current }
    const tween = gsap.to(n, { v: value, duration: 1.1, ease: 'power2.out', onUpdate: () => setShown(n.v) })
    from.current = value
    return () => {
      tween.kill()
    }
  }, [value, motion])

  const text = (motion ? shown : value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return (
    <span className="tabular">
      {prefix}
      {text}
      {suffix}
    </span>
  )
}
