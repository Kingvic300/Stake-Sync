import { crNum, cx } from '../lib/format'
import { CREDIT_KINDS, type CreditKindName } from '../lib/creditKinds'

/** "🎁 84.80 welcome credits · Play money" as a pill. Without `amount` it's just the kind. */
export function CreditPill({ kind, amount, dark, note = true, className }: { kind: CreditKindName; amount?: number; dark?: boolean; note?: boolean; className?: string }) {
  const k = CREDIT_KINDS[kind]
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap', dark ? k.pillDark : k.pill, className)} title={`${k.label}: ${k.note.toLowerCase()}`}>
      <k.Icon size={13} aria-hidden />
      {amount !== undefined ? (
        <>
          <span className="tabular">{crNum(amount, kind)}</span> {k.label.toLowerCase()}
        </>
      ) : (
        k.label
      )}
      {note && <span className="font-normal opacity-80">· {k.note}</span>}
    </span>
  )
}
