import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Provider } from '../data/types'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { HealthAppSheet } from './ProofSheets'
import { Sheet } from './Sheet'
import { Button, Field, ProviderMark } from './ui'

const scopes: Partial<Record<Provider, string[]>> = {
  GitHub: ['Your public profile and username', 'Commits, pull requests and releases on repositories you choose', 'Nothing private, and we can never push code'],
  Strava: ['Your activities: distance, duration and GPS data', 'Only activities recorded after you connect', 'We can never post or edit activities'],
}

function verificationCode() {
  return `SS-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

/**
 * Connects a verification account. OAuth providers hand off to the provider's own consent page;
 * LeetCode has no OAuth, so ownership is proven by a short code placed in the profile bio.
 */
export function ConnectProviderSheet({ provider, onClose, onConnected }: { provider: Provider; onClose: () => void; onConnected: (provider: Provider) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [code] = useState(verificationCode)
  const [step, setStep] = useState<'username' | 'prove'>('username')
  const [error, setError] = useState('')

  if (provider === 'Health') return <HealthAppSheet onClose={onClose} />

  function done() {
    toast({ title: `${provider} connected`, body: 'Challenges that use it will now verify automatically.' })
    onConnected(provider)
    onClose()
  }

  // In production this is a redirect to the provider's consent page and back to /connect/callback.
  function oauth() {
    setBusy(true)
    window.setTimeout(done, 1200)
  }

  function checkLeetCode(e: FormEvent) {
    e.preventDefault()
    if (step === 'username') {
      if (!/^[A-Za-z0-9_-]{3,30}$/.test(username)) return setError('Enter your LeetCode username, as it appears in your profile link.')
      setError('')
      return setStep('prove')
    }
    setBusy(true)
    window.setTimeout(done, 1200)
  }

  return (
    <Sheet title={`Connect ${provider}`} onClose={onClose} width={460}>
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-ground">
          <ProviderMark provider={provider} size={24} />
        </span>
        <p className="text-[15px] text-slate">Each {provider} account can be linked to only one Stake-Sync profile.</p>
      </div>

      {scopes[provider] ? (
        <>
          <h3 className="mt-6 font-sans text-sm font-semibold">Stake-Sync will be able to see</h3>
          <ul className="mt-2 space-y-2">
            {scopes[provider]!.map((s) => (
              <li key={s} className="flex items-start gap-2.5 text-[15px]">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-calm" />
                {s}
              </li>
            ))}
          </ul>
          <Button className="mt-6 w-full" busy={busy} onClick={oauth}>
            {busy ? `Opening ${provider}` : `Continue to ${provider}`}
          </Button>
          <p className="mt-3 text-center text-xs text-slate">You’ll approve this on {provider}’s own page, then come straight back.</p>
        </>
      ) : (
        <form onSubmit={checkLeetCode} className="mt-6">
          {step === 'username' ? (
            <Field label="LeetCode username" hint="From your profile link: leetcode.com/u/username">
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value.trim())}
                autoCapitalize="off"
                spellCheck={false}
                aria-invalid={!!error}
                className={cx(inputClass, error && 'ring-miss')}
              />
              {error && <span className="mt-1.5 block text-sm text-miss">{error}</span>}
            </Field>
          ) : (
            <div>
              <p className="text-[15px]">
                To prove <span className="font-semibold">{username}</span> is yours, add this code to the “Summary” on your LeetCode profile. You can
                remove it after we check.
              </p>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-ground p-2 pl-4">
                <span className="font-display text-xl font-bold tracking-wider">{code}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard?.writeText(code)
                    toast({ title: 'Code copied', inbox: false })
                  }}
                >
                  <Copy size={15} /> Copy
                </Button>
              </div>
              <a href={`https://leetcode.com/u/${username}/`} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-cobalt hover:underline">
                Open my LeetCode profile
              </a>
            </div>
          )}
          <Button type="submit" className="mt-6 w-full" busy={busy}>
            {step === 'username' ? 'Continue' : busy ? 'Checking your profile' : 'I’ve added the code'}
          </Button>
          {step === 'prove' && (
            <button type="button" onClick={() => setStep('username')} className="mt-3 w-full text-center text-sm font-semibold text-slate hover:text-ink">
              Use a different username
            </button>
          )}
        </form>
      )}
    </Sheet>
  )
}

export function ConnectedBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-calm">
      <Check size={16} strokeWidth={3} /> Connected
    </span>
  )
}
