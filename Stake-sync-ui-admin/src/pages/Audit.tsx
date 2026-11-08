import { Download, RefreshCw, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Select } from '../components/Select'
import { PanelSkeleton } from '../components/Skeleton'
import { Button, PageHeader } from '../components/ui'
import type { AuditEntry } from '../data/admin'
import { api } from '../lib/api'
import { cx, plural } from '../lib/format'
import { inputClass } from '../lib/styles'
import { stamp } from '../lib/time'
import { useAdminApi } from '../lib/useAdminApi'
import { useToast } from '../toast/context'

interface Activity {
  id: string
  at: string
  who: string
  action: string
  target: string
  detail: string
  kind: 'challenge' | 'join' | 'money'
}

type View = 'admin' | 'activity'

/** A row either tab shows: who did what, to what, and why (admin) or the detail (members). */
interface Line {
  id: string
  at: string
  who: string
  action: string
  target: string
  note: string
}

/**
 * Admin actions (append-only, never edited or deleted) and platform activity (what members did,
 * read from the records themselves). Both load fresh every time the page opens.
 */
export function Audit() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'activity' ? 'activity' : 'admin'
  const audit = useAdminApi<AuditEntry[]>('/admin/audit')
  const activity = useAdminApi<Activity[]>('/admin/activity')
  const [older, setOlder] = useState<{ admin: Line[]; activity: Line[] }>({ admin: [], activity: [] })
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [q, setQ] = useState('')
  const [who, setWho] = useState('all')
  const [kind, setKind] = useState<'all' | Activity['kind']>('all')

  // A refresh starts from the newest entries again.
  useEffect(() => setOlder({ admin: [], activity: [] }), [audit.data, activity.data])

  const base: Line[] =
    view === 'admin'
      ? (audit.data ?? []).map((a) => ({ id: a.id, at: a.at, who: a.actor, action: a.action, target: a.target, note: a.reason }))
      : (activity.data ?? []).filter((a) => kind === 'all' || a.kind === kind).map((a) => ({ id: a.id, at: a.at, who: a.who, action: a.action, target: a.target, note: a.detail }))
  const all = [...base, ...older[view]]
  const people = [...new Set(all.map((a) => a.who))].sort()
  const list = all.filter((a) => (who === 'all' || a.who === who) && `${a.who} ${a.action} ${a.target} ${a.note}`.toLowerCase().includes(q.toLowerCase()))
  const loading = view === 'admin' ? audit.loading : activity.loading

  function refresh() {
    audit.refresh()
    activity.refresh()
  }

  async function loadOlder() {
    const last = all[all.length - 1]
    if (!last) return
    setLoadingOlder(true)
    try {
      if (view === 'admin') {
        const rows = await api<AuditEntry[]>(`/admin/audit?before=${encodeURIComponent(last.at)}`)
        setOlder((o) => ({ ...o, admin: [...o.admin, ...rows.map((a) => ({ id: a.id, at: a.at, who: a.actor, action: a.action, target: a.target, note: a.reason }))] }))
        if (!rows.length) toast({ title: 'That’s everything', body: 'There are no older admin actions.' })
      } else {
        const rows = await api<Activity[]>(`/admin/activity?before=${encodeURIComponent(last.at)}`)
        setOlder((o) => ({ ...o, activity: [...o.activity, ...rows.map((a) => ({ id: a.id, at: a.at, who: a.who, action: a.action, target: a.target, note: a.detail }))] }))
        if (!rows.length) toast({ title: 'That’s everything', body: 'There’s no older activity.' })
      }
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t load older entries', body: e instanceof Error ? e.message : 'Try again.' })
    } finally {
      setLoadingOlder(false)
    }
  }

  function exportCsv() {
    const head = view === 'admin' ? ['time', 'admin', 'action', 'target', 'reason'] : ['time', 'member', 'action', 'challenge', 'detail']
    const rows = [head, ...list.map((a) => [a.at, a.who, a.action, a.target, a.note])]
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = view === 'admin' ? 'stake-sync-audit-log.csv' : 'stake-sync-activity.csv'
    link.click()
    URL.revokeObjectURL(url)
    toast({ title: view === 'admin' ? 'Audit log exported' : 'Activity exported', body: plural(list.length, 'entry', 'entries') })
  }

  function show(v: View) {
    setWho('all')
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (v === 'activity') n.set('view', 'activity')
      else n.delete('view')
      return n
    })
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Audit log"
        intro={
          view === 'admin'
            ? 'Every admin action, who took it and why. Entries can’t be changed or deleted.'
            : 'What members did: challenges created, joins, credit purchases, sponsorships and withdrawal requests.'
        }
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={refresh} busy={loading}>
              <RefreshCw size={17} /> Refresh
            </Button>
            <Button variant="secondary" onClick={exportCsv}>
              <Download size={17} /> Export CSV
            </Button>
          </div>
        }
      />

      <div className="mb-5 inline-flex rounded-full bg-surface p-1 ring-1 ring-line" role="tablist" aria-label="Which log">
        {(
          [
            ['admin', 'Admin actions'],
            ['activity', 'Platform activity'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={view === k}
            onClick={() => show(k)}
            className={cx('rounded-full px-4 py-2 text-sm font-semibold transition-colors', view === k ? 'bg-ink text-white' : 'text-slate hover:text-ink')}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative flex-1 sm:max-w-sm">
          <span className="sr-only">Search</span>
          <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={view === 'admin' ? 'Action, target or reason' : 'Member, action or challenge'} className={cx(inputClass, 'pl-11')} />
        </label>
        <Select
          label={view === 'admin' ? 'Admin' : 'Member'}
          value={who}
          onChange={setWho}
          className="sm:w-64"
          options={[{ value: 'all', label: view === 'admin' ? 'All admins' : 'All members' }, ...people.map((a) => ({ value: a, label: a }))]}
        />
        {view === 'activity' && (
          <Select
            label="Kind"
            value={kind}
            onChange={(v) => setKind(v as typeof kind)}
            className="sm:w-56"
            options={[
              { value: 'all', label: 'Everything' },
              { value: 'challenge', label: 'Challenges created' },
              { value: 'join', label: 'Joins' },
              { value: 'money', label: 'Credits and sponsorships' },
            ]}
          />
        )}
      </div>

      <div className="mt-5 overflow-x-auto rounded-3xl bg-surface">
        {loading && !all.length ? (
          <PanelSkeleton className="p-5" rows={6} />
        ) : (
          <table className="w-full text-[15px]">
            <thead>
              <tr className="border-b border-line text-left text-sm text-slate">
                <th className="px-5 py-3 font-normal">When</th>
                <th className="py-3 font-normal">{view === 'admin' ? 'Admin' : 'Member'}</th>
                <th className="py-3 font-normal">Action</th>
                <th className="py-3 font-normal">{view === 'admin' ? 'Target' : 'Challenge'}</th>
                <th className="hidden px-5 py-3 font-normal lg:table-cell">{view === 'admin' ? 'Reason' : 'Detail'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {list.map((a) => (
                <tr key={a.id} className="align-top">
                  <td className="px-5 py-3 whitespace-nowrap text-slate tabular">{stamp(a.at)}</td>
                  <td className="py-3 pr-4 font-semibold whitespace-nowrap">{a.who}</td>
                  <td className="py-3 pr-4">{a.action}</td>
                  <td className="py-3 pr-4">{a.target || '–'}</td>
                  <td className="hidden px-5 py-3 text-slate lg:table-cell">{a.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!loading && list.length === 0 && <p className="px-5 py-10 text-center text-slate">No entries match.</p>}
      </div>
      {all.length > 0 && (
        <div className="mt-4 text-center">
          <Button variant="secondary" busy={loadingOlder} onClick={() => void loadOlder()}>
            Load older
          </Button>
        </div>
      )}
    </div>
  )
}
