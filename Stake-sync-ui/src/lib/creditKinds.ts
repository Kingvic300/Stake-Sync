import { Banknote, Gift, type LucideIcon } from 'lucide-react'

export type CreditKindName = 'bought' | 'welcome'

/**
 * The one look for each kind of credits, used everywhere they appear: bought credits (paid for,
 * withdrawable) are blue with a banknote; welcome credits (free, play money) are gold with a gift.
 */
export const CREDIT_KINDS: Record<CreditKindName, { label: string; short: string; note: string; Icon: LucideIcon; pill: string; pillDark: string; tile: string; ink: string }> = {
  bought: {
    label: 'Bought credits',
    short: 'Bought',
    note: 'Withdrawable',
    Icon: Banknote,
    pill: 'bg-cobalt-soft text-cobalt-deep',
    pillDark: 'bg-cobalt/30 text-white',
    tile: 'bg-cobalt-soft',
    ink: 'text-cobalt-deep',
  },
  welcome: {
    label: 'Welcome credits',
    short: 'Welcome',
    note: 'Play money',
    Icon: Gift,
    pill: 'bg-gold-soft text-gold-ink',
    pillDark: 'bg-gold/20 text-gold',
    tile: 'bg-gold-soft',
    ink: 'text-gold-ink',
  },
}
