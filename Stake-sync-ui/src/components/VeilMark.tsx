/** Veil's mark: three stacked pills on black, in Veil's own colors. */
export const VEIL_YELLOW = '#FDDA24'
export const VEIL_BLACK = '#0F0F0F'

export function VeilMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} className={className} role="img" aria-label="Veil">
      <rect width="512" height="512" rx="112" fill={VEIL_BLACK} />
      <rect x="104" y="128" width="304" height="70" rx="35" fill={VEIL_YELLOW} />
      <rect x="139" y="233" width="234" height="70" rx="35" fill="#867419" />
      <rect x="174" y="338" width="164" height="70" rx="35" fill="#443C14" />
    </svg>
  )
}
