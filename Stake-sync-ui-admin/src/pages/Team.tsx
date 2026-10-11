import { Check, ShieldAlert, X } from 'lucide-react'
import { useState } from 'react'
import { useAdminAuth } from '../auth/context'
import { ReasonSheet } from '../components/ReasonSheet'
import { Avatar, PageHeader, Tag } from '../components/ui'
import { permissions, type AdminRole, type TeamMember } from '../data/admin'
import { api } from '../lib/api'
import { cx } from '../lib/format'
import { timeAgo } from '../lib/time'
import { useAdminResource } from '../lib/useAdminResource'
import { useToast } from '../toast/context'
import { Select } from '../components/Select'

const roles: AdminRole[] = ['Super admin', 'Moderator', 'Risk analyst', 'Support', 'Finance (view only)']
const EMPTY_TEAM: TeamMember[] = []

export function Team() {
  const { session } = useAdminAuth()
  const { data: team, setData: setTeam, loading, refresh } = useAdminResource<TeamMember[]>('/admin/team', EMPTY_TEAM)
  const [change, setChange] = useState<{ member: TeamMember; role: AdminRole } | null>(null)
  const toast = useToast()
  const missing2fa = team.filter((member) => !member.twoFactor)
  const canManage = session?.role === 'Super admin'

  return <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16"><PageHeader title="Team and roles" intro="Who can access the admin console. Changes require a reason and are recorded in the audit log." />{missing2fa.length > 0 && <p role="status" className="mb-5 flex items-start gap-3 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink"><ShieldAlert size={18} className="mt-0.5 shrink-0" />{missing2fa.map((a) => a.person.name).join(', ')} {missing2fa.length === 1 ? 'hasn’t' : 'haven’t'} set up two-step verification.</p>}
    <div className="overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70"><table className="w-full text-[15px]"><thead><tr className="border-b border-line text-left text-sm text-slate"><th className="px-5 py-3 font-normal">Admin</th><th className="py-3 font-normal">Role</th><th className="hidden py-3 font-normal md:table-cell">Two-step</th><th className="hidden px-5 py-3 font-normal lg:table-cell">Last active</th></tr></thead><tbody className="divide-y divide-line">{team.map((member) => <tr key={member.id}><td className="px-5 py-3"><span className="flex items-center gap-3"><Avatar person={member.person} size={32} /><span className="min-w-0"><span className="block font-semibold">{member.person.name}</span><span className="block truncate text-sm text-slate">{member.email}</span></span></span></td><td className="py-3 pr-4">{canManage && member.email !== session?.email ? <Select look="compact" label={`Role for ${member.person.name}`} value={member.role} onChange={(role) => setChange({ member, role })} options={roles.map((role) => ({ value: role, label: role }))} /> : member.role}</td><td className="hidden py-3 md:table-cell">{member.twoFactor ? <Tag tone="cobalt">On</Tag> : <Tag tone="gold">Not set up</Tag>}</td><td className="hidden px-5 py-3 text-slate lg:table-cell">{member.lastActive ? timeAgo(member.lastActive) : 'Never'}</td></tr>)}</tbody></table>{loading ? <div className="h-20 animate-pulse bg-ground" /> : team.length === 0 && <p className="px-5 py-10 text-center text-slate">No admins are assigned.</p>}</div>
    <h2 className="mt-10 text-2xl font-bold">What each role can do</h2><div className="mt-4 overflow-x-auto rounded-3xl bg-surface ring-1 ring-line/70"><table className="w-full text-[15px]"><thead><tr className="border-b border-line text-left text-sm text-slate"><th className="px-5 py-3 font-normal">Action</th>{roles.map((role) => <th key={role} className="px-3 py-3 text-center font-normal">{role}</th>)}</tr></thead><tbody className="divide-y divide-line">{permissions.map((permission) => <tr key={permission.action} className={cx(permission.roles.length === 0 && 'bg-ground/70')}><td className="px-5 py-3 font-medium">{permission.action}{permission.roles.length === 0 && <span className="block text-sm font-normal text-slate">Handled only by the escrow program</span>}</td>{roles.map((role) => <td key={role} className="px-3 py-3 text-center">{permission.roles.includes(role) ? <Check size={17} strokeWidth={3} className="mx-auto text-calm" aria-label="Allowed" /> : <X size={15} className="mx-auto text-slate/40" aria-label="Not allowed" />}</td>)}</tr>)}</tbody></table></div>
    {change && <ReasonSheet title={`Change ${change.member.person.name}’s role`} confirm="Save role" effect={`This changes admin access for ${change.member.email}. The reason appears in the audit log.`} onConfirm={(reason) => { const previous = team; setTeam((members) => members.map((m) => m.id === change.member.id ? { ...m, role: change.role } : m)); void api('/admin/team', { method: 'PUT', body: { email: change.member.email, role: change.role, reason } }).then(() => toast({ title: 'Role updated', body: `${change.member.person.name} is now ${change.role}.` })).catch((e) => { setTeam(previous); toast({ tone: 'error', title: 'Couldn’t update role', body: e instanceof Error ? e.message : 'Please try again.' }); refresh() }) }} onClose={() => setChange(null)} />}
  </div>
}
