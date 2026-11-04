import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cx } from '../lib/format'
import { isDark, onThemeChange, setThemePref } from '../lib/theme'

/**
 * One-click light/dark switch for headers. It flips whatever is showing now (including "System"),
 * and stays in step with the account menu and the device. "System" is picked again from the menu.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(isDark)
  useEffect(() => onThemeChange(() => setDark(isDark())), [])
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme'
  return (
    <button
      type="button"
      onClick={(e) => setThemePref(dark ? 'light' : 'dark', e.currentTarget)}
      aria-label={label}
      title={label}
      className={cx('relative grid size-10 shrink-0 place-items-center rounded-full text-slate transition-colors hover:bg-ink/5 hover:text-ink', className)}
    >
      <Sun size={19} aria-hidden className={cx('absolute transition-[opacity,transform] duration-300', dark ? 'rotate-0 opacity-100' : '-rotate-90 scale-50 opacity-0')} />
      <Moon size={19} aria-hidden className={cx('absolute transition-[opacity,transform] duration-300', dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 opacity-100')} />
    </button>
  )
}
