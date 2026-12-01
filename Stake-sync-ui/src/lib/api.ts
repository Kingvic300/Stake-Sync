// Talks to the Stake-Sync API of the selected network (see ./network).
import { network } from './network'

export const BASE = network.api
export const apiEnabled = Boolean(BASE)

export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, code: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

export interface Tokens {
  accessToken?: string
  refreshToken?: string
}

interface SessionBinding {
  get: () => Tokens | null
  update: (t: Required<Tokens>) => void
  expire: () => void
}

let binding: SessionBinding | null = null

/** The auth provider hands over its session so requests can sign and refresh themselves. */
export function bindSession(b: SessionBinding) {
  binding = b
}

let refreshing: Promise<boolean> | null = null

async function refresh() {
  const rt = binding?.get()?.refreshToken
  if (!rt) return false
  refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) })
    .then(async (r) => {
      if (!r.ok) return false
      const j = (await r.json()) as { accessToken: string; refreshToken: string }
      binding?.update({ accessToken: j.accessToken, refreshToken: j.refreshToken })
      return true
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/**
 * JSON request with the signed-in person's token. Refreshes once on an expired token, and turns every failure
 * into a plain sentence the page can show (never a raw status or stack).
 */
export async function api<T>(path: string, opts: { method?: string; body?: unknown; token?: string; signal?: AbortSignal; retried?: boolean; keepalive?: boolean } = {}): Promise<T> {
  if (!BASE) throw new ApiError('The Stake-Sync API isn’t configured.', 'not_configured', 0)
  // An explicit token (even '') means this call manages its own auth, e.g. during sign-in.
  const explicit = opts.token !== undefined
  const token = explicit ? opts.token : binding?.get()?.accessToken
  // Files go up as multipart; the browser sets that content type itself.
  const form = opts.body instanceof FormData
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method: opts.method ?? 'GET',
      headers: { ...(opts.body !== undefined && !form ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form ? (opts.body as FormData) : opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
      // Lets a last request (e.g. pausing the reading timer) finish as the tab closes.
      keepalive: opts.keepalive,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('We can’t reach the server. Check your connection and try again.', 'network', 0)
  }
  if (res.status === 401 && !explicit && !opts.retried && (await refresh())) return api<T>(path, { ...opts, retried: true })
  if (res.status === 204) return undefined as T
  const data = (await res.json().catch(() => null)) as ({ code?: string; message?: string } & T) | null
  if (!res.ok) {
    if (res.status === 401 && !explicit) binding?.expire()
    throw new ApiError(data?.message ?? 'Something went wrong. Please try again.', data?.code ?? 'error', res.status)
  }
  return data as T
}

/** A private file (e.g. a reading challenge's book) as bytes, with the same sign-in and refresh as api(). */
export async function apiFile(path: string, retried = false): Promise<ArrayBuffer> {
  if (!BASE) throw new ApiError('The Stake-Sync API isn’t configured.', 'not_configured', 0)
  const token = binding?.get()?.accessToken
  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  } catch {
    throw new ApiError('We can’t reach the server. Check your connection and try again.', 'network', 0)
  }
  if (res.status === 401 && !retried && (await refresh())) return apiFile(path, true)
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { code?: string; message?: string } | null
    throw new ApiError(data?.message ?? 'We couldn’t open that file. Please try again.', data?.code ?? 'error', res.status)
  }
  return res.arrayBuffer()
}
