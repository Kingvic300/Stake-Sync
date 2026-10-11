import { Megaphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ReasonSheet } from '../components/ReasonSheet'
import { Strikes } from '../components/DayGrid'
import { Button, Field, PageHeader } from '../components/ui'
import type { AdminSettings } from '../data/admin'
import { api } from '../lib/api'
import { inputClass } from '../lib/styles'
import { useAdminResource } from '../lib/useAdminResource'
import { useToast } from '../toast/context'
import { useAdminAuth } from '../auth/context'
import { SETTINGS_ROLES } from '../auth/roles'

const EMPTY_SETTINGS: AdminSettings | null = null
const LIMIT_LABELS: Record<string, string> = { maxStakeUsd: 'Maximum stake (USDC)', maxSponsorUsd: 'Maximum sponsor pool (USDC)', maxParticipants: 'Maximum participants', maxDurationDays: 'Maximum duration (days)' }

export function Settings() {
  const { session } = useAdminAuth()
  const canManage = Boolean(session && SETTINGS_ROLES.includes(session.role))
  const { data, loading, refresh } = useAdminResource<AdminSettings | null>('/admin/settings', EMPTY_SETTINGS)
  const toast = useToast()
  const [structures, setStructures] = useState<AdminSettings['structures']>([])
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [banner, setBanner] = useState('')
  const [reasonFor, setReasonFor] = useState<'structures' | 'limits' | null>(null)

  useEffect(() => {
    if (!data) return
    setStructures(data.structures)
    setLimits(data.limits)
    setBanner(data.banner ?? '')
  }, [data])

  function updateStructure(index: number, field: 'freeStrikes' | 'name' | 'note', value: string) {
    setStructures((items) => items.map((item, i) => i === index ? { ...item, [field]: field === 'freeStrikes' ? Number(value) : value } : item))
  }
  function updatePenalty(index: number, step: number, value: string) {
    setStructures((items) => items.map((item, i) => i === index ? { ...item, penalties: item.penalties.map((v, j) => j === step ? Number(value) : v) } : item))
  }

  async function save(reason: string) {
    if (!reasonFor) return
    try {
      if (reasonFor === 'structures') {
        await api('/admin/settings/structures', { method: 'POST', body: { structures, reason } })
        toast({ tone: 'info', title: 'Penalty changes sent for approval' })
      } else if (reasonFor === 'limits') {
        await api('/admin/settings/limits', { method: 'PUT', body: { limits, reason } })
        toast({ title: 'Limits saved' })
      }
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save settings', body: e instanceof Error ? e.message : 'Please try again.' })
    }
  }

  async function saveBanner() {
    try {
      await api('/admin/settings/banner', { method: 'PUT', body: { text: banner.trim() || null } })
      toast({ title: banner.trim() ? 'Banner published' : 'Banner removed' })
      refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save banner', body: e instanceof Error ? e.message : 'Please try again.' })
    }
  }

  return <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16"><PageHeader title="Settings" intro="Platform limits, approved penalty structures and the member app incident banner. Changes are recorded; penalty changes need a second admin." />
    {loading ? <div className="h-96 rounded-3xl bg-surface ring-1 ring-line/70" /> : !data ? <div className="rounded-3xl bg-surface px-6 py-12 text-center text-slate ring-1 ring-line/70">Platform settings are unavailable.</div> : <div className="grid gap-5 xl:grid-cols-2">
      <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7 xl:col-span-2"><h2 className="text-xl font-bold">Approved penalty structures</h2><p className="mt-1 text-[15px] text-slate">Creators choose from these structures. Challenges already running keep their original rules.</p><ul className="mt-5 grid gap-4 lg:grid-cols-3">{structures.map((structure, i) => <li key={structure.key} className="rounded-2xl bg-ground p-4"><label className="block text-sm font-semibold">Name<input disabled={!canManage} value={structure.name} onChange={(e) => updateStructure(i, 'name', e.target.value)} className={`${inputClass} mt-1`} /></label><label className="mt-3 block text-sm font-semibold">Free strikes<input disabled={!canManage} type="number" min={0} max={10} value={structure.freeStrikes} onChange={(e) => updateStructure(i, 'freeStrikes', e.target.value)} className={`${inputClass} mt-1`} /></label><div className="mt-3 grid grid-cols-3 gap-2">{structure.penalties.map((penalty, step) => <label key={step} className="text-xs font-semibold">Miss {step + 1} %<input disabled={!canManage} type="number" min={0} max={50} value={penalty} onChange={(e) => updatePenalty(i, step, e.target.value)} className={`${inputClass} mt-1`} /></label>)}</div><label className="mt-3 block text-sm font-semibold">Description<input disabled={!canManage} value={structure.note} onChange={(e) => updateStructure(i, 'note', e.target.value)} className={`${inputClass} mt-1`} /></label><div className="mt-3 flex items-center gap-2 text-sm text-slate"><Strikes total={structure.freeStrikes} used={0} size={14} />{structure.freeStrikes} free, then {structure.penalties.join('%, ')}% of the stake.</div></li>)}</ul>{canManage ? <Button className="mt-5" variant="secondary" onClick={() => setReasonFor('structures')}>Propose penalty changes</Button> : <p className="mt-4 text-sm text-slate">Only super admins can change platform settings.</p>}</section>
      <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7"><h2 className="text-xl font-bold">Challenge limits</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{Object.entries(LIMIT_LABELS).map(([key, label]) => <Field key={key} label={label}><input disabled={!canManage} type="number" min={0} value={limits[key] ?? ''} onChange={(e) => setLimits((v) => ({ ...v, [key]: Number(e.target.value) }))} className={inputClass} /></Field>)}</div>{canManage && <Button className="mt-5" onClick={() => setReasonFor('limits')}>Save limits</Button>}</section>
      <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7"><h2 className="text-xl font-bold">Platform fees</h2><p className="mt-1 text-sm text-slate">Read-only. These values must match the escrow program configuration.</p><dl className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-ground p-4"><dt className="text-sm text-slate">Join fee</dt><dd className="mt-1 font-display text-2xl font-semibold">{(data.fees.joinBps / 100).toFixed(2)}%</dd></div><div className="rounded-2xl bg-ground p-4"><dt className="text-sm text-slate">Platform share of forfeits</dt><dd className="mt-1 font-display text-2xl font-semibold">{(data.fees.forfeitBps / 100).toFixed(2)}%</dd></div></dl></section>
      <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7 xl:col-span-2"><h2 className="flex items-center gap-2 text-xl font-bold"><Megaphone size={20} /> Incident banner</h2><p className="mt-1 text-[15px] text-slate">Shows at the top of the member app for everyone.</p>{data.banner && <p className="mt-4 rounded-2xl bg-gold-soft px-4 py-3 text-[15px] text-gold-ink"><span className="font-semibold">Live now:</span> {data.banner}</p>}<div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto_auto] lg:items-end"><Field label="Message"><input disabled={!canManage} value={banner} onChange={(e) => setBanner(e.target.value)} maxLength={240} placeholder="Tell people about a service incident" className={inputClass} /></Field>{canManage && <Button disabled={banner.trim().length > 0 && banner.trim().length < 10} onClick={() => void saveBanner()}>{banner.trim() ? 'Publish banner' : 'Remove banner'}</Button>}<span className="text-xs text-slate">{banner.length}/240</span></div></section>
    </div>}
    {reasonFor && canManage && <ReasonSheet title={reasonFor === 'structures' ? 'Propose penalty structure changes' : 'Save challenge limits'} confirm={reasonFor === 'structures' ? 'Send for approval' : 'Save'} fourEyes={reasonFor === 'structures'} effect={reasonFor === 'structures' ? 'Penalty changes affect people’s money and take effect only after a second admin approves.' : 'These limits apply to newly created challenges.'} onConfirm={(reason) => void save(reason)} onClose={() => setReasonFor(null)} />}
  </div>
}
