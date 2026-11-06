import type { Ref } from 'react'
import { cx } from '../lib/format'

/**
 * A 6-digit code shown as six boxes. Underneath is one real input, so typing, deleting, pasting a
 * whole code and the phone's "fill from messages" all behave like a normal field.
 */
export function CodeInput({
  value,
  onChange,
  onComplete,
  inputRef,
  label,
  invalid,
}: {
  value: string
  onChange: (v: string) => void
  /** Called once all six digits are in. */
  onComplete?: (v: string) => void
  inputRef?: Ref<HTMLInputElement>
  label: string
  invalid?: boolean
}) {
  return (
    <div className="relative">
      <input
        ref={inputRef}
        aria-label={label}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(/\D/g, '').slice(0, 6)
          onChange(v)
          if (v.length === 6 && v !== value) onComplete?.(v)
        }}
        className="peer absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => {
          const active = i === Math.min(value.length, 5)
          return (
            <span
              key={i}
              className={cx(
                'grid h-14 place-items-center rounded-xl bg-surface font-display text-2xl font-bold tabular ring-1',
                invalid ? 'ring-miss' : 'ring-line',
                active && 'peer-focus:ring-2 peer-focus:ring-cobalt',
              )}
            >
              {value[i] ?? ''}
            </span>
          )
        })}
      </div>
    </div>
  )
}
