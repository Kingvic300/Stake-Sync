import { Check, CloudOff, X } from 'lucide-react'
import { useRef } from 'react'
import { CtaBand, SectionHead } from '../../components/marketing'
import { Button, ProviderMark, ProofChip } from '../../components/ui'
import type { ProofState, Provider } from '../../data/types'
import { cx } from '../../lib/format'
import { buttonClass } from '../../lib/styles'
import { useReveal } from '../../lib/useReveal'
import { ComingSoonTag } from '../../components/ComingSoonTag'
import { useComingSoon } from '../../lib/comingSoon'
import { CHECK_GROUPS, checkFor } from '../../data/checks'

const titles: Record<Provider, string> = {
  GitHub: 'GitHub',
  Solana: 'Solana',
  LeetCode: 'LeetCode',
  Codeforces: 'Codeforces',
  WakaTime: 'WakaTime',
  Duolingo: 'Duolingo',
  'Chess.com': 'Chess.com',
  Lichess: 'Lichess',
  Post: 'Public posts',
  Friends: 'Friend check',
  'Check-in': 'Location check-in',
  YouTube: 'YouTube',
  Twitch: 'Twitch',
  Steam: 'Steam',
  Todoist: 'Todoist',
  Camera: 'Phone camera',
  Health: 'Phone health data',
  Photo: 'Photo proof',
  Reading: 'Reading',
}

/** One real-looking day, checked: what got through and why the rest didn't. */
const sampleDay: { sha: string; message: string; diff: string; counts: boolean; why: string }[] = [
  { sha: 'a3f9c1e', message: 'Add a rate limiter to the login route', diff: '+142 −8', counts: true, why: 'Counts' },
  { sha: '7be2101', message: 'Fix spacing', diff: '+3 −3', counts: false, why: 'Formatting only' },
  { sha: '19d0c44', message: 'Initial commit', diff: 'dated 2 Mar', counts: false, why: 'Backdated' },
  { sha: 'c51e8a2', message: 'Write tests for the limiter', diff: '+96 −0', counts: true, why: 'Counts' },
]

const slug = (p: Provider) => `check-${p.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

const outage: { time: string; state: ProofState; text: string }[] = [
  { time: '8:55 pm', state: 'pending', text: 'Daily check starts for day 16' },
  { time: '8:55 pm', state: 'unavailable', text: 'GitHub API not responding. Day 16 is not counted against you.' },
  { time: '9:40 pm', state: 'unavailable', text: 'Retry 3 of 12. Still down. Outage flagged across all GitHub challenges.' },
  { time: '11:10 pm', state: 'verified', text: 'GitHub is back. 3 commits found from earlier today. Day 16 verified.' },
]

export function Verification() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)
  const comingSoon = useComingSoon()

  return (
    <div ref={root}>
      <section className="mx-auto grid max-w-[120rem] grid-cols-[minmax(0,1fr)] gap-12 px-4 pt-14 pb-20 sm:px-6 md:pt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:px-12 2xl:px-16">
        <div>
          <h1 className="text-[clamp(2.6rem,6.4vw,4.75rem)] leading-[0.98] font-extrabold tracking-[-0.035em]">Proof, not promises</h1>
          <p className="mt-6 max-w-xl text-lg text-slate sm:text-xl">
            Stake-Sync reads your progress from the tools you already use, or counts it with your phone. Only real work
            counts, and someone else’s outage never counts against you. Photos are the last resort, and always reviewed.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button to="/signup" size="lg">
              Get started
            </Button>
            {/* A same-page anchor, so a plain link: the router doesn't scroll to hashes. */}
            <a href="#checks" className={buttonClass('secondary', 'lg')}>
              See every check
            </a>
          </div>
        </div>

        <figure className="rounded-3xl bg-surface ring-1 ring-line/70">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <ProviderMark provider="GitHub" size={22} />
              <div>
                <div className="font-semibold">30 Days of Code, day 16</div>
                <div className="text-sm text-slate">Needs one commit that changes 5 or more lines</div>
              </div>
            </div>
            <ProofChip state="verified" />
          </div>
          <ul className="divide-y divide-line">
            {sampleDay.map((c) => (
              <li key={c.sha} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3.5 sm:px-6">
                {c.counts ? <Check size={17} strokeWidth={3} className="text-calm" aria-hidden /> : <X size={17} strokeWidth={3} className="text-miss" aria-hidden />}
                <span className={cx('min-w-0 text-[15px] sm:truncate', !c.counts && 'text-slate line-through decoration-miss/40')}>{c.message}</span>
                <span className={cx('text-sm font-semibold', c.counts ? 'text-calm' : 'text-miss')}>{c.why}</span>
                <span />
                <span className="font-mono text-xs text-slate">
                  {c.sha} <span className="tabular">{c.diff}</span>
                </span>
              </li>
            ))}
          </ul>
          <figcaption className="border-t border-line px-5 py-4 text-sm text-slate sm:px-6">
            Two commits counted, two skipped. The day is verified, and the skipped ones are listed so you can see why.
          </figcaption>
        </figure>
      </section>

      <section id="checks" className="scroll-mt-20 border-y border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
          <SectionHead
            title="What each check counts"
            intro="Every challenge says which checks it uses. Raw counts are easy to game, so each check looks for real work and lists what it refuses."
          />
          <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[14rem_minmax(0,1fr)] xl:gap-20">
            <nav aria-label="Checks" className="hidden lg:block">
              <ul className="sticky top-24 space-y-6">
                {CHECK_GROUPS.map((g) => (
                  <li key={g.id}>
                    <a href={`#group-${g.id}`} className="text-sm font-semibold text-slate hover:text-ink">
                      {g.title}
                    </a>
                    <ul className="mt-2 space-y-1">
                      {g.providers.map((p) => (
                        <li key={p}>
                          <a href={`#${slug(p)}`} className="flex items-center gap-2.5 rounded-lg py-1 text-[15px] hover:text-cobalt">
                            <ProviderMark provider={p} size={15} />
                            {titles[p]}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Kinds of check" className="-mx-4 -mb-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
              {CHECK_GROUPS.map((g) => (
                <a key={g.id} href={`#group-${g.id}`} className="inline-flex h-10 shrink-0 items-center rounded-full bg-ground px-4 text-sm font-semibold ring-1 ring-line ring-inset">
                  {g.title}
                </a>
              ))}
            </nav>
            <div className="min-w-0 space-y-16">
              {CHECK_GROUPS.map((g) => (
                <section key={g.id} id={`group-${g.id}`} aria-labelledby={`group-${g.id}-title`} className="scroll-mt-24">
                  <h3 id={`group-${g.id}-title`} className="text-2xl font-bold">
                    {g.title}
                  </h3>
                  <p className="mt-1 text-slate">{g.blurb}</p>
                  <div className="mt-5 divide-y divide-line border-y border-line">
                    {g.providers.map((p) => {
                      const a = checkFor(p)
                      if (!a) return null
                      return (
                        <article key={p} id={slug(p)} className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_minmax(0,1fr)]">
                          <div className="md:col-span-2 xl:col-span-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <ProviderMark provider={p} size={22} />
                              <h4 className="font-sans text-lg font-semibold">{titles[p]}</h4>
                              {comingSoon(p) && <ComingSoonTag />}
                            </div>
                            <p className="mt-2 text-sm text-slate">{a.example}</p>
                          </div>
                          <div>
                            <h5 className="font-sans text-sm font-semibold text-calm">Counts</h5>
                            <ul className="mt-2.5 space-y-2 text-[15px]">
                              {a.counts.map((c) => (
                                <li key={c} className="flex items-start gap-2.5">
                                  <Check size={16} strokeWidth={3} className="mt-1 shrink-0 text-calm" aria-hidden />
                                  {c}
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <h5 className="font-sans text-sm font-semibold text-miss">Doesn’t count</h5>
                            <ul className="mt-2.5 space-y-2 text-[15px] text-slate">
                              {a.ignored.map((c) => (
                                <li key={c} className="flex items-start gap-2.5">
                                  <X size={16} strokeWidth={3} className="mt-1 shrink-0 text-miss" aria-hidden />
                                  <span className="line-through decoration-miss/40 decoration-1">{c}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div>
            <SectionHead
              title="Five states, not pass or fail"
              intro="A result is only “missed” when there’s reliable evidence. Everything in between is handled separately, so a technical problem never becomes your problem."
            />
            <ul data-reveal-group className="mt-8 space-y-4">
              {(
                [
                  ['verified', 'The requirement was proven.'],
                  ['failed', 'Reliable evidence shows it wasn’t done.'],
                  ['pending', 'The check hasn’t finished yet.'],
                  ['unavailable', 'The provider was down. Not counted, and retried.'],
                  ['disputed', 'You contested the result. Money stays locked until it’s settled.'],
                ] as const
              ).map(([s, t]) => (
                <li key={s} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4">
                  <span className="w-56 shrink-0">
                    <ProofChip state={s} />
                  </span>
                  <span className="text-[15px] text-slate">{t}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-ink p-6 text-white sm:p-8">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-white/10">
                <CloudOff size={20} />
              </span>
              <div>
                <h3 className="text-xl font-semibold">An outage, as you’d see it</h3>
                <p className="text-sm text-white/60">30 Days of Code, day 16</p>
              </div>
            </div>
            <ol data-reveal-group className="relative mt-7 space-y-6 border-l border-white/15 pl-6">
              {outage.map((o, i) => (
                <li key={i} className="relative">
                  <span
                    className={cx(
                      'absolute top-1.5 -left-[29px] size-2.5 rounded-full ring-4 ring-ink',
                      o.state === 'verified' ? 'bg-cobalt' : o.state === 'unavailable' ? 'bg-white/40' : 'bg-gold',
                    )}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-white/55 tabular">{o.time}</span>
                    <ProofChip state={o.state} />
                  </div>
                  <p className="mt-1.5 text-[15px] text-white/85">{o.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
          <SectionHead title="Built for when things break" intro="External services fail now and then. The platform plans for it." />
          <dl className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-8 border-t border-line pt-10 sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Automatic retries', 'A check that fails is retried with backoff for up to 24 hours.'],
              ['Outage detection', 'When many checks fail at once, the provider is flagged and nobody is penalised.'],
              ['Late data still counts', 'Activity that shows up late, like a slow health-data sync, counts for its own day.'],
              ['Verified stays verified', 'Once a day is verified, it stays verified, even if the provider goes down later.'],
              ['A person decides the rest', 'If a check can’t decide, a moderator reviews it through a dispute.'],
              ['No automatic penalties', 'A technical failure can never take your money on its own.'],
            ].map(([t, b]) => (
              <div key={t}>
                <dt className="font-sans text-lg font-semibold">{t}</dt>
                <dd className="mt-1 text-[15px] text-slate">{b}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-2">
          <div>
            <SectionHead
              title="One person, one identity"
              intro="Because real money is involved, we make it hard to farm rewards with extra accounts."
            />
            <ul data-reveal-group className="mt-8 space-y-4 text-[16px]">
              {[
                'Each GitHub, LeetCode, Codeforces, WakaTime, Duolingo, Chess.com or Lichess account, or wallet, can belong to only one Stake-Sync profile.',
                'We look for repeated funding patterns, identical proofs and coordinated farming.',
                'Suspicious activity is reviewed by a person before any action is taken on your money.',
              ].map((t) => (
                <li key={t} className="flex items-start gap-3">
                  <span className="mt-1 size-2 shrink-0 rounded-full bg-cobalt" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div data-reveal-group className="space-y-3">
            {[
              ['Basic verification', 'Free and low-value challenges', 'Email and one connected account', 1],
              ['Verified user', 'Most staked challenges', 'Phone, wallet and an established provider account', 2],
              ['Enhanced verification', 'High-value sponsored competitions', 'Everything above, plus identity checks where required', 3],
            ].map(([t, when, needs, level]) => (
              <div key={t as string} className="rounded-3xl bg-surface p-6 ring-1 ring-line/70">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-sans text-lg font-semibold">{t as string}</h3>
                  <span className="flex gap-1" aria-label={`Level ${level} of 3`}>
                    {[1, 2, 3].map((n) => (
                      <span key={n} className={cx('h-2 w-6 rounded-full', n <= (level as number) ? 'bg-cobalt' : 'bg-tile')} />
                    ))}
                  </span>
                </div>
                <p className="mt-1 text-[15px] text-slate">
                  For {(when as string).toLowerCase()}. Needs {(needs as string).toLowerCase()}.
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid grid-cols-[minmax(0,1fr)] max-w-[120rem] gap-10 px-4 py-20 sm:px-6 lg:px-12 2xl:px-16 lg:grid-cols-2">
          <SectionHead
            title="Read-only, always"
            intro="We ask for the narrowest access each provider offers. We can see your activity; we can’t act on your behalf."
          />
          <dl data-reveal-group className="grid grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-3xl bg-line ring-1 ring-line sm:grid-cols-2">
            <div className="bg-surface p-6">
              <dt className="font-semibold text-calm">We can</dt>
              <dd className="mt-2 space-y-1.5 text-[15px] text-slate">
                <p>Read public activity and contribution history</p>
                <p>Read workout summaries you’ve synced</p>
                <p>Read transactions from wallets you link</p>
              </dd>
            </div>
            <div className="bg-surface p-6">
              <dt className="font-semibold text-[oklch(50%_0.18_23)]">We never</dt>
              <dd className="mt-2 space-y-1.5 text-[15px] text-slate">
                <p>Push code or open pull requests</p>
                <p>Post to your accounts</p>
                <p>Move funds from your wallet without your approval</p>
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="h-20" />
      <CtaBand title="Let your work speak for itself" body="Connect GitHub, Duolingo, Chess.com, LeetCode or anything else you already use once, and every challenge verifies itself." />
    </div>
  )
}
