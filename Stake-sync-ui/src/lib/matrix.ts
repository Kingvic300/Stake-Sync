import type { Challenge, Provider, VerificationSettings } from '../data/types'
import { postPlatformLabels } from './connections'

/** One line of the verification matrix as participants read it. */
export interface MatrixRow {
  key: string
  rule: string
  /** How it's checked, in plain words */
  how: string
  /** Checked by software, by a reviewer, or on trust */
  kind: 'auto' | 'review' | 'self'
  when: string
  required: boolean
  note?: string
}

export interface MatrixInput {
  providers: Provider[]
  mode: 'days' | 'count'
  durationDays: number
  requiredDays?: number
  targetCount?: number
  countUnit?: string
  requirement: string
  verification?: VerificationSettings
}

export const LANGUAGES = ['Rust', 'TypeScript', 'JavaScript', 'Python', 'Go', 'Solidity', 'Move', 'Java', 'Kotlin', 'Swift', 'C++', 'C', 'C#', 'Ruby', 'PHP', 'Dart']

const EXERCISE = { pushups: 'push-ups', situps: 'sit-ups', squats: 'squats' } as const
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`)

/** What each verification method checks automatically, as matrix rows. */
function autoRows(p: Provider, m: MatrixInput): MatrixRow[] {
  const v = m.verification ?? {}
  const daily = m.mode === 'days'
  const when = daily ? 'Every day' : 'By the end'
  const auto = (key: string, rule: string, how: string, note?: string): MatrixRow => ({ key, rule, how, kind: 'auto', when, required: true, note })
  switch (p) {
    case 'GitHub': {
      const g = v.github ?? {}
      if (!daily) return [auto('gh-total', `${plural(m.targetCount ?? 0, g.mergedOnly === false ? 'pull request' : 'merged pull request')}${g.repo ? ` in ${g.repo}` : ''}`, 'GitHub, checked automatically')]
      const rows = [
        auto(
          'gh-commits',
          `${plural(g.minCommits ?? 1, 'commit')} with ${g.minChangedLines ?? 5}+ changed ${g.codeOnly ? 'lines of code' : 'lines'}`,
          'GitHub, checked automatically',
          'Empty, formatting-only and lockfile-only commits don’t count.',
        ),
      ]
      if (g.codeOnly)
        rows.push(auto('gh-code', 'Only code counts', 'GitHub, by file and line', 'README and other notes (.md, .txt), config, data, images, blank lines, comments and reformatting are ignored.'))
      if (g.pushedInWindow) rows.push(auto('gh-push', 'Pushed to GitHub that day', 'GitHub, by push time', 'Commits with an old or faked date don’t count. Push before the day ends.'))
      if (g.newFile) rows.push(auto('gh-new', 'Each day’s commit adds a new code file', 'GitHub, by file', 'Editing an existing file doesn’t count on its own.'))
      if (g.reviewOver) rows.push({ ...auto('gh-review', `Days with over ${g.reviewOver} pasted lines in one file go to the host`, 'Host review'), required: false, note: 'Code matching another member’s is held too. Unreviewed days count after 24 hours.' })
      if (g.ownRepo) rows.push(auto('gh-repo', 'Commits go to your own repository, named when you join', 'GitHub, checked automatically', 'It must be on your connected GitHub account. Commits anywhere else don’t count.'))
      if (g.repo) rows.push(auto('gh-repo', `Commits go to ${g.repo}`, 'GitHub, checked automatically'))
      if (g.languages?.length) rows.push(auto('gh-lang', `Changes are in ${list(g.languages)} files`, 'GitHub, by file type', 'Code in any other language doesn’t count.'))
      if (g.paths?.length) rows.push(auto('gh-paths', `Changes touch ${list(g.paths)}`, 'GitHub, by file path'))
      if (g.countPullRequests !== false && (g.minCommits ?? 1) === 1)
        rows.push({ ...auto('gh-pr', `Or open ${g.mergedOnly ? 'and merge ' : ''}a pull request`, 'GitHub, checked automatically'), required: false, note: 'Counts instead of a commit on that day, if its changes pass the same checks.' })
      return rows
    }
    case 'LeetCode': {
      const l = v.leetcode
      if (daily && l?.assigned === 'daily') return [auto('lc-daily', 'Solve LeetCode’s daily question', 'LeetCode, checked automatically', 'You get the problem each morning. An accepted submission that day counts.')]
      if (daily && l?.assigned === 'list') {
        const most = Math.max(1, ...(l.schedule ?? []).map((d) => d.length))
        return [auto('lc-list', most > 1 ? 'Solve all of the day’s problems' : 'Solve the day’s problem', 'LeetCode, checked automatically', `The host set ${most > 1 ? `up to ${most} problems a day` : 'one problem a day'}. You get them each morning; each needs an accepted submission that day.`)]
      }
      const level = l?.minDifficulty && l.minDifficulty !== 'Easy' ? ` (${l.minDifficulty} or harder)` : ''
      return [auto('lc', daily ? `A new accepted LeetCode problem${level}` : `${plural(m.targetCount ?? 0, 'new problem')} solved${level}`, 'LeetCode, checked automatically', l?.newOnly !== false ? 'Problems you solved before the challenge don’t count.' : undefined)]
    }
    case 'Codeforces': {
      const r = v.codeforces?.minRating
      return [auto('cf', daily ? `A new accepted Codeforces problem${r ? ` rated ${r}+` : ''}` : `${plural(m.targetCount ?? 0, 'new problem')} solved${r ? `, rated ${r}+` : ''}`, 'Codeforces, checked automatically')]
    }
    case 'WakaTime':
      return [auto('wk', daily ? `${v.wakatime?.minMinutes ?? 30} minutes of tracked coding` : `${plural(m.targetCount ?? 0, 'hour')} of tracked coding`, 'WakaTime, checked automatically')]
    case 'Duolingo':
      return [auto('duo', daily ? `A Duolingo lesson (${v.duolingo?.minXp ?? 10}+ XP)` : `${plural(m.targetCount ?? 0, 'XP', 'XP')} earned on Duolingo`, 'Duolingo, checked automatically', daily ? 'Your streak has to move that day. A streak freeze doesn’t count.' : undefined)]
    case 'Chess.com':
    case 'Lichess': {
      const c = (p === 'Lichess' ? v.lichess : v.chesscom) ?? { minGames: 1 }
      const noun = `${c.ratedOnly ? 'rated ' : ''}${c.winsOnly ? 'win' : 'game'}`
      return [auto(p === 'Lichess' ? 'li' : 'chess', daily ? `${plural(c.minGames, noun)} on ${p}` : `${plural(m.targetCount ?? 0, noun)} on ${p}`, `${p}, checked automatically`, 'Aborted games don’t count.')]
    }
    case 'Post': {
      const p = v.post
      const where = postPlatformLabels(v).join(', ').replace(/, ([^,]*)$/, ' or $1')
      const rule = `${daily ? 'A public post' : `${plural(m.targetCount ?? 0, 'public post')}`} on ${where}${p?.tag ? ` with ${p.tag}` : ''}${p?.dayNumber ? ', saying which day it is (“Day 12”)' : ''}`
      return [auto('post', rule, 'Your post link, checked automatically', 'Share the link from this page. It has to be from your connected account, posted that day, and not used before.')]
    }
    case 'Friends': {
      const n = v.friends?.minConfirms ?? 1
      return [{ key: 'friends', rule: daily ? 'Post what you did today' : `${plural(m.targetCount ?? 0, 'confirmed day')}`, how: `Confirmed by ${n > 1 ? `${n} other members` : 'another member'} or the host`, kind: 'review', when, required: true, note: 'If nobody answers in time, your update is checked against the rules instead.' }]
    }
    case 'Check-in': {
      const c = v.checkin
      const where = c?.place ? c.place.name : 'your own place (you save it after joining)'
      return [auto('checkin', c?.minMinutes ? `Check in and out at ${where}, ${c.minMinutes}+ minutes apart` : `Check in at ${where}`, `Your phone’s location, within ${c?.radiusM ?? 150} m`, 'Locations that look faked are held for review.')]
    }
    case 'YouTube':
      return [auto('yt', daily ? `${v.youtube?.minUploads && v.youtube.minUploads > 1 ? `${v.youtube.minUploads} uploads` : 'An upload'} on your channel (videos or Shorts)` : `${plural(m.targetCount ?? 0, 'upload')}`, 'YouTube, checked automatically')]
    case 'Twitch':
      return [auto('tw', daily ? `${v.twitch?.minMinutes ?? 60} minutes streamed` : `${plural(m.targetCount ?? 0, 'hour')} streamed`, 'Twitch, checked automatically', 'Turn on “Store past broadcasts” in Twitch, or streams can’t be seen.')]
    case 'Steam':
      return [auto('steam', daily ? `A new achievement in ${v.steam?.game ?? 'the game'}` : `${plural(m.targetCount ?? 0, 'achievement')} in ${v.steam?.game ?? 'the game'}`, 'Steam, checked automatically', 'Achievements you had before joining don’t count. Keep Game details public.')]
    case 'Todoist':
      return [auto('td', daily ? `${plural(v.todoist?.minTasks ?? 3, 'task')} completed` : `${plural(m.targetCount ?? 0, 'task')} completed`, 'Todoist, checked automatically')]
    case 'Solana': {
      const s = v.solana
      const what = s?.activity === 'deploy' ? 'a program deployment' : s?.activity === 'program' ? `a transaction with program ${s.programId?.slice(0, 6)}…` : 'an on-chain transaction'
      return [auto('sol', daily ? `${what[0].toUpperCase()}${what.slice(1)} from your linked wallet${s?.cluster === 'devnet' ? ' on devnet' : ''}` : `${plural(m.targetCount ?? 0, 'deployment')}`, 'Solana, checked on-chain')]
    }
    case 'Camera': {
      const c = v.camera ?? { exercise: 'pushups' as const, reps: 100 }
      return [auto('cam', daily ? `${c.reps} ${EXERCISE[c.exercise]}` : `${plural(m.targetCount ?? 0, EXERCISE[c.exercise])} in total`, 'Counted by your phone camera', 'Sets are checked for real movement.')]
    }
    case 'Health': {
      const h = v.health ?? { metric: 'steps' as const, threshold: 10_000 }
      return [auto('health', daily ? (h.metric === 'steps' ? `${h.threshold.toLocaleString('en-US')} steps` : `${(h.threshold / 1000).toLocaleString('en-US')} km walked`) : m.requirement || `${plural(m.targetCount ?? 0, 'km')} walked`, 'Apple Health or Health Connect, via the app')]
    }
    case 'Reading': {
      const r = v.reading
      const pages = r?.plan.length ? `${Math.round(r.plan.reduce((s, [a, b]) => s + b - a + 1, 0) / r.plan.length)} pages a day` : 'the day’s pages'
      return [
        auto('read', `Read ${pages} of ${r?.bookTitle || 'the book'} for ${r?.minMinutes ?? 30}+ minutes`, 'The Stake-Sync reader', 'Time only counts with the reader open. A “still reading?” check pops up every 10 minutes; miss it and the timer pauses.'),
        auto('quiz', `Pass the day’s quiz with ${r?.passPercent ?? 60}% or more`, r?.quiz === 'host' ? 'Questions set by the host' : 'Questions written by AI from the day’s pages', `${r?.attempts ?? 2} ${(r?.attempts ?? 2) === 1 ? 'try' : 'tries'} a day.`),
      ]
    }
    case 'Photo':
      return [{ key: 'photo', rule: `A photo of your progress: ${v.photo?.instructions ?? 'show today’s progress clearly'}`, how: 'Photo, approved by a reviewer', kind: 'review', when, required: true, note: 'A photo waiting for review never counts as a miss.' }]
  }
}

/** The full matrix: what's checked, how, how often, and whether it decides your result. */
/** What the fair-play checks add for each check method, as rules people read before joining. */
const FAIR_PLAY: Partial<Record<Provider, [string, string]>> = {
  'Chess.com': ['Games under 10 moves don’t count, and at most 2 games against the same opponent count a day', 'Fair play'],
  Lichess: ['Games under 10 moves don’t count, and at most 2 games against the same opponent count a day', 'Fair play'],
  Todoist: ['Only tasks created before the day began count', 'Fair play'],
  Steam: ['Achievements unlocked in bursts (3 within a minute) don’t count, and the game must show playtime that day', 'Fair play'],
  Photo: ['Each photo shows that day’s 4-digit code, given in the app when you take it', 'Fair play, checked by a reviewer'],
  Camera: ['One set in four is checked by a person from its recording', 'Fair play'],
  Friends: ['Members who keep confirming each other’s days need a third person or the host as well', 'Fair play'],
  'Check-in': ['The exact same point as another member’s check-in is sent for review', 'Fair play'],
  YouTube: ['Videos deleted or made private before the payout stop counting', 'Fair play, checked again at the end'],
  Post: ['Posts deleted before the payout stop counting', 'Fair play, checked again at the end'],
  Solana: ['Sending SOL to yourself, or a memo on its own, doesn’t count', 'Fair play'],
  WakaTime: ['Days over 14 hours, or time not tracked by a code editor, go to the host to confirm', 'Fair play'],
}

export function matrixRows(m: MatrixInput): MatrixRow[] {
  const rows = m.providers.flatMap((p) => autoRows(p, m))
  if (m.verification?.strict)
    for (const p of m.providers) {
      const fair = FAIR_PLAY[p]
      if (fair) rows.push({ key: `fair-${p}`, rule: fair[0], how: fair[1], kind: 'auto', when: m.mode === 'days' ? 'Every day' : 'By the end', required: false, note: 'Part of the fair-play checks for this challenge.' })
    }
  for (const [i, c] of (m.verification?.criteria ?? []).entries()) {
    rows.push({
      key: c.id ?? `r${i + 1}`,
      rule: c.text,
      how: c.check === 'photo' ? 'In your daily photo, approved by a reviewer' : 'On trust: you report it yourself',
      kind: c.check === 'photo' ? 'review' : 'self',
      when: c.frequency === 'daily' ? 'Every day' : c.frequency === 'weekly' ? 'Each week' : 'By the end',
      required: c.required,
    })
  }
  return rows
}

/** What counts as success and failure, in one sentence each. */
export function outcomes(m: MatrixInput & { freeStrikes: number; penalties: number[]; staked: boolean; duel?: boolean }) {
  // A 1-on-1 is head to head: no pass mark, strikes or penalties, just who was more consistent.
  if (m.duel)
    return {
      success: m.mode === 'days' ? 'Have more verified days than the other person by the end.' : `Get further than the other person by the end.`,
      failure: 'Fewer verified days than them, or leaving early. The same number is a draw.',
      strikes: 'No strikes in a 1-on-1. Every verified day counts toward your score.',
      penalties: m.staked ? 'The winner takes the other stake, less Stake-Sync’s 20% of the winnings. A draw returns both stakes.' : 'No stake, so it’s for bragging rights.',
    }
  const misses = m.mode === 'days' ? m.durationDays - (m.requiredDays ?? m.durationDays) : 0
  return {
    success: m.mode === 'days' ? `Meet every required rule on at least ${m.requiredDays ?? m.durationDays} of ${m.durationDays} days.` : `Reach ${plural(m.targetCount ?? 0, m.countUnit ?? 'unit')} by the end.`,
    failure:
      m.mode === 'days'
        ? `Missing more than ${plural(misses, 'day')}. A day counts as missed when any required rule isn’t met.`
        : `Ending below ${plural(m.targetCount ?? 0, m.countUnit ?? 'unit')}.`,
    strikes: m.freeStrikes ? `${plural(m.freeStrikes, 'free strike')}: the first misses cost nothing.` : 'No free strikes.',
    penalties: !m.staked
      ? m.mode === 'days'
        ? 'No stake, so misses cost no money, but the next miss after your free strikes takes you out of the challenge.'
        : 'No stake, so misses cost no money.'
      : m.penalties.length ? `After that, each miss costs ${m.penalties.join('%, then ')}% of your stake.` : 'Failing forfeits the stake.',
  }
}

export const matrixFor = (c: Challenge): MatrixInput => ({
  providers: c.providers,
  mode: c.mode,
  durationDays: c.durationDays,
  requiredDays: c.requiredDays,
  targetCount: c.targetCount,
  countUnit: c.countUnit,
  requirement: c.requirement,
  verification: c.verification,
})
