/** Colour themes people can pick for their profile. Must match PROFILE_THEMES in the API. */
export const THEMES = {
  ink: { label: 'Midnight', bg: 'var(--color-ink)', accent: 'var(--color-cobalt)' },
  cobalt: { label: 'Cobalt', bg: 'linear-gradient(135deg, oklch(43.8% 0.212 266.3), oklch(30% 0.15 275))', accent: 'oklch(80% 0.12 230)' },
  forest: { label: 'Forest', bg: 'linear-gradient(135deg, oklch(38% 0.08 160), oklch(26% 0.05 170))', accent: 'oklch(78% 0.15 150)' },
  sunset: { label: 'Sunset', bg: 'linear-gradient(135deg, oklch(58% 0.19 35), oklch(42% 0.17 10))', accent: 'oklch(88% 0.12 85)' },
  plum: { label: 'Plum', bg: 'linear-gradient(135deg, oklch(36% 0.12 320), oklch(25% 0.08 300))', accent: 'oklch(78% 0.13 330)' },
  rose: { label: 'Rose', bg: 'linear-gradient(135deg, oklch(52% 0.17 5), oklch(36% 0.13 355))', accent: 'oklch(88% 0.07 10)' },
  ocean: { label: 'Ocean', bg: 'linear-gradient(135deg, oklch(48% 0.11 220), oklch(30% 0.08 240))', accent: 'oklch(85% 0.11 190)' },
  gold: { label: 'Gold', bg: 'linear-gradient(135deg, oklch(50.8% 0.108 73.3), oklch(34% 0.07 60))', accent: 'oklch(90% 0.13 90)' },
} as const

export type ThemeKey = keyof typeof THEMES

export const themeOf = (key?: string | null) => THEMES[(key && key in THEMES ? key : 'ink') as ThemeKey]
