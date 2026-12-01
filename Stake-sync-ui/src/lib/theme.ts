// Light, dark, or follow the device. The choice is a per-browser convenience, so it lives in
// localStorage; index.html applies it before the first paint so there's no flash of the wrong theme.

export type ThemePref = 'system' | 'light' | 'dark'

const KEY = 'stakesync.theme'
const EVENT = 'stakesync:theme'
const BAR = { light: '#F1F3F6', dark: '#12141C' }

const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

/** True when the page is showing the dark theme right now. */
export function isDark() {
  const set = document.documentElement.getAttribute('data-theme')
  return set ? set === 'dark' : Boolean(media()?.matches)
}

function apply(pref: ThemePref) {
  const root = document.documentElement
  if (pref === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', pref)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark() ? BAR.dark : BAR.light)
}

/**
 * Saves and shows a theme. Pass the element that was clicked and the new theme spreads out from it
 * as a growing circle; without one (or under reduced motion / no View Transitions) it swaps at once.
 */
export function setThemePref(pref: ThemePref, from?: Element | null) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  const willBeDark = pref === 'system' ? Boolean(media()?.matches) : pref === 'dark'
  const swap = () => {
    apply(pref)
    window.dispatchEvent(new Event(EVENT))
  }
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!from || reduced || willBeDark === isDark() || typeof document.startViewTransition !== 'function') {
    swap()
    return
  }
  const box = from.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const root = document.documentElement
  root.classList.add('theme-switching')
  const vt = document.startViewTransition(swap)
  vt.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 550, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
      )
    })
    .catch(() => {})
  vt.finished.finally(() => root.classList.remove('theme-switching'))
}

/** Calls back whenever the shown theme may have changed (a new choice, or the device switching). */
export function onThemeChange(cb: () => void) {
  const m = media()
  window.addEventListener(EVENT, cb)
  m?.addEventListener('change', cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    m?.removeEventListener('change', cb)
  }
}

/** Keeps the browser bar colour right when the device switches while "System" is chosen. */
export function initTheme() {
  apply(getThemePref())
  media()?.addEventListener('change', () => apply(getThemePref()))
}
