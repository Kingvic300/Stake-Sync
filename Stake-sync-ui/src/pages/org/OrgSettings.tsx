import { Camera, Copy, HandCoins, LogOut, Plus, RefreshCw } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { RetryPanel } from '../../components/RetryPanel'
import { Sheet } from '../../components/Sheet'
import { PanelSkeleton } from '../../components/Skeleton'
import { Avatar, Button, Field, Tag } from '../../components/ui'
import type { Challenge, Person } from '../../data/types'
import { api, ApiError } from '../../lib/api'
import { cx, usd } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { refreshMyOrgs, type ApiOrg } from '../../lib/useMyOrgs'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'
import { useOrgWorkspace } from './context'
import { OrgHead } from './OrgPages'

/* ------------------------------------------------------------ Sponsorship */

/** GET /orgs/:slug/sponsorships */
interface Sponsorship {
  id: string
  challengeId: string
  title: string
  status: Challenge['status'] | 'cancelled'
  amount: number
  by: Person
  at: string
  reclaimed: boolean
}

const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

export function OrgSponsorshipPage() {
  const { d } = useOrgWorkspace()
  const o = d.org
  const src = useApiData<Sponsorship[]>(`/orgs/${encodeURIComponent(o.slug)}/sponsorships`)
  const pools = d.challenges.filter((c) => c.sponsorPool > 0 && c.status !== 'ended')

  return (
    <>
      <OrgHead
        title="Sponsorship"
        intro="Reward pools your organization has paid into escrow. Only the people who finish share them."
        actions={
          <Button to={`/create?host=${o.slug}`} className="col-span-2">
            <Plus size={18} /> Sponsored challenge
          </Button>
        }
      />
      <dl className="grid grid-cols-2 overflow-hidden rounded-3xl bg-surface ring-1 ring-line/70 lg:grid-cols-3">
        {[
          ['Sponsored to date', usd(o.sponsored)],
          ['Open pools', String(pools.length)],
          ['In open pools', usd(pools.reduce((n, c) => n + c.sponsorPool, 0))],
        ].map(([k, v], i) => (
          <div key={k} className={cx('p-5 sm:p-6', i === 1 && 'border-l border-line', i === 2 && 'col-span-2 border-t border-line lg:col-span-1 lg:border-t-0 lg:border-l')}>
            <dt className="text-sm text-slate">{k}</dt>
            <dd className="mt-1 font-display text-3xl font-bold tabular">{v}</dd>
          </div>
        ))}
      </dl>

      <section className="mt-5 rounded-3xl bg-surface ring-1 ring-line/70">
        <h2 className="p-5 text-xl font-bold sm:px-7">Contributions</h2>
        {!src.data ? (
          src.error ? (
            <div className="border-t border-line p-5 sm:px-7">
              <RetryPanel onRetry={src.refresh} />
            </div>
          ) : (
            <PanelSkeleton rows={3} className="rounded-none ring-0" />
          )
        ) : src.data.length === 0 ? (
          <div className="border-t border-line px-5 py-10 text-center sm:px-7">
            <HandCoins size={28} className="mx-auto text-slate" />
            <p className="mt-3 font-semibold">No sponsored pools yet</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate">Add a sponsor pool when you create a challenge for {o.name}. It’s paid from your wallet into escrow.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {src.data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 sm:px-7">
                <span className="min-w-0 flex-1">
                  <Link to={`/c/${s.challengeId}`} className="font-semibold hover:text-cobalt">
                    {s.title}
                  </Link>
                  <span className="flex items-center gap-1.5 text-sm text-slate">
                    <Avatar person={s.by} size={18} /> {s.by.name}, {day(s.at)}
                  </span>
                </span>
                {s.reclaimed && <Tag>Reclaimed</Tag>}
                <span className="font-display text-lg font-semibold text-gold-ink tabular">{usd(s.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/* --------------------------------------------------------------- Settings */

export function OrgSettingsPage() {
  const { d } = useOrgWorkspace()
  return (
    <>
      <OrgHead title="Settings" intro="How your organization appears, and who can get in." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Profile o={d.org} />
        <div className="space-y-5">
          <InviteCode o={d.org} />
          <Leave o={d.org} />
        </div>
      </div>
    </>
  )
}

function Profile({ o }: { o: ApiOrg }) {
  const { setOrg } = useOrgWorkspace()
  const toast = useToast()
  const file = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(o.name)
  const [about, setAbout] = useState(o.about)
  const [website, setWebsite] = useState(o.website ?? '')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const changed = name.trim() !== o.name || about.trim() !== o.about || website.trim() !== (o.website ?? '')
  const valid = name.trim().length >= 2 && about.trim().length <= 500 && (!website.trim() || /^https?:\/\/\S+\.\S+/.test(website.trim()))

  async function save() {
    setBusy(true)
    try {
      const body: Record<string, string> = { name: name.trim(), about: about.trim() }
      if (website.trim()) body.website = website.trim()
      setOrg(await api<ApiOrg>(`/orgs/${encodeURIComponent(o.slug)}`, { method: 'PATCH', body }))
      void refreshMyOrgs()
      toast({ title: 'Organization updated' })
    } catch (err) {
      toast({ tone: 'error', title: 'Changes not saved', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  async function upload(f: File) {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', f)
      setOrg(await api<ApiOrg>(`/orgs/${encodeURIComponent(o.slug)}/avatar`, { method: 'POST', body: form }))
      void refreshMyOrgs()
      toast({ title: 'Logo updated' })
    } catch (err) {
      toast({ tone: 'error', title: 'Logo not updated', body: err instanceof ApiError ? err.message : 'Use a JPG, PNG or WebP under 5 MB.', inbox: false })
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7 lg:self-start">
      <h2 className="text-xl font-bold">Profile</h2>
      <div className="mt-5 flex items-center gap-4">
        <Avatar person={o.person} size={64} />
        <div>
          <Button size="sm" variant="secondary" busy={uploading} onClick={() => file.current?.click()}>
            <Camera size={15} /> Change logo
          </Button>
          <p className="mt-1.5 text-sm text-slate">Square JPG, PNG or WebP, up to 5 MB.</p>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void upload(f)
          }}
        />
      </div>
      <div className="mt-6 space-y-4">
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={inputClass} />
        </Field>
        <Field label="About" hint={`${about.trim().length}/500`}>
          <textarea rows={4} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} className={cx(inputClass, 'resize-y')} />
        </Field>
        <Field label="Website" hint="Optional">
          <input value={website} onChange={(e) => setWebsite(e.target.value)} type="url" placeholder="https://example.com" className={inputClass} />
        </Field>
        <Button className="w-full sm:w-auto" onClick={() => void save()} disabled={!changed || !valid} busy={busy}>
          Save changes
        </Button>
      </div>
    </section>
  )
}

function InviteCode({ o }: { o: ApiOrg }) {
  const { setOrg } = useOrgWorkspace()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const code = o.inviteCode ?? ''

  async function rotate() {
    setBusy(true)
    try {
      const r = await api<{ inviteCode: string }>(`/orgs/${encodeURIComponent(o.slug)}/invite-code`, { method: 'POST' })
      setOrg({ ...o, inviteCode: r.inviteCode })
      void refreshMyOrgs()
      toast({ title: 'New invite code', body: `The old code and link no longer work.` })
    } catch (err) {
      toast({ tone: 'error', title: 'Code not changed', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-3xl bg-ink p-5 text-white sm:p-7">
      <h2 className="text-xl font-bold">Invite code</h2>
      <p className="mt-1 text-sm text-white/65">Anyone with this code or link can join as a member.</p>
      <div className="mt-5 font-display text-3xl font-bold tracking-wider">{code}</div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void navigator.clipboard?.writeText(`${window.location.origin}/join/${code}`)
            toast({ title: 'Invite link copied', inbox: false })
          }}
        >
          <Copy size={15} /> Copy link
        </Button>
        <Button size="sm" variant="secondary" busy={busy} onClick={() => void rotate()}>
          <RefreshCw size={15} /> New code
        </Button>
      </div>
    </section>
  )
}

function Leave({ o }: { o: ApiOrg }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  async function leave() {
    setBusy(true)
    try {
      await api(`/orgs/${encodeURIComponent(o.slug)}/leave`, { method: 'POST' })
      await refreshMyOrgs()
      toast({ title: `You left ${o.name}` })
      navigate('/overview', { replace: true })
    } catch (err) {
      toast({ tone: 'error', title: 'You’re still a member', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <section className="rounded-3xl bg-surface p-5 ring-1 ring-line/70 sm:p-7">
      <h2 className="text-xl font-bold">Leave organization</h2>
      <p className="mt-1 text-sm text-slate">You’ll lose access to this workspace. Challenges you joined keep running.</p>
      <Button variant="secondary" className="mt-4" onClick={() => setConfirm(true)}>
        <LogOut size={16} /> Leave {o.name}
      </Button>
      {confirm && (
        <Sheet
          title={`Leave ${o.name}?`}
          onClose={() => setConfirm(false)}
          footer={
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setConfirm(false)}>
                Stay
              </Button>
              <Button onClick={() => void leave()} busy={busy}>
                Leave
              </Button>
            </div>
          }
        >
          <p className="text-[15px] text-slate">
            {o.role === 'Owner' ? 'If you’re the only owner, make someone else an owner on the Members page first. ' : ''}
            You can rejoin later with an invite code.
          </p>
        </Sheet>
      )}
    </section>
  )
}
