import { Gift } from 'lucide-react'
import { useState } from 'react'
import type { Challenge } from '../data/types'
import { api, ApiError } from '../lib/api'
import { creditsToUsd, cr, cx, plural, usdToCredits } from '../lib/format'
import { FEES } from '../lib/fees'
import { inputClass } from '../lib/styles'
import { canManage, useMyOrgs } from '../lib/useMyOrgs'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { BuyCreditsSheet } from './BuyCreditsSheet'
import { Select } from './Select'
import { Sheet } from './Sheet'
import { Button } from './ui'

/** Only bought-credit group challenges that haven't ended can take sponsorship. */
export const sponsorable = (c: Challenge) =>
  c.currency === 'credits' && c.creditPool === 'bought' && c.format !== 'duel' && (c.status === 'open' || c.status === 'live')

/**
 * "Add to the reward pool": anyone can sponsor a bought-credit challenge from their bought credits
 * until it ends. Organizations pay their fee on top. Finishers split the pool equally; if nobody
 * finishes it comes back to each sponsor.
 */
export function SponsorCard({ c, onSponsored }: { c: Challenge; onSponsored: () => void }) {
  const [open, setOpen] = useState(false)
  if (!sponsorable(c)) return null
  return (
    <div className="mt-4 rounded-3xl bg-surface p-5 ring-1 ring-line">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold-ink">
          <Gift size={18} />
        </span>
        <div className="min-w-0">
          <div className="font-semibold">Sponsor pool</div>
          <div className="font-display text-2xl font-semibold text-gold-ink tabular">{c.sponsorPool > 0 ? plural(c.sponsorPool, 'credit') : 'Empty'}</div>
          <p className="mt-1 text-sm text-slate">Split equally between everyone who finishes, as bought credits they can withdraw.</p>
        </div>
      </div>
      <Button variant="secondary" className="mt-4 w-full" onClick={() => setOpen(true)}>
        Add to the pool
      </Button>
      {open && (
        <SponsorSheet
          c={c}
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false)
            onSponsored()
          }}
        />
      )}
    </div>
  )
}

function SponsorSheet({ c, onClose, onDone }: { c: Challenge; onClose: () => void; onDone: () => void }) {
  const ledger = useLedger()
  const toast = useToast()
  const orgs = useMyOrgs().filter((o) => canManage(o.role) && o.verification === 'verified')
  const [amount, setAmount] = useState(0)
  const [as, setAs] = useState('me')
  const [busy, setBusy] = useState(false)
  const [buying, setBuying] = useState(false)
  // The box is in credits. The server takes whole dollars (10 credits each), so the money is in dollars.
  const usd = creditsToUsd(amount)
  const wholeDollars = amount % 10 === 0
  const fee = as === 'me' ? 0 : Math.floor(usd * FEES.orgSponsorPct) / 100
  const total = usd + fee
  const short = total > ledger.creditsBought

  async function send() {
    setBusy(true)
    try {
      await api(`/payments/sponsor/${encodeURIComponent(c.id)}`, { method: 'POST', body: { amount: usd, ...(as === 'me' ? {} : { org: as }) } })
      ledger.spendCredits(total, 'bought')
      ledger.refresh()
      toast({ title: 'Thank you for sponsoring', body: `${plural(amount, 'credit')} added to the pool for ${c.title}.` })
      onDone()
    } catch (e) {
      toast({ tone: 'error', title: 'That didn’t go through', body: e instanceof ApiError ? e.message : 'Nothing was taken. Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Add to the sponsor pool"
      onClose={onClose}
      footer={
        <Button className="w-full" busy={busy} disabled={amount < 10 || !wholeDollars || short} onClick={() => void send()}>
          {amount < 10 ? 'Enter an amount' : !wholeDollars ? 'Sponsor in multiples of 10 credits' : `Sponsor ${plural(usdToCredits(total), 'bought credit')}`}
        </Button>
      }
    >
      <p className="text-[15px] text-slate">
        Paid from your bought credits. Everyone who finishes {c.title} splits the pool equally. If nobody finishes, it comes back to you; if the challenge is cancelled,
        so does any organization fee.
      </p>
      {orgs.length > 0 && (
        <div className="mt-5">
          <Select
            label="Sponsor as"
            value={as}
            onChange={setAs}
            options={[{ value: 'me', label: 'Just me' }, ...orgs.map((o) => ({ value: o.slug, label: o.name, hint: `${FEES.orgSponsorPct}% organization fee on top` }))]}
          />
        </div>
      )}
      <label className="mt-5 block">
        <span className="text-sm font-semibold">Amount</span>
        <div className="relative mt-2">
          <input
            inputMode="numeric"
            autoFocus
            value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)}
            placeholder="0"
            aria-invalid={short}
            className={cx(inputClass, 'pr-24 font-display text-lg font-semibold tabular', short && 'ring-miss')}
          />
          <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-slate">credits</span>
        </div>
      </label>
      <dl className="mt-4 space-y-2 text-[15px]">
        {fee > 0 && (
          <div className="flex justify-between">
            <dt className="text-slate">Organization fee ({FEES.orgSponsorPct}%)</dt>
            <dd className="tabular">{cr(fee)}</dd>
          </div>
        )}
        <div className="flex justify-between">
          <dt className="text-slate">Your bought credits</dt>
          <dd className="font-semibold tabular">{cr(ledger.creditsBought)}</dd>
        </div>
      </dl>
      {short && (
        <p className="mt-3 text-sm text-miss">
          That’s more than your bought credits.{' '}
          <button type="button" onClick={() => setBuying(true)} className="font-semibold underline">
            Buy credits
          </button>{' '}
          or lower the amount. Welcome credits can’t sponsor.
        </p>
      )}
      {buying && <BuyCreditsSheet onClose={() => setBuying(false)} />}
    </Sheet>
  )
}
