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

export function setThemePref(pref: ThemePref) {
  try {
    if (pref === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, pref)
  } catch {
    // Storage blocked: the choice lasts for this page only.
  }
  apply(pref)
  window.dispatchEvent(new Event(EVENT))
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
