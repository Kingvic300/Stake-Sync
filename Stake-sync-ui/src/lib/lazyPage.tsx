import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'

/**
 * After a deploy, an open tab can ask for a code file that's gone. The `vite:preloadError` handler in
 * main.tsx then reloads the tab and swallows the error, so the import resolves to nothing. These keep
 * the loading state up until the reload lands, instead of rendering an undefined module (which crashed
 * with "can't access property 'Wallet', e is undefined").
 */

/** For `lazy(() => keepWaiting(import(...)))`: components loaded inside a page. */
export function keepWaiting<T>(p: Promise<T>): Promise<T> {
  return p.then((m: T | undefined) => (m ? m : new Promise<never>(() => {})))
}

/** A page loaded on first visit, under its own skeleton. */
export function lazyPage<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K, fallback: ReactNode) {
  const Page = lazy(() =>
    load().then((m: Record<K, ComponentType> | undefined) => {
      if (m?.[name]) return { default: m[name] as ComponentType }
      return new Promise<never>(() => {})
    }),
  )
  return (
    <Suspense fallback={fallback}>
      <Page />
    </Suspense>
  )
}
