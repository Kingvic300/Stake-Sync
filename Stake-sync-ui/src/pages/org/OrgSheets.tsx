import { Check, Copy, Download } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../auth/context'
import { Sheet } from '../../components/Sheet'
import { Select } from '../../components/Select'
import { Button, Field } from '../../components/ui'
import type { Challenge } from '../../data/types'
import { api, ApiError, BASE } from '../../lib/api'
import { cx } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import type { ApiOrg } from '../../lib/useMyOrgs'
import { useToast } from '../../toast/context'

export function InviteSheet({ o, onClose }: { o: ApiOrg; onClose: () => void }) {
  const code = o.inviteCode ?? ''
  const link = `${window.location.origin}/join/${code}`
  const [copied, setCopied] = useState<'link' | 'code' | null>(null)
  const [emails, setEmails] = useState('')
  const [sent, setSent] = useState(0)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const valid = emails.split(/[\s,]+/).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))

  const copy = (what: 'link' | 'code', text: string) => {
    void navigator.clipboard?.writeText(text)
    setCopied(what)
  }

  async function send() {
    setBusy(true)
    try {
      const r = await api<{ invited: number }>(`/orgs/${encodeURIComponent(o.slug)}/invitations`, { method: 'POST', body: { emails: valid } })
      setSent(r.invited)
      toast({ title: `${r.invited} ${r.invited === 1 ? 'invite' : 'invites'} sent` })
      setEmails('')
    } catch (err) {
      toast({ tone: 'error', title: 'Invites not sent', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet title="Invite members" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex items-center gap-2 rounded-2xl bg-ground p-2 pl-4">
          <span className="min-w-0 flex-1 truncate text-[15px]">{link}</span>
          <Button size="sm" variant="secondary" onClick={() => copy('link', link)}>
            <Copy size={15} /> {copied === 'link' ? 'Copied' : 'Copy link'}
          </Button>
        </div>
        <div className="flex items-center gap-2 rounded-2xl bg-ground p-2 pl-4">
          <span className="flex-1 text-[15px] text-slate">
            Invite code <span className="ml-2 font-display text-lg font-bold tracking-wider text-ink">{code}</span>
          </span>
          <Button size="sm" variant="secondary" onClick={() => copy('code', code)}>
            <Copy size={15} /> {copied === 'code' ? 'Copied' : 'Copy'}
          </Button>
        </div>
      </div>
      <div className="mt-6">
        <Field label="Or invite by email" hint="Separate addresses with commas or new lines">
          <textarea rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="ada@example.com, tunde@example.com" className={cx(inputClass, 'resize-y')} />
        </Field>
        <Button className="mt-4 w-full" disabled={!valid.length} busy={busy} onClick={() => void send()}>
          Send {valid.length || ''} {valid.length === 1 ? 'invite' : 'invites'}
        </Button>
        {sent > 0 && (
          <p role="status" className="mt-3 inline-flex items-center gap-1.5 text-sm text-calm">
            <Check size={15} strokeWidth={3} /> {sent} {sent === 1 ? 'invite' : 'invites'} sent.
          </p>
        )}
      </div>
    </Sheet>
  )
}

export function ExportSheet({ o, list, onClose }: { o: ApiOrg; list: Challenge[]; onClose: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const [target, setTarget] = useState(list[0]?.id ?? '')
  const [busy, setBusy] = useState(false)

  async function download() {
    setBusy(true)
    try {
      const res = await fetch(`${BASE}/orgs/${encodeURIComponent(o.slug)}/challenges/${encodeURIComponent(target)}/export`, {
        headers: session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {},
      })
      if (!res.ok) throw new Error(String(res.status))
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `${target}-results.csv`
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Results downloaded', body: name })
      onClose()
    } catch {
      toast({ tone: 'error', title: 'Couldn’t download the results', body: 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Export results"
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={() => void download()} disabled={!target} busy={busy}>
          <Download size={17} /> Download CSV
        </Button>
      }
    >
      <div className="space-y-5">
        <Field label="Challenge">
          <Select label="Challenge" value={target} onChange={setTarget} options={list.map((c) => ({ value: c.id, label: c.title }))} />
        </Field>
        <p className="text-[15px] text-slate">One row per participant: rank, verified and missed days, progress, stake, penalty and payout.</p>
      </div>
    </Sheet>
  )
}
