import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router'
import { useAuth } from '../auth/context'
import { POST_PLATFORMS, providerKey, type PostPlatform, type Provider } from '../data/types'
import { usePostComingSoon } from '../lib/comingSoon'
import { ComingSoonTag } from './ComingSoonTag'
import { api, ApiError } from '../lib/api'
import { cx } from '../lib/format'
import { startOAuth, type OAuthProvider } from '../lib/oauth'
import { inputClass } from '../lib/styles'
import { useFieldError, useToast } from '../toast/context'
import { HealthAppSheet } from './ProofSheets'
import { Sheet } from './Sheet'
import { Button, Field, ProviderMark } from './ui'

const scopes: Partial<Record<Provider, string[]>> = {
  GitHub: ['Your public profile and username', 'Commits, pull requests and releases on repositories you choose', 'Nothing private, and we can never push code'],
  WakaTime: ['Your coding time per day, by project and language', 'Only summaries: never your code or file contents', 'We can never change your WakaTime settings'],
}

/** Sites without OAuth: ownership is proven by a one-time code placed on the public profile. */
const codeSites: Partial<Record<Provider, { field: string; hint: string; where: string; open: (u: string) => string; openLabel: string; steps: string[]; why: string; find: string; example: string; keep?: string }>> = {
  LeetCode: {
    field: 'LeetCode username',
    why: 'Stake-Sync reads your public LeetCode submissions to check each day automatically. We never ask for your LeetCode password, and we can’t change anything on your account.',
    find: 'On LeetCode, click your picture in the top right. Your username is the grey text under your name, and the last part of your profile link: leetcode.com/u/your-username.',
    example: 'e.g. kingvic',
    keep: 'Keep “Recent AC Problems and Submission Details” turned On (Edit Profile, “Curate your profile”). If it’s off, we can’t see your solved problems and your days can’t be verified.',
    hint: 'From your profile link: leetcode.com/u/username',
    where: 'the ReadMe on your LeetCode profile',
    open: () => 'https://leetcode.com/profile/',
    openLabel: 'Open LeetCode’s Edit Profile page',
    steps: [
      'Copy the code above.',
      'Open LeetCode’s Edit Profile page with the link below (or click the green “Edit Profile” button under your name).',
      'Under “General”, click “ReadMe” (the last row).',
      'Paste the code anywhere in the ReadMe box and click “Save”. No ReadMe? Paste it at the end of your “Display Name” instead.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  Codeforces: {
    field: 'Codeforces handle',
    why: 'Stake-Sync reads your public Codeforces submissions to check each day automatically. We never ask for your Codeforces password.',
    find: 'Your handle is the name shown at the top right when you’re signed in to Codeforces, and the last part of codeforces.com/profile/your-handle.',
    example: 'e.g. tourist',
    hint: 'From your profile link: codeforces.com/profile/handle',
    where: 'your first name, last name or organisation on Codeforces (Settings → Social)',
    open: () => 'https://codeforces.com/settings/social',
    openLabel: 'Open Codeforces Settings → Social',
    steps: [
      'Copy the code above.',
      'On Codeforces, open Settings and choose the “Social” tab (or use the link below).',
      'Paste the code into the “Organization” field (or First name / Last name).',
      'Click “Save changes” at the bottom.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  YouTube: {
    field: 'YouTube handle',
    why: 'Stake-Sync reads your channel’s public uploads to check each day automatically. We never ask for your Google password and we can’t upload or change anything.',
    find: 'Your handle starts with @ and is under your channel name, like youtube.com/@yourname.',
    example: 'e.g. @yourname',
    hint: '',
    where: 'your YouTube channel description',
    open: () => 'https://studio.youtube.com/channel/editing/details',
    openLabel: 'Open YouTube Studio → Customization',
    steps: [
      'Copy the code above.',
      'In YouTube Studio, open Customization → Basic info (the link below).',
      'Paste the code at the start of “Description” and click “Publish”.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  Twitch: {
    field: 'Twitch username',
    why: 'Stake-Sync reads your public past broadcasts to check each day automatically. We never ask for your Twitch password.',
    find: 'Your username is in your channel link: twitch.tv/your-username.',
    example: 'e.g. yourname',
    keep: 'Turn on “Store past broadcasts” (Creator Dashboard → Settings → Stream). Without it, Twitch doesn’t keep your streams and your days can’t be verified.',
    hint: '',
    where: 'your Twitch bio',
    open: () => 'https://dashboard.twitch.tv/settings/channel',
    openLabel: 'Open Twitch profile settings',
    steps: ['Copy the code above.', 'Open Twitch Settings → Profile (the link below).', 'Paste the code into “Bio” and click “Save Changes”.', 'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.'],
  },
  Steam: {
    field: 'Steam profile link or ID',
    why: 'Stake-Sync reads your public achievements to check each day automatically. We never ask for your Steam password.',
    find: 'Open your Steam profile and copy its link, like steamcommunity.com/id/yourname or steamcommunity.com/profiles/7656…',
    example: 'e.g. steamcommunity.com/id/yourname',
    keep: 'Keep your profile and “Game details” Public (Edit Profile → Privacy Settings), or your achievements can’t be seen.',
    hint: '',
    where: 'the “Real name” field of your Steam profile',
    open: () => 'https://steamcommunity.com/my/edit/info',
    openLabel: 'Open Steam → Edit Profile',
    steps: [
      'Copy the code above.',
      'Open Steam → Edit Profile (the link below).',
      'Paste the code into “Real name” and click “Save”. Make sure your profile is Public.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  Duolingo: {
    field: 'Duolingo username',
    why: 'Stake-Sync reads your public Duolingo profile (streak and XP) to check each day automatically. We never ask for your Duolingo password.',
    find: 'Open your profile on Duolingo. Your username is under your name, and the last part of duolingo.com/profile/your-username.',
    example: 'e.g. luis',
    keep: 'Keep your Duolingo profile public, or we can’t see your streak and your days can’t be verified.',
    hint: 'From your profile link: duolingo.com/profile/username',
    where: 'your Duolingo bio',
    open: () => 'https://www.duolingo.com/settings/profile',
    openLabel: 'Open Duolingo’s profile settings',
    steps: [
      'Copy the code above.',
      'Open Duolingo’s profile settings in a browser (the link below). The bio can’t be edited in every version of the app.',
      'Paste the code into “Bio” and click “Save changes”.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  'Chess.com': {
    field: 'Chess.com username',
    why: 'Stake-Sync reads your public Chess.com games to check each day automatically. We never ask for your Chess.com password.',
    find: 'Your username is shown on your Chess.com profile, and is the last part of chess.com/member/your-username.',
    example: 'e.g. hikaru',
    hint: 'From your profile link: chess.com/member/username',
    where: 'your name or location on Chess.com (Settings → Profile)',
    open: () => 'https://www.chess.com/settings/profile',
    openLabel: 'Open Chess.com Settings → Profile',
    steps: [
      'Copy the code above.',
      'Open Chess.com Settings → Profile (the link below).',
      'Paste the code into “Location” (or the end of your last name).',
      'Click “Save”.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
  Lichess: {
    field: 'Lichess username',
    why: 'Stake-Sync reads your public Lichess games to check each day automatically. We never ask for your Lichess password.',
    find: 'Your username is shown at the top right on Lichess, and is the last part of lichess.org/@/your-username.',
    example: 'e.g. thibault',
    hint: 'From your profile link: lichess.org/@/username',
    where: 'your Lichess bio',
    open: () => 'https://lichess.org/account/profile',
    openLabel: 'Open Lichess’s Edit profile page',
    steps: [
      'Copy the code above.',
      'Open Lichess Preferences → Edit profile (the link below).',
      'Paste the code into “Biography” and click “Submit”.',
      'Come back here and tap “I’ve added the code”. Once you’re connected you can delete it.',
    ],
  },
}

type Site = NonNullable<(typeof codeSites)[Provider]>

/** Social accounts for post challenges: ownership is proven by a public post that contains the code. */
const postSites: Record<PostPlatform, Site & { label: string; compose: (code: string) => string }> = {
  x: {
    label: 'X',
    field: 'X username',
    why: 'Stake-Sync reads the public posts you share to check each day. We never ask for your X password and we can’t post for you.',
    find: 'Your username is the @name under your display name, and the part after x.com/ in your profile link.',
    example: 'e.g. ada_codes',
    hint: '',
    where: 'a public post on X',
    compose: (code) => `https://x.com/intent/post?text=${encodeURIComponent(`Joining a challenge on Stake-Sync ${code}`)}`,
    open: () => 'https://x.com/compose/post',
    openLabel: 'Write the post on X',
    steps: ['Tap “Write the post on X”. The code is already in it.', 'Post it publicly, then open the post and copy its link (Share → Copy link).', 'Paste the link below and tap “Check my post”. You can delete the post once you’re connected.'],
  },
  linkedin: {
    label: 'LinkedIn',
    field: 'LinkedIn profile name',
    why: 'Stake-Sync reads the public posts you share to check each day. We never ask for your LinkedIn password and we can’t post for you.',
    find: 'The part after linkedin.com/in/ in your profile link, for example linkedin.com/in/ada-lovelace.',
    example: 'e.g. ada-lovelace',
    hint: '',
    where: 'a public LinkedIn post',
    compose: (code) => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`Joining a challenge on Stake-Sync ${code}`)}`,
    open: () => 'https://www.linkedin.com/feed/',
    openLabel: 'Write the post on LinkedIn',
    steps: ['Tap “Write the post on LinkedIn” and include the code in the post.', 'Post it to “Anyone”, then open the post’s menu (…) and choose “Copy link to post”.', 'Paste the link below and tap “Check my post”. You can delete the post once you’re connected.'],
  },
  bluesky: {
    label: 'Bluesky',
    field: 'Bluesky handle',
    why: 'Stake-Sync reads the public posts you share to check each day. We never ask for your Bluesky password and we can’t post for you.',
    find: 'Your handle is under your name on your profile, like ada.bsky.social.',
    example: 'e.g. ada.bsky.social',
    hint: '',
    where: 'a Bluesky post',
    compose: (code) => `https://bsky.app/intent/compose?text=${encodeURIComponent(`Joining a challenge on Stake-Sync ${code}`)}`,
    open: () => 'https://bsky.app/',
    openLabel: 'Write the post on Bluesky',
    steps: ['Tap “Write the post on Bluesky”. The code is already in it.', 'Post it, then open the post and copy its link (Share → Copy link to post).', 'Paste the link below and tap “Check my post”. You can delete the post once you’re connected.'],
  },
  tiktok: {
    label: 'TikTok',
    field: 'TikTok username',
    why: 'Stake-Sync reads the public videos you share to check each day. We never ask for your TikTok password and we can’t post for you.',
    find: 'Your username is the @name on your profile, and the part after tiktok.com/@ in your profile link.',
    example: 'e.g. ada.codes',
    hint: '',
    where: 'the caption of a public TikTok video',
    compose: () => 'https://www.tiktok.com/upload',
    open: () => 'https://www.tiktok.com/upload',
    openLabel: 'Open TikTok upload',
    steps: ['Post a public video (it can be short) with the code in the caption.', 'Open the video, tap Share → Copy link.', 'Paste the link below and tap “Check my post”. You can delete the video once you’re connected.'],
  },
}

const oauthSlug: Partial<Record<Provider, OAuthProvider>> = { GitHub: 'github', WakaTime: 'wakatime' }

function proofSteps(site: Site) {
  return [
    `Enter your ${site.field}.`,
    'We give you a one-time code.',
    `Paste the code into ${site.where} and save.`,
    'Tap “I’ve added the code”. We check your public profile and connect the account once we find the code. You can delete it afterwards.',
  ]
}

/**
 * Connects a verification account. OAuth providers hand off to the provider's own consent page;
 * LeetCode, Codeforces, Duolingo, Chess.com and Lichess have no OAuth, so ownership is proven by a
 * short code on the profile.
 */
export function ConnectProviderSheet({
  provider,
  onClose,
  onConnected,
  reconnect,
}: {
  provider: Provider
  onClose: () => void
  onConnected: (provider: string) => void
  /** The account is linked but stopped working: say why we're asking again */
  reconnect?: boolean
}) {
  const toast = useToast()
  const { pathname } = useLocation()
  const { refreshUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [username, setUsername] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'platform' | 'username' | 'prove'>(provider === 'Post' ? 'platform' : 'username')
  const [platform, setPlatform] = useState<PostPlatform | null>(null)
  const [postUrl, setPostUrl] = useState('')
  const [error, setError] = useFieldError()
  const { session } = useAuth()
  const postSoon = usePostComingSoon()

  if (provider === 'Health') return <HealthAppSheet onClose={onClose} />
  if (provider === 'Todoist') return <TodoistSheet onClose={onClose} onConnected={onConnected} />

  const social = platform ? postSites[platform] : null
  const site = social ?? codeSites[provider] ?? codeSites.LeetCode!
  const slug = platform ?? providerKey(provider)
  const name = social?.label ?? provider

  function done() {
    toast({ title: `${name} connected`, body: social ? 'Posts you share from it can now count for your challenges.' : 'Challenges that use it will now verify automatically.' })
    onConnected(name)
    void refreshUser().catch(() => {})
    onClose()
  }

  // Off to the provider's consent page; /auth/callback/:provider brings them back here.
  async function oauth() {
    setBusy(true)
    setError('')
    const to = oauthSlug[provider]
    if (!to) {
      setBusy(false)
      return setError(`${provider} can’t be connected yet.`)
    }
    try {
      await startOAuth(to, 'connect', { redirect: pathname })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `We couldn’t reach ${provider}. Please try again.`)
      setBusy(false)
    }
  }

  async function checkProfile(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (step === 'username') {
      if (!/^[@\w.%:/-]{2,100}$/.test(username)) return setError(`Enter your ${site.field}, as it appears in your profile link.`)
      setError('')
      setBusy(true)
      try {
        const r = await api<{ code: string }>(`/me/connections/${slug}/code`, { method: 'POST', body: { username: username.replace(/^@/, '') } })
        setCode(r.code)
        setStep('prove')
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'We couldn’t get a code. Please try again.')
      } finally {
        setBusy(false)
      }
      return
    }
    if (social && !/^https?:\/\//.test(postUrl.trim())) return setError('Paste the link to your post, starting with https://')
    setError('')
    setBusy(true)
    try {
      await api(`/me/connections/${slug}/verify`, { method: 'POST', body: social ? { url: postUrl.trim() } : {} })
      done()
    } catch (err) {
      // An expired code can't be checked again, so start over with a fresh one.
      if (err instanceof ApiError && err.code === 'code_expired') setStep('username')
      setError(err instanceof ApiError ? err.message : 'We couldn’t check your profile. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet title={step === 'platform' ? 'Where do you post?' : `${reconnect ? 'Reconnect' : 'Connect'} ${name}`} onClose={onClose} width={460}>
      {reconnect && (
        <p className="mb-5 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">
          We can’t check your challenge days until {name} is connected again. Once it is, we check every past day that was waiting on it. Days we can’t check within 24 hours count as missed.
        </p>
      )}
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-ground">
          <ProviderMark provider={provider} size={24} />
        </span>
        <p className="text-[15px] text-slate">
          {step === 'platform' ? 'Connect the account you’ll post from. You can add more later.' : `Each ${name} account can be linked to only one Stake-Sync profile.`}
        </p>
      </div>

      {step === 'platform' ? (
        <ul className="mt-6 space-y-2">
          {POST_PLATFORMS.map((p) => {
            const on = session?.connected?.includes(p.label)
            const soon = !on && postSoon(p.key)
            return (
              <li key={p.key}>
                <button
                  type="button"
                  disabled={on || soon}
                  onClick={() => {
                    setPlatform(p.key)
                    setStep('username')
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3.5 text-left ring-1 ring-line transition-shadow hover:ring-slate/40 active:scale-[0.99] disabled:hover:ring-line"
                >
                  <span className="font-semibold">{p.label}</span>
                  {on ? <ConnectedBadge /> : soon ? <ComingSoonTag /> : <span className="text-sm font-semibold text-cobalt">Connect</span>}
                </button>
              </li>
            )
          })}
        </ul>
      ) : scopes[provider] ? (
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
          <Button className="mt-6 w-full" busy={busy} onClick={() => void oauth()}>
            {busy ? `Opening ${provider}` : `Continue to ${provider}`}
          </Button>
          <p className="mt-3 text-center text-xs text-slate">You’ll approve this on {provider}’s own page, then come straight back.</p>
        </>
      ) : (
        <form onSubmit={checkProfile} className="mt-6">
          {step === 'username' ? (
            <>
              <p className="rounded-2xl bg-ground p-4 text-[15px] text-slate">{site.why}</p>
              <h3 className="mt-5 font-sans text-sm font-semibold">How connecting works</h3>
              <ol className="mt-2 mb-5 list-decimal space-y-1.5 pl-5 text-[15px] text-slate marker:font-semibold marker:text-ink">
                {proofSteps(site).map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <Field label={site.field} hint={site.find}>
                <input
                  placeholder={site.example}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.trim())}
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-invalid={error}
                  className={cx(inputClass, error && 'ring-miss')}
                />
              </Field>
            </>
          ) : (
            <div>
              <p className="text-[15px]">
                To prove <span className="font-semibold">{username}</span> is yours, add this code to {site.where}. You can remove it after we
                check.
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
              <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-[15px] text-slate marker:font-semibold marker:text-ink">
                {site.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              <a href={social ? social.compose(code) : site.open(username)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-cobalt hover:underline">
                {site.openLabel} ↗
              </a>
              {social && (
                <div className="mt-5">
                  <Field label="Link to your post">
                    <input
                      type="url"
                      inputMode="url"
                      value={postUrl}
                      onChange={(e) => setPostUrl(e.target.value)}
                      placeholder={`https://${platform === 'x' ? 'x.com/you/status/…' : platform === 'linkedin' ? 'www.linkedin.com/posts/…' : platform === 'bluesky' ? 'bsky.app/profile/you/post/…' : 'www.tiktok.com/@you/video/…'}`}
                      aria-invalid={error}
                      className={cx(inputClass, error && 'ring-miss')}
                    />
                  </Field>
                </div>
              )}
              {site.keep && <p className="mt-4 rounded-2xl bg-gold-soft p-3 text-sm text-gold-ink">{site.keep}</p>}
              <p className="mt-3 text-sm text-slate">The code works for 30 minutes. If {name} hasn’t updated yet when you check, wait a minute and tap the button again.</p>
            </div>
          )}
          <Button type="submit" className="mt-6 w-full" busy={busy}>
            {step === 'username' ? (busy ? 'Getting your code' : 'Continue') : social ? (busy ? 'Checking your post' : 'Check my post') : busy ? 'Checking your profile' : 'I’ve added the code'}
          </Button>
          {step === 'prove' && (
            <button
              type="button"
              onClick={() => {
                setError('')
                setStep('username')
              }}
              className="mt-3 w-full text-center text-sm font-semibold text-slate hover:text-ink">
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

/** Todoist: paste a personal API token. Reading the profile with it proves it's yours. */
function TodoistSheet({ onClose, onConnected }: { onClose: () => void; onConnected: (provider: string) => void }) {
  const toast = useToast()
  const { refreshUser } = useAuth()
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useFieldError()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!/^[a-f0-9]{40}$/i.test(token.trim())) return setError('That doesn’t look like a Todoist API token. It’s 40 letters and numbers.')
    setError('')
    setBusy(true)
    try {
      await api('/me/connections/todoist/token', { method: 'POST', body: { token: token.trim() } })
      toast({ title: 'Todoist connected', body: 'Challenges that use it will now verify automatically.' })
      onConnected('Todoist')
      void refreshUser().catch(() => {})
      onClose()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'We couldn’t reach Todoist. Please try again.')
      setBusy(false)
    }
  }

  return (
    <Sheet title="Connect Todoist" onClose={onClose} width={460}>
      <div className="flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-2xl bg-ground">
          <ProviderMark provider="Todoist" size={24} />
        </span>
        <p className="text-[15px] text-slate">Each Todoist account can be linked to only one Stake-Sync profile.</p>
      </div>
      <form onSubmit={submit} className="mt-6">
        <p className="rounded-2xl bg-ground p-4 text-[15px] text-slate">
          Stake-Sync reads which tasks you completed each day. The token is stored encrypted, and you can revoke it in Todoist at any time.
        </p>
        <ol className="mt-5 mb-5 list-decimal space-y-1.5 pl-5 text-[15px] text-slate marker:font-semibold marker:text-ink">
          <li>In Todoist, open Settings → Integrations → Developer.</li>
          <li>Copy your API token.</li>
          <li>Paste it below.</li>
        </ol>
        <a href="https://app.todoist.com/app/settings/integrations/developer" target="_blank" rel="noreferrer" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-cobalt hover:underline">
          Open Todoist → Developer ↗
        </a>
        <Field label="API token">
          <input
            value={token}
            onChange={(e) => setToken(e.target.value.trim())}
            autoCapitalize="off"
            autoComplete="off"
            spellCheck={false}
            placeholder="0123456789abcdef…"
            aria-invalid={error}
            className={cx(inputClass, 'font-mono', error && 'ring-miss')}
          />
        </Field>
        <Button type="submit" className="mt-6 w-full" busy={busy}>
          {busy ? 'Checking with Todoist' : 'Connect Todoist'}
        </Button>
      </form>
    </Sheet>
  )
}
