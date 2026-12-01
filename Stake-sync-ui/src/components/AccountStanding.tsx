import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { api, ApiError } from '../lib/api'
import { useApiData } from '../lib/useApiData'
import { useToast } from '../toast/context'
import { Button } from './ui'

export interface Standing {
  status: 'active' | 'restricted' | 'suspended' | 'closed'
  reason: string | null
  appeal: { id: string; status: 'pending' | 'approved' | 'denied'; message: string; decision: string | null; at: string; decidedAt: string | null } | null
  canAppeal: boolean
  appealAgainAt: string | null
}

export function useStanding() {
  return useApiData<Standing>('/me/standing')
}

/** A strip under the header while the account is flagged, linking to the appeal page. */
export function FlaggedNotice() {
  const { data } = useStanding()
  if (data?.status !== 'restricted') return null
  return (
    <div className="bg-gold-soft text-gold-ink">
      <div className="mx-auto flex max-w-[120rem] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[15px] sm:px-6 lg:px-12 2xl:px-16">
        <p className="min-w-0 flex-1">
          <span className="font-semibold">Your account is flagged.</span> You can’t join new challenges until it’s reviewed.
        </p>
        <Link to="/appeal" className="font-semibold underline underline-offset-4">
          {data.appeal?.status === 'pending' ? 'See your appeal' : 'Why, and how to appeal'}
        </Link>
      </div>
    </div>
  )
}

/** Why the account was flagged, and the appeal form or where the appeal stands. */
export function AppealPage() {
  const toast = useToast()
  const { data, error, refresh, setData } = useStanding()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      setData(() => null)
      const next = await api<Standing>('/me/appeals', { method: 'POST', body: { message } })
      setData(() => next)
      setMessage('')
      toast({ title: 'Appeal sent', body: 'A person on our team will review it and let you know.', inbox: false })
    } catch (err) {
      refresh()
      toast({ tone: 'error', title: 'Appeal not sent', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  const appeal = data?.appeal
  const enough = message.trim().length >= 20

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold sm:text-4xl">Account review</h1>
      {error ? (
        <p className="mt-6 text-slate">{error}</p>
      ) : !data ? (
        <p className="mt-6 text-slate">Loading…</p>
      ) : data.status !== 'restricted' ? (
        <div className="mt-6 space-y-4 text-[17px]">
          <p>Your account isn’t flagged. Everything works as normal.</p>
          {appeal?.status === 'approved' && <p className="text-slate">Your last appeal was approved{appeal.decision ? `: “${appeal.decision}”` : ''}</p>}
          <Button to="/overview">Go to overview</Button>
        </div>
      ) : (
        <div className="mt-6 space-y-8 text-[17px]">
          <section>
            <h2 className="font-semibold">Why it was flagged</h2>
            <p className="mt-2">We flagged your account because {data.reason ?? 'of activity we need to check'}.</p>
            <p className="mt-2 text-slate">While it’s flagged, you can’t join new challenges. Your current stakes, payouts and credits aren’t affected.</p>
          </section>

          {appeal?.status === 'pending' ? (
            <section>
              <h2 className="font-semibold">Your appeal is with our team</h2>
              <p className="mt-2 text-slate">Sent {new Date(appeal.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}. We’ll notify you and email you when it's decided.</p>
              <p className="mt-3">“{appeal.message}”</p>
            </section>
          ) : (
            <>
              {appeal?.status === 'denied' && (
                <section>
                  <h2 className="font-semibold">Your last appeal was not approved</h2>
                  {appeal.decision && <p className="mt-2">“{appeal.decision}”</p>}
                </section>
              )}
              {data.canAppeal ? (
                <form onSubmit={submit}>
                  <label htmlFor="appeal" className="font-semibold">
                    Appeal
                  </label>
                  <p className="mt-1 text-slate">Tell us what happened. A person reads every appeal.</p>
                  <textarea
                    id="appeal"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    maxLength={2000}
                    rows={6}
                    className="mt-3 w-full rounded-2xl bg-surface p-4 text-base outline-none focus:ring-2 focus:ring-cobalt/40"
                    placeholder="For example: I was trying the app on two devices and didn’t change anything on purpose."
                  />
                  <div className="mt-3 flex items-center justify-between gap-4">
                    <span className="text-sm text-slate tabular">{message.trim().length < 20 ? `${20 - message.trim().length} more characters` : `${message.length} / 2000`}</span>
                    <Button type="submit" busy={busy} disabled={!enough}>
                      Send appeal
                    </Button>
                  </div>
                </form>
              ) : (
                data.appealAgainAt && (
                  <p className="text-slate">You can appeal again on {new Date(data.appealAgainAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.</p>
                )
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
