import { useEffect, useState } from 'react'
import { Bone } from '../components/Skeleton'
import { Button, PageHeader } from '../components/ui'
import { api, apiEnabled } from '../lib/api'
import { timeAgo } from '../lib/time'

interface RequestRow {
  key: string
  name: string
  people: number
  latest: string
  notes: string[]
}

/** Apps members searched for in Create and asked us to support, most wanted first. */
export function AppRequests() {
  const [rows, setRows] = useState<RequestRow[] | null>(apiEnabled ? null : [])
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!apiEnabled) return
    const ctl = new AbortController()
    api<RequestRow[]>('/admin/integration-requests', { signal: ctl.signal })
      .then((r) => {
        setRows(r)
        setError('')
      })
      .catch((e) => !(e instanceof DOMException) && setError(e instanceof Error ? e.message : 'Couldn’t load app requests.'))
    return () => ctl.abort()
  }, [tick])

  const most = rows?.[0]?.people ?? 1

  return (
    <div>
      <PageHeader title="App requests" intro="Apps members looked for when creating a challenge and asked us to add. Each person counts once per app." />
      {error ? (
        <div className="rounded-3xl bg-surface p-6 ring-1 ring-line/70">
          <p className="text-[15px]">{error}</p>
          <Button
            className="mt-4"
            variant="secondary"
            onClick={() => {
              setError('')
              setRows(null)
              setTick((n) => n + 1)
            }}
          >
            Try again
          </Button>
        </div>
      ) : rows === null ? (
        <ul className="space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="rounded-2xl bg-surface p-4 ring-1 ring-line/70">
              <Bone className="h-5 w-1/3" />
              <Bone className="mt-3 h-2 w-2/3" />
            </li>
          ))}
        </ul>
      ) : rows.length === 0 ? (
        <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate ring-1 ring-line/70">No requests yet. They appear here when someone searches for an app in Create and taps “Request”.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={r.key} className="rounded-2xl bg-surface p-4 ring-1 ring-line/70">
              <div className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate text-lg font-semibold">
                  <span className="mr-2 text-slate tabular">{i + 1}.</span>
                  {r.name}
                </span>
                <span className="shrink-0 text-sm text-slate">
                  <span className="font-semibold text-ink tabular">{r.people}</span> {r.people === 1 ? 'person' : 'people'} · {timeAgo(r.latest)}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-tile">
                <span className="block h-full rounded-full bg-cobalt" style={{ width: `${Math.max(4, (r.people / most) * 100)}%` }} />
              </div>
              {r.notes.length > 0 && <p className="mt-2.5 text-sm text-slate">“{r.notes.join('” · “')}”</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
