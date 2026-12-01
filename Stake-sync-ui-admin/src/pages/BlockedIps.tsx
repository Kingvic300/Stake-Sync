import { Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useAdminAuth } from '../auth/context'
import { RISK_ROLES } from '../auth/roles'
import { ReasonSheet } from '../components/ReasonSheet'
import { Select } from '../components/Select'
import { PanelSkeleton } from '../components/Skeleton'
import { Button, PageHeader } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { inputClass } from '../lib/styles'
import { timeAgo } from '../lib/time'
import { useToast } from '../toast/context'
import { usePaged } from '../lib/usePaged'
import { LoadMore } from '../components/LoadMore'

interface BlockedIpRow {
  ip: string
  reason: string
  source: 'auto' | 'admin'
  hits: number
  at: string
  expiresAt: string | null
  active: boolean
  /** Blocked for good; only a super admin can take the lock off before it can be unblocked. */
  locked: boolean
}

const durations = [
  { value: '1', label: '1 day' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'forever', label: 'For good' },
] as const

const until = (r: BlockedIpRow) =>
  r.locked ? 'Locked for good' : !r.expiresAt ? 'For good' : r.active ? `Until ${new Date(r.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : 'Expired'

/** Addresses refused before any route runs: scanners that probed for secrets, and ones blocked by hand. */
export function BlockedIps() {
  const { session } = useAdminAuth()
  const toast = useToast()
  const canEdit = Boolean(session && RISK_ROLES.includes(session.role))
  const canUnlock = session?.role === 'Super admin'
  const page = usePaged<BlockedIpRow>('/admin/blocked-ips', { limit: 50, notify: true })
  const { data: rows, loading, refresh } = page
  const [ip, setIp] = useState('')
  const [reason, setReason] = useState('')
  const [days, setDays] = useState<(typeof durations)[number]['value']>('30')
  const [busy, setBusy] = useState(false)
  const [unblocking, setUnblocking] = useState<BlockedIpRow | null>(null)
  const [locking, setLocking] = useState<BlockedIpRow | null>(null)
  const [unlocking, setUnlocking] = useState<BlockedIpRow | null>(null)

  async function block(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api('/admin/blocked-ips', { method: 'POST', body: { ip: ip.trim(), reason: reason.trim(), ...(days === 'forever' ? {} : { days: Number(days) }) } })
      toast({ title: `${ip.trim()} blocked`, inbox: false })
      setIp('')
      setReason('')
      refresh()
    } catch (err) {
      toast({ tone: 'error', title: 'Not blocked', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  async function unblock(row: BlockedIpRow, why: string) {
    try {
      await api(`/admin/blocked-ips/${encodeURIComponent(row.ip)}`, { method: 'DELETE', body: { reason: why } })
      toast({ title: `${row.ip} unblocked`, inbox: false })
      refresh()
    } catch (err) {
      toast({ tone: 'error', title: 'Not unblocked', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    }
  }

  async function setLock(row: BlockedIpRow, lock: boolean, why: string) {
    try {
      await api(`/admin/blocked-ips/${encodeURIComponent(row.ip)}/${lock ? 'lock' : 'unlock'}`, { method: 'POST', body: { reason: why } })
      toast({ title: `${row.ip} ${lock ? 'locked' : 'unlocked'}`, inbox: false })
      refresh()
    } catch (err) {
      toast({ tone: 'error', title: lock ? 'Not locked' : 'Not unlocked', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16">
      <PageHeader
        title="Blocked IPs"
        intro="Addresses that asked for things like /.env or /.git, or ran a vulnerability scanner, are blocked automatically for 30 days. Private and proxy addresses are never blocked automatically."
      />

      {canEdit && (
        <form onSubmit={block} className="mb-8 flex flex-col gap-3 rounded-3xl bg-surface p-5 sm:p-6 lg:flex-row lg:items-end">
          <label className="flex-1 lg:max-w-56">
            <span className="text-sm font-semibold">Address</span>
            <input value={ip} onChange={(e) => setIp(e.target.value)} placeholder="203.0.113.7" className={`${inputClass} mt-1.5`} />
          </label>
          <label className="flex-[2]">
            <span className="text-sm font-semibold">Reason</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Credential stuffing from this address" className={`${inputClass} mt-1.5`} />
          </label>
          <Select label="How long" value={days} onChange={setDays} className="lg:w-40" options={[...durations]} />
          <Button type="submit" busy={busy} disabled={ip.trim().length < 3 || reason.trim().length < 3}>
            Block
          </Button>
        </form>
      )}

      {loading ? (
        <PanelSkeleton rows={4} />
      ) : !rows?.length ? (
        <p className="rounded-3xl bg-surface p-6 text-[15px] text-slate">No blocked addresses.</p>
      ) : (
        <div className="overflow-x-auto rounded-3xl bg-surface">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-sm text-slate">
                <th className="px-5 py-3 font-semibold">Address</th>
                <th className="px-5 py-3 font-semibold">Why</th>
                <th className="px-5 py-3 font-semibold">Refused</th>
                <th className="px-5 py-3 font-semibold">Blocked</th>
                <th className="px-5 py-3 font-semibold">How long</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.ip} className={r.active ? '' : 'text-slate'}>
                  <td className="px-5 py-3 font-mono whitespace-nowrap">
                    {r.ip}
                    {r.locked && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-ink px-2 py-0.5 align-middle font-sans text-xs font-semibold text-surface">
                        <Lock size={11} aria-hidden /> Locked
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {r.reason}
                    <span className="block text-sm text-slate">{r.source === 'auto' ? 'Automatic' : 'By an admin'}</span>
                  </td>
                  <td className="px-5 py-3 tabular">{r.hits.toLocaleString('en-US')}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{timeAgo(r.at)}</td>
                  <td className="px-5 py-3 whitespace-nowrap">{until(r)}</td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {r.locked
                        ? canUnlock && (
                            <Button variant="secondary" size="sm" onClick={() => setUnlocking(r)}>
                              Unlock
                            </Button>
                          )
                        : canEdit && (
                            <>
                              <Button variant="secondary" size="sm" onClick={() => setLocking(r)}>
                                Lock
                              </Button>
                              <Button variant="secondary" size="sm" onClick={() => setUnblocking(r)}>
                                Unblock
                              </Button>
                            </>
                          )}
                    </div>
                  </td>
                </tr>
              ))}
              {page.hasMore && <tr><td colSpan={99} className="py-3"><LoadMore list={page} className="" /></td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {unblocking && (
        <ReasonSheet
          title={`Unblock ${unblocking.ip}?`}
          effect="Requests from this address go through again straight away. If it probes again it is blocked again."
          confirm="Unblock"
          presets={['Our own uptime or testing tool', 'Blocked by mistake']}
          onConfirm={(why) => void unblock(unblocking, why)}
          onClose={() => setUnblocking(null)}
        />
      )}

      {locking && (
        <ReasonSheet
          title={`Lock ${locking.ip}?`}
          effect="The address is blocked for good. Nobody can unblock it until a super admin unlocks it."
          confirm="Lock"
          tone="danger"
          presets={['Repeat attacker', 'Credential stuffing', 'Fraud from this address']}
          onConfirm={(why) => void setLock(locking, true, why)}
          onClose={() => setLocking(null)}
        />
      )}

      {unlocking && (
        <ReasonSheet
          title={`Unlock ${unlocking.ip}?`}
          effect="The address stays blocked for good, but admins can unblock it again."
          confirm="Unlock"
          presets={['Reviewed, may be unblocked', 'Locked by mistake']}
          onConfirm={(why) => void setLock(unlocking, false, why)}
          onClose={() => setUnlocking(null)}
        />
      )}
    </div>
  )
}
