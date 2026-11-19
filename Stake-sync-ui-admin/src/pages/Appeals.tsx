import { useState } from 'react'
import { Link } from 'react-router'
import { useAdminAuth } from '../auth/context'
import { RISK_ROLES } from '../auth/roles'
import { ReasonSheet } from '../components/ReasonSheet'
import { PanelSkeleton } from '../components/Skeleton'
import { Avatar, Button, PageHeader } from '../components/ui'
import type { Person } from '../data/types'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

type Status = 'pending' | 'approved' | 'denied'

interface AppealRow {
  id: string
  status: Status
  reason: string
  message: string
  decision: string | null
  at: string
  decidedAt: string | null
  user: Person | null
  decidedBy: Person | null
  evidence: { at: string; detail: string }[]
}

const tabs: [Status, string][] = [
  ['pending', 'Waiting'],
  ['approved', 'Approved'],
  ['denied', 'Denied'],
]

/** Flagged members asking for a review. Approving reinstates the account; either way they see your note. */
export function Appeals() {
  const { session } = useAdminAuth()
  const toast = useToast()
  const canDecide = Boolean(session && RISK_ROLES.includes(session.role))
  const [status, setStatus] = useState<Status>('pending')
  const page = usePaged<AppealRow>(`/admin/appeals?status=${status}`, { limit: 50, notify: true })
  const { data: rows, loading, refresh } = page
  const [deciding, setDeciding] = useState<{ row: AppealRow; approve: boolean } | null>(null)

  async function decide(row: AppealRow, approve: boolean, reason: string) {
    try {
      await api(`/admin/appeals/${row.id}/decide`, { method: 'POST', body: { approve, reason } })
      toast({ title: approve ? 'Account reinstated' : 'Appeal denied', body: `@${row.user?.handle ?? 'member'} has been told.`, inbox: false })
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Decision not saved', body: e instanceof ApiError ? e.message : 'Please try again.', inbox: false })
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Appeals"
        intro="Members whose accounts were flagged, asking for a second look. Read what they did and what they say. Approving lifts the flag at once."
      />
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Appeal status">
        {tabs.map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={status === k}
            onClick={() => setStatus(k)}
            className={cx('h-9 rounded-full px-4 text-sm font-semibold', status === k ? 'bg-ink text-white' : 'bg-surface text-slate hover:text-ink')}
          >
            {l}
            {k === 'pending' && rows && status === 'pending' && <span className="ml-1.5 tabular opacity-70">{rows.length}</span>}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {loading ? (
          <PanelSkeleton rows={3} />
        ) : !rows?.length ? (
          <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">{status === 'pending' ? 'No appeals waiting.' : 'None yet.'}</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-3xl bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    {r.user && <Avatar person={r.user} size={40} />}
                    <div className="min-w-0">
                      <div className="font-semibold">{r.user?.name ?? 'Deleted account'}</div>
                      {r.user && (
                        <Link to={`/users?u=${r.user.handle}`} className="text-sm text-slate hover:text-ink">
                          @{r.user.handle}
                        </Link>
                      )}
                    </div>
                  </div>
                  <span className="text-sm text-slate">Appealed {timeAgo(r.at)}</span>
                </div>

                <p className="mt-4 text-[15px]">
                  <span className="font-semibold">Flagged because </span>
                  {r.reason}
                </p>
                <p className="mt-3 text-[15px] text-slate">“{r.message}”</p>

                {r.evidence.length > 0 && (
                  <div className="mt-4 text-sm">
                    <div className="font-semibold">What we recorded</div>
                    <ul className="mt-1.5 space-y-1 text-slate">
                      {r.evidence.map((e) => (
                        <li key={e.at + e.detail}>
                          {timeAgo(e.at)}: {e.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
                  {r.status === 'pending' ? (
                    canDecide && (
                      <>
                        <Button variant="secondary" onClick={() => setDeciding({ row: r, approve: false })}>
                          Deny
                        </Button>
                        <Button onClick={() => setDeciding({ row: r, approve: true })}>Reinstate</Button>
                      </>
                    )
                  ) : (
                    <p className="text-sm text-slate">
                      {r.status === 'approved' ? 'Reinstated' : 'Denied'}
                      {r.decidedBy ? ` by ${r.decidedBy.name}` : ''}
                      {r.decidedAt ? `, ${timeAgo(r.decidedAt)}` : ''}
                      {r.decision ? `: “${r.decision}”` : ''}
                    </p>
                  )}
                </div>
              </li>
            ))}
            <li className="list-none"><LoadMore list={page} /></li>
          </ul>
        )}
      </div>

      {deciding && (
        <ReasonSheet
          title={deciding.approve ? 'Reinstate this account?' : 'Deny this appeal?'}
          effect={
            deciding.approve
              ? `@${deciding.row.user?.handle} goes back to normal straight away and can join challenges again. They see your note.`
              : `The flag stays. @${deciding.row.user?.handle} sees your note and can appeal again in a week.`
          }
          confirm={deciding.approve ? 'Reinstate' : 'Deny appeal'}
          tone={deciding.approve ? 'primary' : 'danger'}
          presets={deciding.approve ? ['This looks like an honest mistake. Thanks for explaining.'] : ['The requests were deliberate and repeated.']}
          onConfirm={(reason) => void decide(deciding.row, deciding.approve, reason)}
          onClose={() => setDeciding(null)}
        />
      )}
    </div>
  )
}
