import { Infinity as NoLimit, Lock, Minus, Plus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Challenge } from '../data/types'
import { api, ApiError } from '../lib/api'
import { cx, daysUntil, shortDate } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button, Toggle } from './ui'

const SUMMARY_MAX = 160
const MAX_SPOTS = 100_000
const QUICK_ADD = [5, 10, 25, 50]

/**
 * What a host can still change once people have joined: the short description, the group chat
 * and, while joining is open, more spots. Everything people agreed to stays locked.
 */
export function EditChallengeSheet({ c, onClose, onSaved }: { c: Challenge; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [summary, setSummary] = useState(c.summary ?? '')
  const [chat, setChat] = useState(c.chatEnabled !== false)
  // null means no limit.
  const [limit, setLimit] = useState<number | null>(c.limit ?? null)
  const [saving, setSaving] = useState(false)

  const current = c.limit ?? null
  const joinOpen = (c.status === 'open' || c.status === 'live') && daysUntil(`${c.joinBy}T23:59:00`) >= 0
  const spotsLock =
    c.format === 'duel'
      ? 'A 1-on-1 is always two people.'
      : c.escrow
        ? 'The escrow holds this challenge’s spot limit, so it can’t change.'
        : !joinOpen
          ? `Joining closed on ${shortDate(c.joinBy)}, so spots can’t change.`
          : current === null
            ? 'Anyone can join. There’s no limit to raise.'
            : null

  const trimmed = summary.trim()
  const summaryChanged = trimmed !== (c.summary ?? '').trim()
  const chatChanged = chat !== (c.chatEnabled !== false)
  const limitChanged = limit !== current
  const tooLong = summary.length > SUMMARY_MAX
  const valid = trimmed.length > 0 && !tooLong
  const dirty = summaryChanged || chatChanged || limitChanged

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!valid || !dirty) return
    setSaving(true)
    try {
      await api(`/challenges/${encodeURIComponent(c.id)}`, {
        method: 'PATCH',
        body: {
          ...(summaryChanged ? { summary: trimmed } : {}),
          ...(chatChanged ? { chat } : {}),
          ...(limitChanged ? { limit } : {}),
        },
      })
      const added = limitChanged ? (limit === null ? 'Anyone can join now, with no limit.' : `${limit - (current ?? 0)} more ${limit - (current ?? 0) === 1 ? 'spot is' : 'spots are'} open.`) : null
      toast({ title: 'Challenge updated', body: added ?? 'Your changes are live.', inbox: false })
      onSaved()
      onClose()
    } catch (err) {
      toast({ tone: 'error', title: 'Changes not saved', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      title="Edit challenge"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-challenge" className="flex-1" disabled={!valid || !dirty} busy={saving}>
            Save changes
          </Button>
        </div>
      }
    >
      <form id="edit-challenge" onSubmit={save} className="space-y-7">
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor="edit-summary" className="text-sm font-semibold">
              Short description
            </label>
            <span className={cx('text-xs tabular', tooLong ? 'font-semibold text-miss' : 'text-slate')}>
              {summary.length}/{SUMMARY_MAX}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate">Shown under the title and in shared links.</p>
          <textarea
            id="edit-summary"
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            aria-invalid={tooLong || trimmed.length === 0}
            className={cx(inputClass, 'mt-2 resize-none')}
          />
        </div>

        <Spots c={c} current={current} limit={limit} setLimit={setLimit} lock={spotsLock} />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">Group chat</p>
            <p className="mt-0.5 text-sm text-slate">{chat ? 'Members can message each other.' : 'Hidden from members. Messages are kept.'}</p>
          </div>
          <Toggle checked={chat} onChange={setChat} label="Group chat" />
        </div>

        <div className="flex gap-3 rounded-2xl bg-ground p-4 text-sm text-slate">
          <Lock size={16} className="mt-0.5 shrink-0" />
          <p>
            People joined under these rules, so the goal, dates, stake and checks stay locked for everyone, you included. Change the banner from the challenge page.
          </p>
        </div>
      </form>
    </Sheet>
  )
}

function Spots({
  c,
  current,
  limit,
  setLimit,
  lock,
}: {
  c: Challenge
  current: number | null
  limit: number | null
  setLimit: (v: number | null) => void
  lock: string | null
}) {
  const taken = c.participants
  const floor = current ?? 2
  const shown = limit ?? current
  const added = limit !== null && current !== null ? limit - current : 0
  const fill = shown ? Math.min(100, (taken / shown) * 100) : 0
  const newPart = shown && current ? Math.max(0, ((shown - current) / shown) * 100) : 0

  function set(v: number) {
    if (!Number.isFinite(v)) return
    setLimit(Math.min(MAX_SPOTS, Math.max(floor, Math.round(v))))
  }

  return (
    <fieldset disabled={Boolean(lock)}>
      <div className="flex items-baseline justify-between gap-3">
        <legend className="text-sm font-semibold">Spots</legend>
        <span className="inline-flex items-center gap-1.5 text-sm text-slate tabular">
          <Users size={14} />
          {taken.toLocaleString('en-US')} joined
        </span>
      </div>
      <p className="mt-0.5 text-sm text-slate">{lock ?? 'Open more room for people to join. Spots can only go up, so nobody loses a place.'}</p>

      {!lock && (
        <>
          <div className="mt-4 flex items-center gap-3">
            <button
              type="button"
              onClick={() => set((limit ?? floor) - 1)}
              disabled={limit === null || limit <= floor}
              aria-label="One fewer spot"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line transition-colors hover:ring-slate disabled:opacity-40"
            >
              <Minus size={18} />
            </button>
            <div className="min-w-0 flex-1 text-center">
              {limit === null ? (
                <p className="flex h-14 items-center justify-center gap-2 text-2xl font-bold">
                  <NoLimit size={24} /> No limit
                </p>
              ) : (
                <input
                  type="number"
                  inputMode="numeric"
                  min={floor}
                  max={MAX_SPOTS}
                  value={limit}
                  onChange={(e) => set(Number(e.target.value))}
                  aria-label="Number of spots"
                  className="h-14 w-full bg-transparent text-center text-4xl font-bold tabular outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                />
              )}
              <p className={cx('text-sm tabular', added > 0 ? 'font-semibold text-calm' : 'text-slate')}>
                {limit === null ? 'Anyone can join' : added > 0 ? `+${added.toLocaleString('en-US')} new` : `${(limit - taken).toLocaleString('en-US')} open now`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => set((limit ?? floor) + 1)}
              disabled={limit === null || limit >= MAX_SPOTS}
              aria-label="One more spot"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line transition-colors hover:ring-slate disabled:opacity-40"
            >
              <Plus size={18} />
            </button>
          </div>

          {shown !== null && (
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-ground" aria-hidden>
              <div className="flex h-full">
                <div className="h-full bg-cobalt transition-[width] duration-300" style={{ width: `${fill}%` }} />
                <div className="h-full flex-1" />
                <div className="h-full bg-calm/70 transition-[width] duration-300" style={{ width: `${newPart}%` }} />
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_ADD.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set((limit ?? floor) + n)}
                className="h-9 rounded-full bg-surface px-3.5 text-sm font-semibold ring-1 ring-line transition-colors hover:ring-slate"
              >
                +{n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setLimit(null)}
              aria-pressed={limit === null}
              className={cx(
                'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold ring-1 transition-colors',
                limit === null ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate',
              )}
            >
              <NoLimit size={15} /> No limit
            </button>
            {limit !== current && (
              <button type="button" onClick={() => setLimit(current)} className="h-9 px-2 text-sm font-semibold text-slate hover:text-ink">
                Reset
              </button>
            )}
          </div>
        </>
      )}
    </fieldset>
  )
}
