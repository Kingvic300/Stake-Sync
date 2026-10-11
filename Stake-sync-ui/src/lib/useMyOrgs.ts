import { useAuth } from '../auth/context'
import { orgsData, type OrgInfo, type OrgRole } from '../data/mock'

export type MyOrg = OrgInfo & { role: OrgRole }

/** Organizations you belong to, including ones joined from an invite this session. */
export function useMyOrgs(): MyOrg[] {
  const { session } = useAuth()
  const joined = session?.joinedOrgs ?? []
  const created: MyOrg[] = (session?.createdOrgs ?? []).map((c) => ({
    slug: c.slug,
    name: c.name,
    person: { name: c.name, handle: c.slug, hue: 230 },
    about: c.about,
    members: 1,
    inviteCode: `${c.slug.slice(0, 6).toUpperCase()}-${c.slug.length}${c.name.length}`,
    role: 'Owner',
    challenges: [],
    sponsored: 0,
    stats: { active: 0, onTrack: 0, atRisk: 0, out: 0, dailyCompletion: [] },
  }))
  return [
    ...orgsData.map((o) => (o.role ? o : joined.includes(o.slug) ? { ...o, role: 'Member' as const } : o)).filter((o): o is MyOrg => o.role !== null),
    ...created,
  ]
}

export function canManage(role: OrgRole) {
  return role === 'Owner' || role === 'Admin'
}
