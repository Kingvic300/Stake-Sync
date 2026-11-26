import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'

const RELOADED_AT = 'admin:chunk-reload'

/**
 * A deploy replaces the hashed page files, so a tab opened before it asks for files that no
 * longer exist. Reload once to pick up the new build. The timestamp stops a reload loop if the
 * files are missing for some other reason: then the error reaches the route error page.
 */
export function reloadForNewBuild() {
  const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0)
  if (Date.now() - last < 10_000) return false
  sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  window.location.reload()
  return true
}

/**
 * Route element that loads its page on demand. Navigation happens immediately and a
 * skeleton shaped like the destination shows until the code arrives.
 */
export function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K, fallback: ReactNode) {
  const Page = lazy(() =>
    load().then(
      (m) => ({ default: m[name] as ComponentType }),
      (err: unknown) => {
        // Keep the skeleton up while the page reloads, instead of flashing the error page.
        if (reloadForNewBuild()) return new Promise<never>(() => {})
        throw err
      },
    ),
  )
  return (
    <Suspense fallback={fallback}>
      <Page />
    </Suspense>
  )
}
