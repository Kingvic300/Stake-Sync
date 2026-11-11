import { Check, Copy, Crosshair, Eye, Lock, Plus, Search, ShieldCheck, Snowflake, Swords, Trash2, Users, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AddMoneySheet } from '../../components/AddMoneySheet'
import { CreditPill } from '../../components/CreditKind'
import { BuyCreditsSheet } from '../../components/BuyCreditsSheet'
import { Strikes } from '../../components/DayGrid'
import { Avatar, Button, Field, ProviderMark, Tag, Toggle } from '../../components/ui'
import { categories } from '../../data/categories'
import { POST_PLATFORMS, PROVIDERS, providerKey, type Place, type PostPlatform, type Category, type ChessSettings, type Challenge, type Criterion, type Exercise, type Privacy, type Provider, type VerificationSettings } from '../../data/types'
import { AtStake, RulesMatrix } from '../../components/RulesMatrix'
import { LANGUAGES, matrixRows, outcomes, type MatrixInput } from '../../lib/matrix'
import { cx, cr, crNum, plural } from '../../lib/format'
import { FEES, feesText } from '../../lib/fees'
import { gsap, prefersMotion, useGSAP } from '../../lib/gsap'
import { inputClass } from '../../lib/styles'
import { canManage, useMyOrgs, type MyOrg } from '../../lib/useMyOrgs'
import { useLedger } from '../../state/ledger-context'
import { useNavigate, useSearchParams } from 'react-router'
import { RetryPanel } from '../../components/RetryPanel'
import { FormPageSkeleton } from '../../components/Skeleton'
import { useApiData } from '../../lib/useApiData'
import { ComingSoonTag } from '../../components/ComingSoonTag'
import { useComingSoon, usePostComingSoon } from '../../lib/comingSoon'
import { personOf, useAuth } from '../../auth/context'
import { api, ApiError } from '../../lib/api'
import { useToast } from '../../toast/context'
import { signAndSubmit, type SignBytes } from '../../wallet/sendUsdc'

const SignButton = lazy(() => import('../../wallet/SignButton'))
import { Select } from '../../components/Select'
import { DatePicker } from '../../components/DatePicker'
import { ReadingSetup } from './ReadingSetup'
import { initialReading, readingConfig, readingDraftFrom, readingProblem, type ReadingDraft } from '../../lib/reading'

const steps = ['Basics', 'Requirement', 'Rules', 'Stake', 'Strikes', 'Rewards', 'Review'] as const
type Step = (typeof steps)[number]

const templates: Record<Provider, { days: string; count: string; unit: string; ideas: string }> = {
  GitHub: { days: 'qualifying commits or pull requests', count: 'merged pull requests', unit: 'pull requests', ideas: 'Daily coding, shipping a side project, open source' },
  Solana: { days: 'on-chain activity from your linked wallet', count: 'program deployments', unit: 'deployments', ideas: 'Deploy programs, ship a dApp, build on devnet' },
  LeetCode: { days: 'a new accepted submission', count: 'new problems solved', unit: 'problems', ideas: 'Interview prep, DSA practice, contest training' },
  Codeforces: { days: 'a new accepted problem', count: 'new problems solved', unit: 'problems', ideas: 'Competitive programming, contest prep, rating climbs' },
  WakaTime: { days: '60 minutes of tracked coding', count: 'hours of tracked coding', unit: 'hours', ideas: 'Deep work, learning a language, steady coding time' },
  Duolingo: { days: 'a Duolingo lesson', count: 'Duolingo XP', unit: 'XP', ideas: 'Keep the streak alive, finally learn that language' },
  'Chess.com': { days: 'games on Chess.com', count: 'games on Chess.com', unit: 'games', ideas: 'Daily games, a rating climb, beat your friends' },
  Lichess: { days: 'games on Lichess', count: 'games on Lichess', unit: 'games', ideas: 'Daily games, puzzles-to-games, rating climbs' },
  Friends: { days: 'an update other members confirm', count: 'confirmed days', unit: 'days', ideas: 'Anything else: rizz, prayer, no junk food. Members confirm each other’s days' },
  'Check-in': { days: 'a check-in at the place', count: 'check-ins', unit: 'check-ins', ideas: 'Show up: the gym, the library, church, the office. Your phone’s location proves it' },
  YouTube: { days: 'an upload on your channel', count: 'uploads', unit: 'uploads', ideas: 'Upload daily, Shorts every day, a video a week' },
  Twitch: { days: 'an hour streamed', count: 'hours streamed', unit: 'hours', ideas: 'Stream on schedule, grow your channel' },
  Steam: { days: 'a new achievement', count: 'achievements', unit: 'achievements', ideas: 'Finish your backlog, 100% a game, achievement hunting' },
  Todoist: { days: 'tasks completed', count: 'tasks completed', unit: 'tasks', ideas: 'Clear your to-do list, deep-work days, side-project tasks' },
  Post: { days: 'a public post', count: 'public posts', unit: 'posts', ideas: '#100DaysOfCode, building in public, posting daily on X, LinkedIn or Bluesky' },
  Camera: { days: '100 camera-counted push-ups', count: 'camera-counted push-ups', unit: 'push-ups', ideas: 'Push-ups, sit-ups or squats, counted by the phone camera' },
  Health: { days: '10,000 steps from Apple Health or Health Connect', count: 'kilometers walked', unit: 'km', ideas: 'Steps and walking distance from the phone, via the mobile app' },
  Reading: { days: 'the day’s reading and quiz', count: 'reading days', unit: 'days', ideas: 'Read a book or textbook: set pages a day, a check every 10 minutes and a quiz' },
  Photo: { days: 'an approved photo of your progress', count: 'approved progress photos', unit: 'photos', ideas: 'Anything without an integration. Photos are reviewed before they count' },
}

/** Highest stake when members confirm each other's days (the server enforces the same). */
const FRIEND_MAX_STAKE = 20

/** A Steam store link ("store.steampowered.com/app/1145360/Hades/") or a bare app ID → the ID. */
function steamAppId(input: string) {
  const id = Number(input.match(/app\/(\d+)/)?.[1] ?? input.trim())
  return Number.isInteger(id) && id > 0 && id < 1e8 ? id : null
}

/** What a total counts, e.g. "wins" when only won chess games count. */
const unitOf = (d: Draft) => ((d.provider === 'Chess.com' || d.provider === 'Lichess') && d.chess.winsOnly ? 'wins' : templates[d.provider].unit)

/** What to screenshot while a check is switched off, so the challenge can still run on photo proof. */
const SCREENSHOT_INSTEAD: Partial<Record<Provider, string>> = {
  Steam: 'A screenshot of the achievement you unlocked today, with the date visible',
  Twitch: 'A screenshot of today’s stream with the date and length visible',
  Health: 'A screenshot of today’s step count from your phone or watch, with the date visible',
}

/** Moves a draft on a switched-off check to a daily screenshot, or returns null when there's no screenshot fallback. */
function asScreenshot(draft: Partial<Draft>): Partial<Draft> | null {
  const instructions = draft.provider && SCREENSHOT_INSTEAD[draft.provider]
  return instructions ? { ...draft, provider: 'Photo', photoInstructions: instructions } : null
}

/** Ready-made challenges in the way people actually talk about them. Picking one fills the form; everything stays editable. */
const IDEAS: { draft: Partial<Draft> }[] = [
  {
    draft: { title: 'Lock in: 30 days of LeetCode', description: 'One new problem a day for a month. No tutorials-only days, no resubmitting old ones.', category: 'Coding', provider: 'LeetCode', mode: 'days', duration: 30, required: 25 },
  },
  {
    draft: { title: 'Duolingo streak, no excuses', description: 'Keep the owl happy. A real lesson every day; streak freezes don’t count.', category: 'Languages', provider: 'Duolingo', mode: 'days', duration: 30, required: 27, duoXp: 20 },
  },
  {
    draft: { title: 'Chess.com grind: 3 games a day', description: 'Play three finished games a day for three weeks and watch the rating move.', category: 'Gaming', provider: 'Chess.com', mode: 'days', duration: 21, required: 18, chess: { minGames: 3 } },
  },
  {
    draft: { title: '50 wins on Lichess', description: 'First to 50 rated wins in a month. Losses don’t count against you; only wins move the bar.', category: 'Gaming', provider: 'Lichess', mode: 'count', duration: 30, target: 50, chess: { minGames: 1, ratedOnly: true, winsOnly: true } },
  },
  {
    draft: { title: 'Main character walk: 10k steps', description: '10,000 steps a day, read from your phone or watch. Headphones in, phone in pocket.', category: 'Fitness', provider: 'Health', mode: 'days', duration: 30, required: 25 },
  },
  {
    draft: {
      title: 'Gym rat: show up 5 days a week',
      description: 'Check in at your gym and stay at least 45 minutes. Your phone’s location proves you were there.',
      category: 'Fitness',
      provider: 'Check-in',
      mode: 'days',
      duration: 30,
      required: 21,
      checkin: { mode: 'own', place: null, radiusM: 150, minMinutes: 45 },
    },
  },
  {
    draft: {
      title: '1 on 1: who breaks first?',
      description: 'You against one friend. Post what you did every day and confirm each other. Whoever misses first loses the bragging rights.',
      category: 'Social',
      provider: 'Friends',
      mode: 'days',
      duration: 30,
      required: 27,
      format: 'duel',
      privacy: 'private',
      friendsConfirms: 1,
    },
  },
  {
    draft: {
      title: 'Shorts every day for 30 days',
      description: 'Upload a YouTube Short (or a video) every day. Checked straight from your channel.',
      category: 'Content Creation',
      provider: 'YouTube',
      mode: 'days',
      duration: 30,
      required: 25,
      ytUploads: 1,
    },
  },
  {
    draft: {
      title: 'Clear your to-do list',
      description: 'Finish at least 3 Todoist tasks every weekday for a month.',
      category: 'Productivity',
      provider: 'Todoist',
      mode: 'days',
      duration: 30,
      required: 22,
      todoistTasks: 3,
    },
  },
  {
    draft: {
      title: 'Touch grass daily',
      description: 'Get outside every day. Park, beach, rooftop, anywhere that isn’t your room.',
      category: 'Lifestyle',
      provider: 'Photo',
      mode: 'days',
      duration: 21,
      required: 18,
      photoInstructions: 'A photo of where you are outside today, with something that shows the day (a newspaper, a screen with the date, today’s weather app)',
    },
  },
  {
    draft: {
      title: 'Rizz era: talk to someone new',
      description: 'Confidence is a skill. Start one real conversation a day with someone you don’t know, then tell the group how it went. Be respectful: no names or photos of the people you meet, and no means no.',
      category: 'Social',
      provider: 'Friends',
      mode: 'days',
      duration: 30,
      required: 20,
      friendsConfirms: 1,
    },
  },
  {
    draft: {
      title: '#100DaysOfCode on X or LinkedIn',
      description: 'Code every day for 100 days and post about it. Each post says the day number and uses the tag, so everyone can follow along.',
      category: 'Coding',
      provider: 'Post',
      mode: 'days',
      duration: 100,
      required: 90,
      post: { platforms: ['x', 'linkedin', 'bluesky'], tag: '#100DaysOfCode', dayNumber: true },
    },
  },
  {
    draft: {
      title: 'Build in public: post daily for 30 days',
      description: 'Share what you built, learned or shipped today. Small updates count; consistency is the point.',
      category: 'Building',
      provider: 'Post',
      mode: 'days',
      duration: 30,
      required: 25,
      post: { platforms: ['x', 'linkedin', 'bluesky', 'tiktok'], tag: '#BuildInPublic', dayNumber: false },
    },
  },
  {
    draft: {
      title: 'LinkedIn every weekday for a month',
      description: 'Grow your network by showing up: one post a day about your work, your craft or what you’re learning.',
      category: 'Content Creation',
      provider: 'Post',
      mode: 'days',
      duration: 30,
      required: 22,
      post: { platforms: ['linkedin'], tag: '', dayNumber: false },
    },
  },
  {
    draft: { title: 'Reels or Shorts every day for 30 days', description: 'Instagram Reels or YouTube Shorts, every day. Consistency beats going viral once.', category: 'Content Creation', provider: 'Photo', mode: 'days', duration: 30, required: 25, photoInstructions: 'A screenshot of today’s post with the date and your username visible' },
  },
  {
    draft: { title: 'Read 10 pages a day', description: 'Upload the book, read your pages in the app each day, and pass a short quiz on them.', category: 'Learning', provider: 'Reading', mode: 'days', duration: 30, required: 25 },
  },
  {
    draft: { title: '100 push-ups a day', description: 'One hundred a day, any sets you like. The camera counts, so they have to be real.', category: 'Fitness', provider: 'Camera', mode: 'days', duration: 21, required: 18, camera: { exercise: 'pushups', reps: 100 } },
  },
  {
    draft: { title: 'Ship it: 30 days of commits', description: 'Push real code to your side project every day until it’s live.', category: 'Building', provider: 'GitHub', mode: 'days', duration: 30, required: 25 },
  },
]

/** "Chess.com · 18 of 21 days", from the idea itself so it can't drift from what gets filled in. */
function ideaSummary(i: Partial<Draft>) {
  const p = i.provider!
  const unit = (p === 'Chess.com' || p === 'Lichess') && i.chess?.winsOnly ? 'wins' : templates[p].unit
  return `${providerLabel(p)} · ${i.mode === 'count' ? `${i.target} ${unit} in ${plural(i.duration ?? 0, 'day')}` : `${i.required} of ${plural(i.duration ?? 0, 'day')}`}`
}

const LENGTHS = [1, 3, 7, 14, 21, 30, 56, 75, 90, 100]

/** "100 days", "21-day", "6 weeks", "a month", "75 hard" → the closest length on offer. */
function lengthFrom(text: string) {
  const m = text.match(/(\d{1,3})\s*-?\s*(days?|weeks?|wks?)\b/) ?? text.match(/\b(75)\s*(hard|soft)\b/)
  const n = m ? Number(m[1]) * (/^w/.test(m[2]) ? 7 : 1) : /\b(a|one|1)\s*month\b/.test(text) ? 30 : null
  if (!n) return null
  return LENGTHS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))
}

/**
 * What a challenge is probably about, from its name (and description): the category, how it can be
 * checked, and the length. First match wins, so specific apps come before broad words.
 */
const NAME_RULES: { test: RegExp; patch: (text: string) => Partial<Draft> }[] = [
  {
    test: /#\w|100\s*days?\s*of\s*code|build(ing)?\s*in\s*public|linkedin|twitter|tweet|\bx\s*posts?\b|\bon\s+x\b|bluesky|tiktok|post(ing)?\s*(daily|every\s*day)|daily\s*posts?/,
    patch: (t) => {
      const tag = t.match(/#[a-z0-9_]{2,40}/)?.[0] ?? (/100\s*days?\s*of\s*code/.test(t) ? '#100daysofcode' : /build(ing)?\s*in\s*public/.test(t) ? '#buildinpublic' : '')
      const pretty = tag === '#100daysofcode' ? '#100DaysOfCode' : tag === '#buildinpublic' ? '#BuildInPublic' : tag
      const only = /linkedin/.test(t) && !/twitter|tweet|\bx\b|bluesky|tiktok/.test(t) ? (['linkedin'] as PostPlatform[]) : (['x', 'linkedin', 'bluesky', 'tiktok'] as PostPlatform[])
      return {
        category: /code|coding|dev|program/.test(t) ? 'Coding' : /build|ship|startup|indie/.test(t) ? 'Building' : 'Content Creation',
        provider: 'Post',
        post: { platforms: only, tag: pretty, dayNumber: /\d+\s*days?\s*of/.test(t) },
      }
    },
  },
  { test: /duolingo|spanish|french|german|japanese|korean|italian|portuguese|mandarin|chinese|arabic|yoruba|igbo|hausa|language/, patch: () => ({ category: 'Languages', provider: 'Duolingo' }) },
  { test: /lichess/, patch: () => ({ category: 'Gaming', provider: 'Lichess' }) },
  { test: /chess/, patch: () => ({ category: 'Gaming', provider: 'Chess.com' }) },
  { test: /leetcode|\bdsa\b|algorithm|interview prep|data structures/, patch: () => ({ category: 'Coding', provider: 'LeetCode' }) },
  { test: /codeforces|competitive programming|\bcp\b/, patch: () => ({ category: 'Coding', provider: 'Codeforces' }) },
  { test: /wakatime|coding time|code (an|one|1) hour|hours? of cod|deep work/, patch: () => ({ category: 'Coding', provider: 'WakaTime' }) },
  { test: /solana|web3|crypto|dapp|smart contract|anchor|on-?chain/, patch: () => ({ category: 'Web3', provider: 'Solana' }) },
  { test: /commit|github|open source|side project|ship|launch|\bmvp\b/, patch: () => ({ category: 'Building', provider: 'GitHub' }) },
  { test: /rust|typescript|javascript|python|golang|\bgo\b|react|swift|kotlin|\bcode\b|coding|programming/, patch: () => ({ category: 'Coding', provider: 'GitHub' }) },
  { test: /youtube|shorts|\bvlog/, patch: () => ({ category: 'Content Creation', provider: 'YouTube' }) },
  { test: /twitch|stream(ing)?\b/, patch: () => ({ category: 'Content Creation', provider: 'Twitch' }) },
  { test: /steam|achievements?|backlog|100%/, patch: () => ({ category: 'Gaming', provider: 'Steam' }) },
  { test: /todoist|to-?do|tasks?\b/, patch: () => ({ category: 'Productivity', provider: 'Todoist' }) },
  { test: /\b(gym|library|church|mosque|office|class(es)?|lectures?)\b|show up|attend/, patch: (t) => ({ category: /gym/.test(t) ? 'Fitness' : /church|mosque/.test(t) ? 'Lifestyle' : 'Learning', provider: 'Check-in' }) },
  { test: /rizz|talk to|conversation|confidence|make friends|dating|pray|prayer|no junk|accountability/, patch: () => ({ category: 'Social', provider: 'Friends' }) },
  { test: /push-?ups?/, patch: () => ({ category: 'Fitness', provider: 'Camera', camera: { exercise: 'pushups', reps: 100 } }) },
  { test: /squats?/, patch: () => ({ category: 'Fitness', provider: 'Camera', camera: { exercise: 'squats', reps: 100 } }) },
  { test: /sit-?ups?|crunches|\babs\b/, patch: () => ({ category: 'Fitness', provider: 'Camera', camera: { exercise: 'situps', reps: 100 } }) },
  { test: /steps|walk|\brun\b|running|jog|10k|cardio|marathon/, patch: () => ({ category: 'Fitness', provider: 'Health' }) },
  {
    test: /gym|workout|lift|fitness|exercise|75\s*hard|yoga|pilates/,
    patch: () => ({ category: 'Fitness', provider: 'Photo', photoInstructions: 'A photo from today’s workout (the gym, your mat, or the workout screen) with the date visible' }),
  },
  {
    test: /fifa|ea\s*fc|fortnite|valorant|call of duty|\bcod\b|apex|league of legends|\blol\b|ranked|gaming|\bgames?\b/,
    patch: (t) => ({ category: 'Gaming', provider: 'Photo', photoInstructions: `A screenshot of today’s ${/fifa|ea\s*fc/.test(t) ? 'FIFA' : ''} match result with your username visible`.replace('  ', ' ') }),
  },
  { test: /\bread(ing|s)?\b|\bbooks?\b|textbook|\bpages?\b|booktok|novel/, patch: () => ({ category: 'Learning', provider: 'Reading' }) },
  { test: /social|network/, patch: () => ({ category: 'Social', provider: 'Friends' }) },
  { test: /reels|shorts|youtube|instagram|vlog|stream|content|creator|upload/, patch: () => ({ category: 'Content Creation', provider: 'Photo', photoInstructions: 'A screenshot of today’s post with the date and your username visible' }) },
  { test: /writ|blog|words|essay|journal|newsletter/, patch: () => ({ category: 'Writing', provider: 'Photo', photoInstructions: 'A screenshot of today’s writing with the word count visible' }) },
  {
    test: /touch grass|outside|sleep|bed by|wake up|water|no sugar|sugar|sober|dry|meditat|skincare|no phone|screen time|doom|cold shower/,
    patch: () => ({ category: 'Lifestyle', provider: 'Photo', photoInstructions: 'A photo that shows you did it today, with the date visible' }),
  },
  { test: /study|course|exam|learn|lesson|class/, patch: () => ({ category: 'Learning', provider: 'Photo', photoInstructions: 'A photo of today’s study notes or lesson screen' }) },
  { test: /focus|productiv|to-?do|plan|habit|routine/, patch: () => ({ category: 'Productivity', provider: 'Photo', photoInstructions: 'A photo of today’s finished task list' }) },
]

/** A suggested setup for a typed challenge name, or null when nothing fits. */
function suggestFromName(title: string, description: string): Partial<Draft> | null {
  const text = `${title} ${description}`.toLowerCase()
  if (title.trim().length < 4) return null
  const rule = NAME_RULES.find((r) => r.test.test(text))
  const duration = lengthFrom(title.toLowerCase())
  // "1v1", "me vs Tobi", "duel": a private 1 on 1, whatever it's about.
  const duel = /\b(1v1|1 ?on ?1|one on one|vs|versus|duel)\b/.test(text)
  if (!rule && !duration && !duel) return null
  const patch: Partial<Draft> = { ...(rule ? { mode: 'days' as const, ...rule.patch(text) } : {}), ...(duel ? { format: 'duel' as const, privacy: 'private' as const } : {}) }
  if (duration) Object.assign(patch, { duration, required: Math.round(duration * 0.85) })
  return patch
}

// Approved structures only. Creators can't invent their own financial rules.
const presets = {
  gentle: { name: 'Gentle', free: 3, penalties: [5, 10, 15], note: 'Best for first-timers and long challenges' },
  standard: { name: 'Standard', free: 2, penalties: [10, 15, 20], note: 'A balance of forgiveness and pressure' },
  strict: { name: 'Strict', free: 1, penalties: [15, 25, 35], note: 'For short, high-commitment sprints' },
} as const
type Preset = keyof typeof presets

/** Challenges shorter than this many days allow only one free strike and a one-day freeze (the server enforces the same). */
const SHORT_CHALLENGE_DAYS = 7
const isShort = (d: Pick<Draft, 'duration'>) => d.duration < SHORT_CHALLENGE_DAYS
/** Free strikes a preset gives on this challenge, after the short-challenge cap. */
const freeStrikes = (d: Pick<Draft, 'duration'>, k: Preset) => (isShort(d) ? Math.min(1, presets[k].free) : presets[k].free)
/** Freeze length sent and shown, after the short-challenge cap. */
const freezeLength = (d: Pick<Draft, 'duration' | 'freezeDays'>) => (isShort(d) ? 1 : d.freezeDays)

interface Draft {
  /** 'me' or the slug of an organization you manage */
  host: string
  title: string
  description: string
  category: Category
  privacy: Privacy
  limit: string
  provider: Provider
  mode: 'days' | 'count'
  duration: number
  required: number
  target: number
  start: string
  stakeMode: 'none' | 'fixed' | 'range'
  stake: number
  range: [number, number]
  /** Stakes paid in credits instead of USDC */
  credits?: boolean
  /** Which credits: welcome (play money) or bought (winnings can be withdrawn). Never mixed. */
  creditPool?: 'welcome' | 'bought'
  preset: Preset
  freeze: boolean
  freezeDays: number
  pool: number
  split: 'equal' | 'weighted'
  forfeits: boolean
  /** Group chat for members; the host can switch it later from the chat tab too. */
  chat: boolean
  /** GitHub settings for the verification matrix */
  gh: { minCommits: number; minChangedLines: number; languages: string[]; paths: string[]; repo: string; countPRs: boolean; repoMode: 'any' | 'shared' | 'own'; codeOnly: boolean; pushedInWindow: boolean; newFile: boolean; reviewOver: number; alsoLeetcode: boolean }
  wakaMinutes: number
  /** WakaTime: the day also needs a real GitHub commit */
  wakaAlsoGithub: boolean
  /** Fair-play checks: on for new challenges */
  strict: boolean
  /** Duolingo XP needed on a day */
  duoXp: number
  /** Chess.com or Lichess settings */
  chess: ChessSettings
  /** "duel": you and one other person, private */
  format: 'group' | 'duel'
  /** Members needed to confirm a friend-checked day */
  friendsConfirms: number
  /** Location check-in: one place for everyone, or each person's own */
  checkin: { mode: 'host' | 'own'; place: Place | null; radiusM: number; minMinutes: number }
  ytUploads: number
  twitchMinutes: number
  /** Steam game: store link or app ID as typed, and its name */
  steam: { appId: string; game: string }
  todoistTasks: number
  /** Daily public post settings */
  post: { platforms: PostPlatform[]; tag: string; dayNumber: boolean }
  lcMin: 'Easy' | 'Medium' | 'Hard'
  /** Which problems count: any new one, LeetCode's daily question, or your own list */
  lcSource: 'any' | 'daily' | 'list'
  /** Your list as typed: one line per day, links or problem names */
  lcList: string
  camera: { exercise: Exercise; reps: number }
  photoInstructions: string
  /** Reading challenges: the book, pages per day and the quiz */
  reading: ReadingDraft
  /** Extra rules beyond what the provider checks */
  criteria: Criterion[]
}

const initial: Draft = {
  host: 'me',
  title: '',
  description: '',
  category: 'Coding',
  privacy: 'public',
  limit: '',
  provider: 'GitHub',
  mode: 'days',
  duration: 30,
  required: 25,
  target: 20,
  // Empty on purpose: the host picks the start date.
  start: '',
  stakeMode: 'fixed',
  stake: 10,
  range: [5, 50],
  preset: 'gentle',
  freeze: true,
  freezeDays: 2,
  pool: 0,
  split: 'equal',
  forfeits: true,
  chat: true,
  gh: { minCommits: 1, minChangedLines: 5, languages: [], paths: [], repo: '', countPRs: true, repoMode: 'any', codeOnly: true, pushedInWindow: true, newFile: false, reviewOver: 300, alsoLeetcode: false },
  wakaMinutes: 60,
  wakaAlsoGithub: false,
  strict: true,
  duoXp: 10,
  chess: { minGames: 1 },
  post: { platforms: ['x', 'linkedin', 'bluesky', 'tiktok'], tag: '', dayNumber: false },
  format: 'group',
  friendsConfirms: 1,
  checkin: { mode: 'own', place: null, radiusM: 150, minMinutes: 0 },
  ytUploads: 1,
  twitchMinutes: 60,
  steam: { appId: '', game: '' },
  todoistTasks: 3,
  lcMin: 'Easy',
  lcSource: 'any',
  lcList: '',
  camera: { exercise: 'pushups', reps: 100 },
  photoInstructions: '',
  reading: initialReading,
  criteria: [],
}

const DRAFT_KEY = 'stakesync.createDraft'

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? { ...initial, ...(JSON.parse(raw) as Partial<Draft>) } : null
  } catch {
    return null
  }
}

function saveDraft(d: Draft) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
  } catch {
    // storage blocked: the draft lasts for this visit only
  }
}

function clearDraft() {
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    // nothing to clear
  }
}

/**
 * Days a participant must complete. With no stake there's no penalty, so the server makes the
 * next miss after the free strikes put you out: needed days rise to match the strikes.
 */
function neededDays(d: Draft) {
  if (d.stakeMode !== 'none') return d.required
  return d.duration - Math.min(freeStrikes(d, d.preset), d.duration - d.required)
}

/** The headline requirement, built from the matrix so it says exactly what's checked. */
function requirementText(d: Draft) {
  const t = templates[d.provider]
  if (d.mode !== 'days') return `${d.target} ${t.count} in ${plural(d.duration, 'day')}`
  const rows = matrixRows(draftMatrix(d)).filter((r) => r.kind !== 'self' && r.required)
  const first = rows[0]?.rule ?? `${t.days[0].toUpperCase()}${t.days.slice(1)}`
  const scope = rows
    .slice(1)
    .filter((r) => r.key.startsWith('gh-'))
    .map((r) => r.rule.replace(/^Changes are in /, 'in ').replace(/^Changes touch /, 'touching ').replace(/^Commits go to /, 'to '))
  return `${first}${scope.length ? `, ${scope.join(', ')}` : ''}, on at least ${neededDays(d)} of ${plural(d.duration, 'day')}`
}

/** Credit stakes only count with a stake; without one there's nothing to pay in. */
const inCredits = (d: Draft) => Boolean(d.credits) && d.stakeMode !== 'none'
/**
 * Where a sponsor pool can exist: bought-credit challenges (paid from bought credits), or USDC ones
 * once real money is on. Welcome credits are play money and 1-on-1s are winner-takes-all, so neither has one.
 */
const poolAllowed = (d: Draft, realMoney: boolean) => d.format !== 'duel' && (inCredits(d) ? d.creditPool === 'bought' : realMoney)
/** A pool amount in the challenge's own unit. */
const poolText = (d: Draft, n = d.pool) => (inCredits(d) ? plural(n, 'credit') : cr(n))

function verificationLevel(d: Draft) {
  const top = d.stakeMode === 'none' || inCredits(d) ? 0 : d.stakeMode === 'range' ? d.range[1] : d.stake
  const pool = inCredits(d) ? 0 : d.pool
  if (top === 0 && pool === 0) return 'Basic'
  if (top > 50 || pool >= 5000) return 'Enhanced'
  return 'Verified user'
}

/** Six months out, the latest start the API accepts. */
const inSixMonths = () => new Date(Date.now() + 179 * 86_400_000).toISOString().slice(0, 10)

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * The earliest start date as YYYY-MM-DD in local time. A challenge starts at midnight, and the API
 * wants that at least 2 hours away (3 here, so the form doesn't pass and then fail on publish).
 */
const earliestStart = (provider?: Provider) => {
  // Reading challenges are created at least a day ahead (the API checks 24 hours; 25 here for margin).
  const d = new Date(Date.now() + (provider === 'Reading' ? 25 : 3) * 3600_000)
  if (d.getHours() || d.getMinutes() || d.getSeconds() || d.getMilliseconds()) d.setDate(d.getDate() + 1)
  return ymd(d)
}

/** Why the start date can't be used, or null. Checked on the date's own step and again before publishing. */
function startProblem(start: string, provider?: Provider) {
  if (!start) return 'Pick a start date.'
  const min = earliestStart(provider)
  if (start < min)
    return provider === 'Reading'
      ? `Reading challenges are created at least a day before they start. Pick ${new Date(`${min}T00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} or later.`
      : `Pick a start date from ${new Date(`${min}T00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} on, so people have time to join.`
  if (start > inSixMonths()) return 'Pick a start date within the next six months.'
  return null
}

/** GET /challenges/:id, with the fields an edit needs to rebuild the form. */
type EditableChallenge = Challenge & { canManage?: boolean; penaltyStructure?: Preset; forfeitsToFinishers?: boolean }

/** The form as it was filled in, from a published challenge. */
function draftFrom(c: EditableChallenge): Draft {
  const v = c.verification ?? {}
  const g = v.github ?? {}
  return {
    ...initial,
    host: c.org ? c.org.slug ?? 'me' : 'me',
    title: c.title,
    description: c.description,
    category: c.category,
    privacy: c.privacy,
    limit: c.limit ? String(c.limit) : '',
    provider: c.providers[0],
    mode: c.mode,
    duration: c.durationDays,
    required: c.requiredDays ?? c.durationDays,
    target: c.targetCount ?? initial.target,
    start: c.startsAt.slice(0, 10),
    stakeMode: c.stakeMode,
    stake: c.stake || initial.stake,
    range: c.stakeRange ?? initial.range,
    credits: c.currency === 'credits',
    creditPool: c.creditPool ?? 'welcome',
    preset: c.penaltyStructure && c.penaltyStructure in presets ? c.penaltyStructure : initial.preset,
    freeze: c.freeze.allowed,
    freezeDays: c.freeze.days || initial.freezeDays,
    pool: 0,
    forfeits: c.forfeitsToFinishers ?? true,
    chat: c.chatEnabled ?? true,
    gh: { minCommits: g.minCommits ?? 1, minChangedLines: g.minChangedLines ?? 5, languages: g.languages ?? [], paths: g.paths ?? [], repo: g.repo ?? '', countPRs: g.countPullRequests !== false, repoMode: g.ownRepo ? 'own' : g.repo ? 'shared' : 'any', codeOnly: g.codeOnly ?? false, pushedInWindow: g.pushedInWindow ?? false, newFile: g.newFile ?? false, reviewOver: g.reviewOver ?? 0, alsoLeetcode: c.providers.includes('LeetCode') },
    wakaMinutes: v.wakatime?.minMinutes ?? initial.wakaMinutes,
    wakaAlsoGithub: c.providers.includes('WakaTime') && c.providers.includes('GitHub'),
    strict: Boolean(v.strict),
    duoXp: v.duolingo?.minXp ?? initial.duoXp,
    chess: v.chesscom ?? v.lichess ?? initial.chess,
    format: c.format ?? 'group',
    friendsConfirms: v.friends?.minConfirms ?? initial.friendsConfirms,
    checkin: v.checkin ? { mode: v.checkin.place ? 'host' : 'own', place: v.checkin.place ?? null, radiusM: v.checkin.radiusM, minMinutes: v.checkin.minMinutes ?? 0 } : initial.checkin,
    ytUploads: v.youtube?.minUploads ?? initial.ytUploads,
    twitchMinutes: v.twitch?.minMinutes ?? initial.twitchMinutes,
    steam: v.steam ? { appId: String(v.steam.appId), game: v.steam.game ?? '' } : initial.steam,
    todoistTasks: v.todoist?.minTasks ?? initial.todoistTasks,
    post: v.post ? { platforms: v.post.platforms, tag: v.post.tag ?? '', dayNumber: !!v.post.dayNumber } : initial.post,
    lcMin: v.leetcode?.minDifficulty ?? 'Easy',
    lcSource: v.leetcode?.assigned ?? 'any',
    lcList: (v.leetcode?.schedule ?? []).map((day) => day.join(', ')).join('\n'),
    camera: v.camera ?? initial.camera,
    photoInstructions: v.photo?.instructions ?? '',
    reading: readingDraftFrom(v.reading),
    criteria: v.criteria ?? [],
  }
}

export function Create() {
  const [params] = useSearchParams()
  const id = params.get('edit')
  const src = useApiData<EditableChallenge>(id ? `/challenges/${encodeURIComponent(id)}` : null)
  if (!id) return <CreateForm />
  if (src.error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24">
        <RetryPanel onRetry={src.refresh} />
      </div>
    )
  }
  if (!src.data) return <FormPageSkeleton />
  if (!src.data.canManage || src.data.participants > 0 || src.data.status !== 'open') {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold">These rules are locked</h1>
        <p className="mt-3 text-slate">Once someone joins or the challenge starts, nobody can change its rules, the host included. You can still edit the description and banner.</p>
        <Button to={`/c/${src.data.id}`} className="mt-8">
          Back to the challenge
        </Button>
      </div>
    )
  }
  return <CreateForm editing={{ id: src.data.id, draft: draftFrom(src.data) }} />
}

function CreateForm({ editing }: { editing?: { id: string; draft: Draft } }) {
  const ledger = useLedger()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const hosts = useMyOrgs().filter((o) => canManage(o.role))
  // Decide the starting draft once: an organization preset, a saved draft, or a blank one.
  const [boot] = useState(() => {
    if (editing) return { draft: editing.draft, restored: false }
    const host = params.get('host')
    if (host && hosts.some((h) => h.slug === host)) return { draft: { ...initial, host, privacy: 'org' as const }, restored: false }
    const saved = loadDraft()
    return saved ? { draft: saved, restored: true } : { draft: initial, restored: false }
  })
  const [restored, setRestored] = useState(boot.restored)
  const [d, setD] = useState<Draft>(boot.draft)
  const [topUp, setTopUp] = useState(false)
  // The idea picked in this session; nothing is selected until someone picks one.
  const [picked, setPicked] = useState<string | null>(null)
  // Credits only until real money is on: every stake is in credits.
  useEffect(() => {
    if (!ledger.realMoney && !d.credits) setD((v) => ({ ...v, credits: true }))
  }, [ledger.realMoney, d.credits])
  // Drop a pool the challenge can't have any more (e.g. switched to welcome credits or a 1-on-1).
  const canPool = poolAllowed(d, ledger.realMoney)
  useEffect(() => {
    if (!canPool && d.pool > 0) setD((v) => ({ ...v, pool: 0 }))
  }, [canPool, d.pool])
  // Credit pools come from bought credits; USDC pools from the wallet.
  const poolBalance = inCredits(d) ? ledger.creditsBought : ledger.available

  // Autosave, so “you can save and come back” is actually true.
  useEffect(() => {
    if (d !== initial && !editing) saveDraft(d)
  }, [d, editing])
  const [step, setStep] = useState<Step>('Basics')
  const [published, setPublished] = useState(false)
  const [banner, setBanner] = useState<{ file: File; url: string } | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [created, setCreated] = useState<{ id: string; inviteCode?: string } | null>(null)
  // Consent isn't saved with the draft: it's given fresh each time you publish.
  const [agreed, setAgreed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const dir = useRef(1)
  const i = steps.indexOf(step)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  // Reading is checked day by day, never as a total.
  if (d.provider === 'Reading' && d.mode !== 'days') setD((x) => ({ ...x, mode: 'days' }))

  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from('[data-create-step] > *', { x: 24 * dir.current, autoAlpha: 0, duration: 0.4, stagger: 0.04, ease: 'power3.out', clearProps: 'all' })
    },
    { scope: root, dependencies: [step, published] },
  )

  // Why a step can't continue yet, in plain words (null = good to go). The button says so instead of going grey.
  const badRule = d.criteria.findIndex((r) => r.text.trim().length < 5)
  // A saved draft can point at an organization that isn't verified yet.
  const unverifiedHost = d.host !== 'me' ? hosts.find((h) => h.slug === d.host && h.verification !== 'verified') : undefined
  const short = (n: number, min: number) => Math.max(0, min - n)
  const why: Record<Step, string | null> = {
    Basics:
      unverifiedHost
        ? `${unverifiedHost.name} can host challenges once Stake-Sync verifies it (usually within two working days). Choose “Just me” for now.`
        : d.title.trim().length < 4
        ? 'Give it a title of at least 4 characters.'
        : d.description.trim().length < 20
          ? `Add ${short(d.description.trim().length, 20)} more ${short(d.description.trim().length, 20) === 1 ? 'character' : 'characters'} to the description (20 minimum).`
          : null,
    Requirement:
      startProblem(d.start, d.provider) ??
      (d.mode === 'days' ? (d.required > d.duration ? `Days needed (${d.required}) can’t be more than the challenge length (${d.duration}).` : null) : d.target > 0 ? null : 'Set a target above 0.'),
    Rules:
      badRule >= 0
        ? `Rule ${badRule + 1} needs at least 5 characters, or remove it.`
        : d.provider === 'LeetCode' && d.mode === 'days' && d.lcSource === 'list' && !parseProblemList(d.lcList).ok(d.duration)
          ? 'Fix the problem list: it needs a valid problem for each day.'
          : d.provider === 'Reading' && readingProblem(d.reading, d.duration)
            ? readingProblem(d.reading, d.duration)
          : d.provider === 'Steam' && !steamAppId(d.steam.appId)
            ? 'Add the Steam game: paste its store link or app ID.'
            : d.provider === 'Check-in' && d.checkin.mode === 'host' && (!d.checkin.place?.lat || (d.checkin.place.name ?? '').trim().length < 2)
              ? 'Name the place and save its location (tap “I’m here” while you’re there), or let each person pick their own.'
              : null,
    Stake:
      inCredits(d) && !d.creditPool
        ? 'Choose welcome credits or bought credits.'
        : d.stakeMode === 'fixed' && !(d.stake >= MIN_STAKE)
        ? `The stake has to be at least ${cr(MIN_STAKE)}.`
        : d.stakeMode === 'range' && d.range[0] < MIN_STAKE
        ? `The lowest stake has to be at least ${cr(MIN_STAKE)}.`
        : d.stakeMode === 'range' && d.range[0] >= d.range[1]
        ? 'The highest stake has to be more than the lowest.'
        : d.provider === 'Friends' && d.stakeMode !== 'none' && !inCredits(d) && (d.stakeMode === 'range' ? d.range[1] : d.stake) > FRIEND_MAX_STAKE
          ? `Members confirm each other’s days here, so stakes go up to ${cr(FRIEND_MAX_STAKE)}.`
          : null,
    Strikes: null,
    Rewards:
      canPool && d.pool > poolBalance
        ? `Your sponsor pool (${poolText(d)}) is more than your ${inCredits(d) ? 'bought credits' : 'balance'} (${inCredits(d) ? plural(poolBalance, 'credit') : cr(poolBalance)}). Lower it or ${inCredits(d) ? 'buy credits' : 'add money'}.`
        : null,
    Review: unverifiedHost
      ? `${unverifiedHost.name} isn’t verified yet. Go back to Basics and choose “Just me”.`
      : startProblem(d.start, d.provider)
        ? `${startProblem(d.start, d.provider)} Go back to Requirement to change it.`
      : inCredits(d) && !d.creditPool
        ? 'Choose welcome or bought credits. Go back to Stake to pick one.'
      : canPool && d.pool > poolBalance ? `Your sponsor pool is more than your ${inCredits(d) ? 'bought credits' : 'balance'}. Go back to Rewards to lower it.` : !agreed ? 'Tick the box to agree to the challenge rules and terms.' : null,
  }
  const valid = Object.fromEntries(steps.map((s) => [s, why[s] === null])) as Record<Step, boolean>

  /** Continue: go on, or say what's missing. */
  function next() {
    if (why[step]) {
      toast({ tone: 'error', title: 'One more thing', body: why[step]!, inbox: false })
      return
    }
    go(i + 1)
  }

  function go(n: number) {
    dir.current = n > i ? 1 : -1
    setStep(steps[n])
    window.scrollTo({ top: 0, behavior: prefersMotion() ? 'smooth' : 'auto' })
  }

  /** PRD §8 through the API: the rules are fixed and hashed on the server, then the banner uploads. */
  async function publishLive() {
    if (publishing) return
    setPublishing(true)
    try {
      const body = {
        agreeToRules: agreed,
        host: d.host,
        title: d.title.trim(),
        description: d.description.trim(),
        category: d.category,
        privacy: d.format === 'duel' ? 'private' : d.privacy,
        format: d.format,
        ...(d.format === 'duel' ? { limit: 2 } : d.limit ? { limit: Number(d.limit) } : {}),
        providers: draftMatrix(d).providers.map(providerKey),
        verificationConfig: verificationConfig(d),
        requirement: requirementText(d),
        mode: d.mode,
        duration: d.duration,
        ...(d.mode === 'days' ? { required: d.required } : { target: d.target }),
        start: d.start,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        stakeMode: d.stakeMode,
        ...(d.stakeMode === 'fixed' ? { stake: d.stake } : d.stakeMode === 'range' ? { range: d.range } : {}),
        ...(inCredits(d) ? { currency: 'credits', creditPool: d.creditPool } : {}),
        preset: d.preset,
        freeze: d.freeze,
        ...(d.freeze ? { freezeDays: freezeLength(d) } : {}),
        ...(d.pool > 0 && canPool ? { pool: d.pool } : {}),
        forfeits: d.forfeits,
        chat: d.chat,
      }
      if (editing) {
        await api(`/challenges/${encodeURIComponent(editing.id)}/settings`, { method: 'PATCH', body })
        toast({ title: 'Changes saved', body: 'The rules are updated. Your link and invite code still work.' })
        return navigate(`/c/${editing.id}`)
      }
      const c = await api<{ id: string; inviteCode?: string }>('/challenges', { method: 'POST', body })
      if (banner) {
        const form = new FormData()
        form.append('file', banner.file)
        await api(`/challenges/${encodeURIComponent(c.id)}/banner`, { method: 'POST', body: form }).catch(() =>
          toast({ tone: 'error', title: 'Banner didn’t upload', body: 'Your challenge is published; you can add the banner again later.', inbox: false }),
        )
      }
      clearDraft()
      setCreated(c)
      setPublished(true)
      toast({ title: 'Challenge published' })
    } catch (err) {
      toast({ tone: 'error', title: editing ? 'Changes not saved' : 'Couldn’t publish', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setPublishing(false)
    }
  }

  function publish() {
    void publishLive()
  }

  if (published) return <Published d={d} root={root} created={created} />

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <h1 className="text-4xl font-bold sm:text-5xl">{editing ? 'Edit challenge' : 'Create a challenge'}</h1>
      <p className="mt-2 text-lg text-slate">
        {editing ? 'Change anything until the first person joins. After that, the rules are locked for everyone.' : 'Set the goal, how it’s checked and what’s at stake. Your draft saves as you go.'}
      </p>
      {restored && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-cobalt-soft px-4 py-3 text-[15px]">
          <span>We restored the draft you started earlier.</span>
          <button
            type="button"
            className="font-semibold text-cobalt-deep hover:underline"
            onClick={() => {
              clearDraft()
              setD(initial)
              setStep('Basics')
              setRestored(false)
            }}
          >
            Start over
          </button>
        </div>
      )}

      <ol className="mt-8 flex gap-1 overflow-x-auto" aria-label="Steps">
        {steps.map((s, n) => (
          <li key={s} className="min-w-24 flex-1">
            <button
              type="button"
              onClick={() => n < i && go(n)}
              disabled={n > i}
              aria-current={n === i ? 'step' : undefined}
              className="w-full text-left disabled:cursor-default"
            >
              <span className={cx('block h-1 rounded-full', n <= i ? 'bg-cobalt' : 'bg-tile')} />
              <span className={cx('mt-2 block text-sm font-semibold', n === i ? 'text-ink' : n < i ? 'text-cobalt' : 'text-slate')}>
                <span className="tabular">{n + 1}.</span> {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="rounded-3xl bg-surface p-5 sm:p-8">
          <div data-create-step key={step}>
            {step === 'Basics' && (
              <Basics
                d={d}
                set={set}
                hosts={hosts}
                banner={banner}
                onBanner={setBanner}
                picked={picked}
                onIdea={
                  editing
                    ? undefined
                    : (patch) => {
                        setD((x) => ({ ...x, ...patch, criteria: patch.criteria ?? [] }))
                        setPicked(patch.title ?? null)
                      }
                }
                onClearIdea={() => {
                  setD((x) => ({ ...initial, host: x.host, privacy: x.host === 'me' ? initial.privacy : x.privacy }))
                  setPicked(null)
                }}
              />
            )}
            {step === 'Requirement' && <Requirement d={d} set={set} />}
            {step === 'Rules' && <RulesStep d={d} set={set} />}
            {step === 'Stake' && <StakeStep d={d} set={set} realMoney={ledger.realMoney} />}
            {step === 'Strikes' && <StrikesStep d={d} set={set} />}
            {step === 'Rewards' && <Rewards d={d} set={set} available={poolBalance} onAddMoney={() => setTopUp(true)} realMoney={ledger.realMoney} />}
            {step === 'Review' && <Review d={d} available={poolBalance} agreed={agreed} onAgree={setAgreed} />}
          </div>
          <div className="sticky bottom-16 z-10 -mx-5 mt-10 flex items-center justify-between gap-3 rounded-b-3xl border-t border-line bg-surface px-5 py-4 sm:-mx-8 sm:px-8 md:bottom-0">
            <Button variant="ghost" onClick={() => go(i - 1)} disabled={i === 0}>
              Back
            </Button>
            {why[step] && (
              <p role="status" className="min-w-0 flex-1 text-right text-sm text-slate max-sm:hidden">
                {why[step]}
              </p>
            )}
            {step === 'Review' ? (
              <Button onClick={() => (why.Review ? next() : publish())} busy={publishing} className={cx(!valid.Review && 'opacity-60')}>
                {editing ? (publishing ? 'Saving' : 'Save changes') : publishing ? 'Publishing' : 'Publish challenge'}
              </Button>
            ) : (
              <Button onClick={next} className={cx(!valid[step] && 'opacity-60')}>
                Continue
              </Button>
            )}
          </div>
          {why[step] && (
            <p role="status" className="-mt-2 pb-2 text-center text-sm text-slate sm:hidden">
              {why[step]}
            </p>
          )}
        </div>
        <Preview d={d} hosts={hosts} />
      </div>
      {topUp && (inCredits(d) ? <BuyCreditsSheet onClose={() => setTopUp(false)} /> : <AddMoneySheet need={Math.max(0, d.pool - ledger.available)} onClose={() => setTopUp(false)} />)}
    </div>
  )
}

type SetFn = <K extends keyof Draft>(k: K, v: Draft[K]) => void

function StepHead({ title, intro }: { title: string; intro: string }) {
  return (
    <>
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-1 text-slate">{intro}</p>
    </>
  )
}

function Choice({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        'rounded-2xl p-4 text-left ring-1 ring-inset transition-[background-color,box-shadow]',
        on ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'bg-surface ring-line hover:ring-slate',
        className,
      )}
    >
      {children}
    </button>
  )
}

function Basics({
  d,
  set,
  hosts,
  banner,
  onBanner,
  onIdea,
  picked,
  onClearIdea,
}: {
  d: Draft
  set: SetFn
  hosts: MyOrg[]
  banner: { file: File; url: string } | null
  onBanner: (b: { file: File; url: string } | null) => void
  /** Fill the form from a ready-made idea; left out when editing a published challenge. */
  onIdea?: (patch: Partial<Draft>) => void
  /** The idea picked in this session, if any. A restored draft never counts as one. */
  picked?: string | null
  /** Drop the idea and start from a blank form. */
  onClearIdea?: () => void
}) {
  // Ideas on checks that can't run yet (Health needs the mobile app) run on a daily screenshot instead, or aren't offered.
  const comingSoon = useComingSoon()
  const ideas = IDEAS.flatMap((idea) => {
    if (!idea.draft.provider || !comingSoon(idea.draft.provider)) return [idea]
    const draft = asScreenshot(idea.draft)
    return draft ? [{ ...idea, draft }] : []
  })
  const hostOrg = hosts.find((h) => h.slug === d.host)
  const toast = useToast()
  const { session } = useAuth()
  const you = personOf(session)
  function pickBanner(f: File | undefined) {
    if (!f) return
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) return toast({ tone: 'error', title: 'Use a PNG, JPG or WebP image.', inbox: false })
    if (f.size > 8 * 1024 * 1024) return toast({ tone: 'error', title: 'That image is over 8 MB. Try a smaller one.', inbox: false })
    if (banner) URL.revokeObjectURL(banner.url)
    onBanner({ file: f, url: URL.createObjectURL(f) })
  }
  return (
    <div className="space-y-6">
      <StepHead title="The basics" intro="A clear name and a description of what people are signing up for." />
      {onIdea && (
        // min-w-0: a fieldset defaults to min-width: min-content, so the scrolling row would widen the whole page on phones.
        <fieldset className="min-w-0">
          <legend className="text-sm font-semibold">
            Start from an idea <span className="font-normal text-slate">(optional)</span>
          </legend>
          <span className="mt-0.5 block text-sm text-slate">A template fills in the form for you. Or skip it, name your challenge anything and pick how it’s checked.</span>
          {picked && (
            <p role="status" className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-cobalt-soft px-3 py-2 text-sm">
              <span>
                Using “{picked}”, checked by <span className="font-semibold">{providerLabel(d.provider)}</span>. Change the check under “What counts”.
              </span>
              <button type="button" onClick={onClearIdea} className="font-semibold text-cobalt-deep underline">
                Clear
              </button>
            </p>
          )}
          <div className="-mx-4 mt-2.5 grid snap-x auto-cols-[15.5rem] grid-flow-col gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid-flow-row sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3 2xl:grid-cols-4">
            {ideas.map((idea) => {
              const on = picked === idea.draft.title
              return (
                <button
                  key={idea.draft.title}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onIdea(idea.draft)}
                  className={cx(
                    'flex snap-start items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset transition-[background-color,box-shadow] active:scale-[0.99]',
                    on ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'bg-surface ring-line hover:ring-slate',
                  )}
                >
                  <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', on ? 'bg-surface' : 'bg-ground')}>
                    <ProviderMark provider={idea.draft.provider!} size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">{idea.draft.title}</span>
                    <span className="block truncate text-sm text-slate">{ideaSummary(idea.draft)}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="text-sm font-semibold">Host as</legend>
        <span className="mt-0.5 block text-sm text-slate">Organization challenges appear on its dashboard and can be limited to its members.</span>
        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
          <Choice
            on={d.host === 'me'}
            onClick={() => {
              set('host', 'me')
              if (d.privacy === 'org') set('privacy', 'public')
            }}
            className="flex items-center gap-3"
          >
            <Avatar person={you} size={32} />
            <span>
              <span className="block font-semibold">Just me</span>
              <span className="text-sm text-slate">A personal challenge</span>
            </span>
          </Choice>
          {hosts.map((h) => {
            // Organizations can host once Stake-Sync has verified them; say so here, not at publish.
            const pending = h.verification !== 'verified'
            return (
              <Choice
                key={h.slug}
                on={d.host === h.slug}
                onClick={() => (pending ? undefined : set('host', h.slug))}
                className={cx('flex items-center gap-3', pending && 'cursor-not-allowed opacity-60')}
              >
                <Avatar person={h.person} size={32} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{h.name}</span>
                  <span className="text-sm text-slate">
                    {pending ? 'Waiting for Stake-Sync to verify it' : `${h.role}, ${h.members.toLocaleString('en-US')} members`}
                  </span>
                </span>
              </Choice>
            )
          })}
        </div>
      </fieldset>
      <Field label="Challenge name" hint={onIdea ? 'Name it anything. We’ll suggest a category and how it’s checked.' : undefined}>
        <input value={d.title} onChange={(e) => set('title', e.target.value)} maxLength={60} placeholder="e.g. 100 days of Spanish, FIFA ranked grind" className={inputClass} />
      </Field>
      {onIdea && <NameSuggestion d={d} set={set} />}
      <Field label="Description" hint="What counts, what doesn’t, and who it’s for. At least 20 characters.">
        <textarea
          value={d.description}
          onChange={(e) => set('description', e.target.value)}
          rows={4}
          placeholder="Ship real Rust code every day for a month. Any public repository counts…"
          className={cx(inputClass, 'resize-y')}
        />
      </Field>
      <Field label="Banner image" hint="Optional. Shown at the top of the challenge. A wide image works best (PNG, JPG or WebP, up to 8 MB).">
        {banner ? (
          <div className="relative overflow-hidden rounded-2xl">
            <img src={banner.url} alt="" className="aspect-[3/1] w-full object-cover" />
            <Button
              size="sm"
              variant="secondary"
              className="absolute top-2 right-2"
              onClick={() => {
                URL.revokeObjectURL(banner.url)
                onBanner(null)
              }}
            >
              Remove
            </Button>
          </div>
        ) : (
          <label className="flex aspect-[3/1] cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-line bg-ground text-[15px] font-semibold text-slate hover:border-slate">
            Choose an image
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(e) => {
                pickBanner(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        )}
      </Field>
      <fieldset>
        <legend className="text-sm font-semibold">Category</legend>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={d.category === c}
              onClick={() => set('category', c)}
              className={cx(
                'h-9 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors',
                d.category === c ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate',
              )}
            >
              {c}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-semibold">Format</legend>
        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
          <Choice on={d.format === 'group'} onClick={() => set('format', 'group')} className="flex items-start gap-3">
            <Users size={22} className="mt-0.5 shrink-0 text-cobalt" />
            <span>
              <span className="block font-semibold">Group</span>
              <span className="text-sm text-slate">Open to as many people as you like, with a leaderboard</span>
            </span>
          </Choice>
          <Choice
            on={d.format === 'duel'}
            onClick={() => {
              set('format', 'duel')
              set('privacy', 'private')
            }}
            className="flex items-start gap-3"
          >
            <Swords size={22} className="mt-0.5 shrink-0 text-cobalt" />
            <span>
              <span className="block font-semibold">1 on 1</span>
              <span className="text-sm text-slate">You against one friend, joined with your code. Whoever has more verified days takes the other stake, less Stake-Sync’s 20% of the winnings. A draw returns both</span>
            </span>
          </Choice>
        </div>
      </fieldset>
      {d.format === 'group' && (
      <fieldset>
        <legend className="text-sm font-semibold">Who can join</legend>
        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3">
          {(
            [
              ['public', 'Anyone', 'Listed in Explore'],
              ['private', 'Private', 'Only you and people you share the link with'],
              ['org', 'Members only', hostOrg ? `${hostOrg.name} members` : 'Host as an organization first'],
            ] as const
          ).map(([v, t, s]) => (
            <Choice
              key={v}
              on={d.privacy === v}
              onClick={() => v !== 'org' || hostOrg ? set('privacy', v) : undefined}
              className={cx(v === 'org' && !hostOrg && 'cursor-not-allowed opacity-50')}
            >
              <span className="block font-semibold">{t}</span>
              <span className="text-sm text-slate">{s}</span>
            </Choice>
          ))}
        </div>
      </fieldset>
      )}
      {d.format === 'group' && (
        <Field label="Participant limit" hint="Optional. Leave empty for no limit.">
          <input
            inputMode="numeric"
            value={d.limit}
            onChange={(e) => set('limit', e.target.value.replace(/\D/g, ''))}
            placeholder="No limit"
            className={cx(inputClass, 'max-w-48')}
          />
        </Field>
      )}
      <div className="flex items-start justify-between gap-6 rounded-2xl bg-ground p-4">
        <div>
          <div className="font-semibold">Group chat</div>
          <p className="mt-1 text-sm text-slate">
            {d.chat ? 'Members can message each other, share photos and cheer each other on.' : 'No chat. Members still see the leaderboard and their own progress.'} You can change this later.
          </p>
        </div>
        <Toggle checked={d.chat} onChange={(v) => set('chat', v)} label="Group chat" />
      </div>
    </div>
  )
}

/** Where people check in: one place the host saves now, or each person's own. */
function CheckinSettings({ d, set }: { d: Draft; set: SetFn }) {
  const toast = useToast()
  const [locating, setLocating] = useState(false)
  const ci = d.checkin
  const put = (patch: Partial<Draft['checkin']>) => set('checkin', { ...ci, ...patch })

  function here() {
    if (!navigator.geolocation) return toast({ tone: 'error', title: 'This browser can’t share your location.', inbox: false })
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        put({ place: { name: ci.place?.name || '', lat: pos.coords.latitude, lng: pos.coords.longitude } })
        toast({ title: 'Location saved', body: `Accurate to about ${Math.round(pos.coords.accuracy)} m.`, inbox: false })
      },
      () => {
        setLocating(false)
        toast({ tone: 'error', title: 'We couldn’t get your location', body: 'Allow location for this site in your browser settings, then try again.', inbox: false })
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }

  return (
    <div className="mt-5 space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        <Choice on={ci.mode === 'own'} onClick={() => put({ mode: 'own' })}>
          <span className="block font-semibold">Each person’s own place</span>
          <span className="text-sm text-slate">Their gym or library. They save it after joining, and it locks at the first check-in</span>
        </Choice>
        <Choice on={ci.mode === 'host'} onClick={() => put({ mode: 'host' })}>
          <span className="block font-semibold">One place for everyone</span>
          <span className="text-sm text-slate">A campus, a church, a club. Go there and save it</span>
        </Choice>
      </div>
      {ci.mode === 'host' && (
        <div className="grid grid-cols-[minmax(0,1fr)] max-w-xl gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <Field label="Place name">
            <input value={ci.place?.name ?? ''} maxLength={80} onChange={(e) => put({ place: { lat: ci.place?.lat ?? 0, lng: ci.place?.lng ?? 0, ...ci.place, name: e.target.value } })} placeholder="e.g. Unilag Sports Centre" className={inputClass} />
          </Field>
          <Button variant="secondary" busy={locating} onClick={here}>
            <Crosshair size={16} /> {ci.place?.lat ? 'Update location' : 'I’m here: save location'}
          </Button>
        </div>
      )}
      {ci.mode === 'host' && ci.place && !ci.place.lat && <p className="text-sm text-slate">Go to the place and tap “I’m here” to save its location.</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] max-w-xl gap-4 sm:grid-cols-2">
        <Field label="How close counts">
          <Select label="How close counts" value={String(ci.radiusM)} onChange={(v) => put({ radiusM: Number(v) })} options={[100, 150, 250, 500].map((n) => ({ value: String(n), label: `Within ${n} m` }))} />
        </Field>
        <Field label="Time there">
          <Select
            label="Time there"
            value={String(ci.minMinutes)}
            onChange={(v) => put({ minMinutes: Number(v) })}
            options={[0, 30, 45, 60, 90].map((n) => ({ value: String(n), label: n ? `Check out after ${n} min` : 'Just check in' }))}
          />
        </Field>
      </div>
    </div>
  )
}

/** Words people search with that aren't in a provider's name or description. */
const SEARCH_WORDS: Partial<Record<Provider, string>> = {
  Friends: 'friends friend buddy accountability partner confirm vouch rizz prayer pray anything honour honor',
  'Check-in': 'gym location place library church mosque office class attend attendance show up check in',
  YouTube: 'youtube video videos shorts vlog upload creator channel',
  Twitch: 'twitch stream streaming live',
  Steam: 'steam pc game games gaming achievements backlog',
  Todoist: 'todoist tasks to-do todo list productivity',
  GitHub: 'git commits code coding open source repo',
  Solana: 'web3 crypto blockchain onchain wallet dapp',
  LeetCode: 'dsa algorithms interview leet',
  Codeforces: 'competitive programming cp contest',
  WakaTime: 'coding time hours editor vscode',
  Duolingo: 'language languages spanish french german japanese learn streak',
  'Chess.com': 'chess',
  Lichess: 'chess',
  Post: 'x twitter tweet linkedin bluesky tiktok social media post posting content creator 100 days build in public',
  Camera: 'push-ups pushups squats sit-ups situps workout gym exercise reps',
  Health: 'steps walk walking run running strava fitbit garmin apple watch nike fitness distance',
  Photo: 'photo screenshot picture instagram reels youtube shorts snapchat anything else',
  Reading: 'read reading book books textbook pdf study novel pages exam',
}

const providerLabel = (p: Provider) => ({ Post: 'Social post', Friends: 'Friend check', 'Check-in': 'Location check-in' } as Partial<Record<Provider, string>>)[p] ?? p

/** The picker, grouped by what people want to do. Developer tools go last. */
const GROUPS: { title: string; providers: Provider[]; categories: Category[] }[] = [
  { title: 'Fitness and showing up', providers: ['Health', 'Camera', 'Check-in'], categories: ['Fitness'] },
  { title: 'Learning', providers: ['Reading', 'Duolingo'], categories: ['Learning', 'Languages'] },
  { title: 'Gaming', providers: ['Chess.com', 'Lichess', 'Steam'], categories: ['Gaming'] },
  { title: 'Creators and social', providers: ['Post', 'YouTube', 'Twitch'], categories: ['Content Creation', 'Social', 'Writing'] },
  { title: 'Productivity', providers: ['Todoist'], categories: ['Productivity'] },
  { title: 'Anything else', providers: ['Friends', 'Photo'], categories: ['Lifestyle'] },
  { title: 'For developers', providers: ['GitHub', 'LeetCode', 'Codeforces', 'WakaTime', 'Solana'], categories: ['Coding', 'Web3', 'Building'] },
]

function ProviderChoice({ p, d, set, soon }: { p: Provider; d: Draft; set: SetFn; soon?: boolean }) {
  const screenshot = SCREENSHOT_INSTEAD[p]
  // Switched off, but a daily screenshot proves the same thing: picking it sets up photo proof.
  if (soon && screenshot)
    return (
      <Choice
        on={d.provider === 'Photo' && d.photoInstructions === screenshot}
        onClick={() => {
          set('provider', 'Photo')
          set('photoInstructions', screenshot)
        }}
        className="flex items-start gap-3"
      >
        <ProviderMark provider={p} size={22} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {providerLabel(p)} <ComingSoonTag />
          </span>
          <span className="text-sm text-slate">Use a daily screenshot for now: {screenshot.charAt(0).toLowerCase() + screenshot.slice(1)}</span>
        </span>
      </Choice>
    )
  if (soon)
    return (
      <div aria-disabled="true" className="flex items-start gap-3 rounded-2xl bg-surface p-4 opacity-70">
        <ProviderMark provider={p} size={22} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2 font-semibold">
            {providerLabel(p)} <ComingSoonTag />
          </span>
          <span className="text-sm text-slate">{templates[p].ideas}</span>
        </span>
      </div>
    )
  return (
    <Choice on={d.provider === p} onClick={() => set('provider', p)} className="flex items-start gap-3">
      <ProviderMark provider={p} size={22} />
      <span>
        <span className="block font-semibold">{providerLabel(p)}</span>
        <span className="text-sm text-slate">{templates[p].ideas}</span>
      </span>
    </Choice>
  )
}

/**
 * Search the ways progress can be checked. When nothing fits, people can still run the challenge
 * on photo proof and ask for the app, so we know what to build next.
 */
function ProviderPicker({ d, set }: { d: Draft; set: SetFn }) {
  const toast = useToast()
  const [q, setQ] = useState('')
  const [requested, setRequested] = useState<Record<string, number | 'sending'>>({})
  // Steam and Twitch need keys on the server; until they're set, they show as coming soon.
  const comingSoon = useComingSoon()
  const offered = PROVIDERS
  const query = q.trim().toLowerCase()
  const words = query.split(/\s+/).filter(Boolean)
  const shown = words.length
    ? offered.filter((p) => {
        const hay = `${p} ${providerLabel(p)} ${templates[p].ideas} ${SEARCH_WORDS[p] ?? ''}`.toLowerCase()
        return words.every((w) => hay.includes(w))
      })
    : offered
  // The creator's category goes first.
  const groups = [...GROUPS]
    .sort((a, b) => Number(b.categories.includes(d.category)) - Number(a.categories.includes(d.category)))
    .map((g) => ({ ...g, providers: g.providers.filter((p) => offered.includes(p)) }))
    .filter((g) => g.providers.length)
  // A name that is exactly a supported app needs no request.
  const exact = offered.filter((p) => !comingSoon(p)).some((p) => [p, providerLabel(p)].some((n) => n.toLowerCase().replace(/[^a-z0-9]/g, '') === query.replace(/[^a-z0-9]/g, '')))
  const name = q.trim().replace(/\s+/g, ' ').slice(0, 40)
  const state = requested[name.toLowerCase()]
  // Coming-soon matches can't be picked, so they don't stop the screenshot fallback below.
  const usable = shown.filter((p) => !comingSoon(p)).length

  async function request() {
    const key = name.toLowerCase()
    setRequested((r) => ({ ...r, [key]: 'sending' }))
    try {
      const r = await api<{ people: number }>('/integrations/requests', { method: 'POST', body: { name } })
      setRequested((s) => ({ ...s, [key]: r.people }))
      toast({ title: `${name} requested`, body: 'We build the most-requested apps first.', inbox: false })
    } catch (err) {
      setRequested((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== key)))
      toast({ tone: 'error', title: err instanceof ApiError ? err.message : 'We couldn’t send that. Please try again.', inbox: false })
    }
  }

  function choosePhoto() {
    set('provider', 'Photo')
    set('photoInstructions', `A screenshot from ${name} showing today’s progress, with the date visible`)
    setQ('')
  }

  return (
    <fieldset>
      <legend className="text-sm font-semibold">Verified by</legend>
      <label className="relative mt-2.5 block">
        <span className="sr-only">Search apps</span>
        <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search apps: Strava, LinkedIn, chess, steps…"
          maxLength={40}
          className={cx(inputClass, 'pl-11')}
        />
      </label>
      {words.length > 0 && shown.length > 0 && (
        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
          {shown.map((p) => (
            <ProviderChoice key={p} p={p} d={d} set={set} soon={comingSoon(p)} />
          ))}
        </div>
      )}
      {!words.length &&
        groups.map((g) => (
          <div key={g.title} className="mt-5">
            <h3 className="font-sans text-xs font-semibold text-slate">{g.title}</h3>
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
              {g.providers.map((p) => (
                <ProviderChoice key={p} p={p} d={d} set={set} soon={comingSoon(p)} />
              ))}
            </div>
          </div>
        ))}
      {name.length >= 2 && !exact && (
        <div className={cx('rounded-2xl bg-surface p-4', shown.length ? 'mt-3' : 'mt-2.5')}>
          <p className="text-[15px] font-semibold">{usable ? `Looking for ${name} itself?` : `${name} isn’t checked automatically yet`}</p>
          <p className="mt-1 text-sm text-slate">
            {usable
              ? 'If none of these fit, ask for it. We build the most-requested apps first.'
              : 'You can still run this challenge today with a daily screenshot that’s reviewed, and ask us to add it.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {!usable && (
              <Button size="sm" onClick={choosePhoto}>
                Use screenshot proof
              </Button>
            )}
            {typeof state === 'number' ? (
              <span className="inline-flex h-9 items-center gap-1.5 text-sm font-semibold text-calm">
                <Check size={16} strokeWidth={3} /> Requested{state > 1 ? ` · ${state} people want this` : ''}
              </span>
            ) : (
              <Button size="sm" variant="secondary" busy={state === 'sending'} onClick={() => void request()}>
                Request {name}
              </Button>
            )}
          </div>
        </div>
      )}
    </fieldset>
  )
}

/** "Looks like Languages, checked with Duolingo, 100 days": one tap to use it, never applied on its own. */
function NameSuggestion({ d, set }: { d: Draft; set: SetFn }) {
  const [dismissed, setDismissed] = useState('')
  const comingSoon = useComingSoon()
  let s = suggestFromName(d.title, d.description)
  // Steam, Twitch and Health may not be switched on yet; suggest a screenshot instead.
  if (s?.provider && comingSoon(s.provider)) {
    s = asScreenshot(s) ?? { ...s, provider: 'Photo', photoInstructions: 'A screenshot showing today’s progress, with the date visible' }
  }
  if (!s || dismissed === d.title) return null
  // Only show what would actually change.
  const changes = (Object.keys(s) as (keyof Draft)[]).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(d[k]))
  if (!changes.some((k) => ['category', 'provider', 'duration', 'post', 'camera', 'format'].includes(k))) return null
  const parts = [
    s.format === 'duel' && '1 on 1',
    s.category,
    s.provider && (s.provider === 'Photo' ? 'checked with a daily photo' : s.provider === 'Friends' ? 'confirmed by friends' : s.provider === 'Check-in' ? 'checked by location' : s.provider === 'Post' ? `checked from your posts${s.post?.tag ? ` with ${s.post.tag}` : ''}` : `checked with ${s.provider}`),
    s.duration && plural(s.duration, 'day'),
  ].filter(Boolean)
  return (
    <div className="-mt-3 flex flex-col gap-3 rounded-2xl bg-cobalt-soft p-3 pl-4 ring-1 ring-cobalt/40 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {s.provider && (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface">
            <ProviderMark provider={s.provider} size={18} />
          </span>
        )}
        <p className="min-w-0 flex-1 text-[15px]">
          <span className="font-semibold">Suggested:</span> {parts.join(' · ')}
        </p>
      </div>
      <span className="flex shrink-0 gap-2 sm:justify-end">
        <Button
          size="sm"
          onClick={() => {
            changes.forEach((k) => set(k, s[k] as never))
            // Once used, later edits to the category or check are the creator's call; don't suggest again for this name.
            setDismissed(d.title)
          }}
        >
          Use this
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setDismissed(d.title)}>
          No thanks
        </Button>
      </span>
    </div>
  )
}

function Requirement({ d, set }: { d: Draft; set: SetFn }) {
  const t = templates[d.provider]
  return (
    <div className="space-y-6">
      <StepHead title="What counts, and how it’s checked" intro="Pick the tool that proves progress. Requirements come from templates so they measure real work." />
      <ProviderPicker d={d} set={set} />
      <fieldset>
        <legend className="text-sm font-semibold">Measure</legend>
        <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
          <Choice on={d.mode === 'days'} onClick={() => set('mode', 'days')}>
            <span className="block font-semibold">Active days</span>
            <span className="text-sm text-slate">{t.days} on enough days</span>
          </Choice>
          {d.provider !== 'Reading' && (
            <Choice on={d.mode === 'count'} onClick={() => set('mode', 'count')}>
              <span className="block font-semibold">A total</span>
              <span className="text-sm text-slate">A number of {unitOf(d)} by the end</span>
            </Choice>
          )}
        </div>
      </fieldset>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
        <Field label="Length">
          <Select
            label="Length"
            value={String(d.duration)}
            onChange={(v) => {
              const n = Number(v)
              set('duration', n)
              if (d.required > n) set('required', Math.round(n * 0.85))
            }}
            options={LENGTHS.map((n) => ({ value: String(n), label: plural(n, 'day') }))}
          />
        </Field>
        <Field label="Starts">
          <DatePicker label="Starts" value={d.start} min={earliestStart(d.provider)} max={inSixMonths()} onChange={(v) => set('start', v)} />
        </Field>
      </div>
      {d.mode === 'days' ? (
        <Field label={`Days needed: ${d.required} of ${d.duration}`}>
          <input
            type="range"
            min={Math.ceil(d.duration / 2)}
            max={d.duration}
            value={d.required}
            onChange={(e) => set('required', Number(e.target.value))}
            className="w-full accent-[var(--color-cobalt)]"
          />
        </Field>
      ) : (
        <Field label={`Target (${unitOf(d)})`}>
          <input
            inputMode="numeric"
            value={d.target}
            onChange={(e) => set('target', Number(e.target.value.replace(/\D/g, '')) || 0)}
            className={cx(inputClass, 'max-w-48')}
          />
        </Field>
      )}
      <div className="rounded-2xl bg-ground p-4 text-[15px]">
        <span className="text-slate">Requirement: </span>
        <span className="font-semibold">{requirementText(d)}</span>
      </div>
    </div>
  )
}

/** Quick picks for a fixed stake; any whole amount from MIN_STAKE up can be typed instead. */
const STAKE_PRESETS = [5, 10, 20, 50]
/** Smallest stake (the server enforces the same). */
const MIN_STAKE = 1

function StakeStep({ d, set, realMoney }: { d: Draft; set: SetFn; realMoney: boolean }) {
  const [other, setOther] = useState(() => !STAKE_PRESETS.includes(d.stake))
  return (
    <div className="space-y-6">
      <StepHead title="What’s at stake" intro="Stakes are in credits and come back to everyone who finishes. They’re locked to this challenge’s rules until it settles." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3">
        {(
          [
            ['none', 'No stake', 'Free to join'],
            ['fixed', 'Fixed', 'Same for everyone'],
            ['range', 'Choose your own', 'Within your limits'],
          ] as const
        ).map(([v, t, s]) => (
          <Choice key={v} on={d.stakeMode === v} onClick={() => set('stakeMode', v)}>
            <span className="block font-semibold">{t}</span>
            <span className="text-sm text-slate">{s}</span>
          </Choice>
        ))}
      </div>
      {d.stakeMode !== 'none' && (
        <fieldset>
          <legend className="text-sm font-semibold">Paid in</legend>
          <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            {realMoney ? (
              <Choice on={!d.credits} onClick={() => set('credits', false)}>
                <span className="block font-semibold">On-chain USDC</span>
                <span className="text-sm text-slate">USDC stakes in an on-chain escrow</span>
              </Choice>
            ) : (
              <div aria-disabled className="rounded-2xl p-4 opacity-60">
                <span className="block font-semibold">
                  On-chain USDC <span className="ml-1 text-xs text-gold-ink">Coming soon</span>
                </span>
                <span className="text-sm text-slate">USDC stakes in an on-chain escrow</span>
              </div>
            )}
            <Choice on={Boolean(d.credits)} onClick={() => set('credits', true)}>
              <span className="block font-semibold">Credits</span>
              <span className="text-sm text-slate">{FEES.joinPct}% joining fee; finishers split {100 - FEES.platformSharePct}% of forfeits</span>
            </Choice>
          </div>
        </fieldset>
      )}
      {inCredits(d) && (
        <fieldset>
          <legend className="text-sm font-semibold">Which credits</legend>
          <p className="mt-0.5 text-sm text-slate">Everyone stakes the same kind. The two never mix.</p>
          <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
            <Choice on={d.creditPool === 'welcome'} onClick={() => set('creditPool', 'welcome')}>
              <CreditPill kind="welcome" />
              <span className="mt-1.5 block text-sm text-slate">Free play money. Winnings stay welcome credits</span>
            </Choice>
            <Choice on={d.creditPool === 'bought'} onClick={() => set('creditPool', 'bought')}>
              <CreditPill kind="bought" />
              <span className="mt-1.5 block text-sm text-slate">Bought with naira or USDC. Winnings can be withdrawn, and joiners need a checked account</span>
            </Choice>
          </div>
        </fieldset>
      )}
      {d.stakeMode === 'fixed' && (
        <fieldset>
          <legend className="text-sm font-semibold">Stake amount, in credits</legend>
          <p className="mt-0.5 text-sm text-slate">Minimum {cr(MIN_STAKE)} per person.</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {STAKE_PRESETS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={!other && d.stake === n}
                onClick={() => {
                  setOther(false)
                  set('stake', n)
                }}
                className={cx(
                  'h-12 min-w-20 rounded-xl px-4 font-display text-lg font-semibold tabular ring-1 ring-inset',
                  !other && d.stake === n ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate',
                )}
              >
                {crNum(n)}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={other}
              onClick={() => setOther(true)}
              className={cx('h-12 min-w-20 rounded-xl px-4 text-base font-semibold ring-1 ring-inset', other ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate')}
            >
              Other
            </button>
          </div>
          {other && (
            <label className="mt-3 block max-w-48">
              <span className="sr-only">Stake amount in credits</span>
              <span className="relative block">
                                <input
                  inputMode="numeric"
                  autoFocus
                  placeholder={String(MIN_STAKE)}
                  value={d.stake || ''}
                  onChange={(e) => set('stake', Number(e.target.value.replace(/\D/g, '').slice(0, 6)) || 0)}
                  aria-invalid={d.stake < MIN_STAKE}
                  className={cx(inputClass, 'pr-20 font-display text-lg font-semibold tabular')}
                />
                <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm font-semibold text-slate">credits</span>
              </span>
            </label>
          )}
        </fieldset>
      )}
      {d.stakeMode === 'range' && (
        <div className="grid max-w-md grid-cols-2 gap-4">
          <Field label="Minimum">
            <input inputMode="numeric" value={d.range[0]} onChange={(e) => set('range', [Number(e.target.value.replace(/\D/g, '')) || 0, d.range[1]])} className={inputClass} />
          </Field>
          <Field label="Maximum">
            <input inputMode="numeric" value={d.range[1]} onChange={(e) => set('range', [d.range[0], Number(e.target.value.replace(/\D/g, '')) || 0])} className={inputClass} />
          </Field>
          {d.range[0] >= d.range[1] && <p className="col-span-2 text-sm text-miss">The maximum has to be more than the minimum.</p>}
        </div>
      )}
      <div className="rounded-2xl bg-ground p-4 text-[15px]">
        Participants will need <span className="font-semibold">{verificationLevel(d)}</span> verification. Higher stakes and pools need
        stronger checks to keep things fair.
      </div>
    </div>
  )
}

function StrikesStep({ d, set }: { d: Draft; set: SetFn }) {
  return (
    <div className="space-y-6">
      <StepHead title="Strikes and freezes" intro="Pick one of the approved structures. Free strikes always come before any penalty." />
      <div className="grid gap-2">
        {(Object.keys(presets) as Preset[]).map((k) => {
          const p = presets[k]
          const free = freeStrikes(d, k)
          return (
            <Choice key={k} on={d.preset === k} onClick={() => set('preset', k)} className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <span>
                <span className="block font-semibold">{p.name}</span>
                <span className="text-sm text-slate">
                  {free} free {free === 1 ? 'strike' : 'strikes'}, then {p.penalties.join('%, ')}% of the stake. {p.note}.
                </span>
              </span>
              <Strikes total={free} used={0} size={18} />
            </Choice>
          )
        })}
      </div>
      {isShort(d) && <p className="text-sm text-slate">Challenges shorter than {SHORT_CHALLENGE_DAYS} days get at most 1 free strike and a 1-day freeze.</p>}
      {d.stakeMode === 'none' && (
        <p className="text-sm text-slate">
          With no stake, penalties don’t apply. Once the free strikes are used, the next miss takes a participant out of the challenge.
          {d.mode === 'days' && ` They need ${neededDays(d)} of ${plural(d.duration, 'day')}.`}
        </p>
      )}
      <div className="flex items-start justify-between gap-6 rounded-2xl bg-ground p-4">
        <div>
          <div className="flex items-center gap-2 font-semibold">
            <Snowflake size={17} className="text-cobalt" /> Allow an emergency freeze
          </div>
          <p className="mt-1 text-sm text-slate">One per person. Can’t be used after a day is already missed.</p>
          {d.freeze && !isShort(d) && (
            <label className="mt-3 flex items-center gap-3 text-sm">
              Up to
              <Select
                look="compact"
                label="Freeze length"
                value={String(d.freezeDays)}
                onChange={(v) => set('freezeDays', Number(v))}
                options={[1, 2, 3, 5, 7].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'day' : 'days'}` }))}
              />
            </label>
          )}
        </div>
        <Toggle checked={d.freeze} onChange={(v) => set('freeze', v)} label="Allow an emergency freeze" />
      </div>
    </div>
  )
}

function Rewards({ d, set, available, onAddMoney, realMoney }: { d: Draft; set: SetFn; available: number; onAddMoney: () => void; realMoney: boolean }) {
  const over = d.pool > available
  const credits = inCredits(d)
  // Why there's no pool here, if there can't be one.
  const none =
    d.format === 'duel'
      ? '1-on-1s don’t have a sponsor pool: the winner takes the other person’s stake.'
      : credits && d.creditPool !== 'bought'
        ? d.creditPool === 'welcome'
          ? 'Welcome-credit challenges don’t have a sponsor pool. To add one, choose bought credits on the Stake step.'
          : 'Choose bought credits on the Stake step to add a sponsor pool.'
        : !credits && !realMoney
          ? 'Sponsor pools are paid in bought credits. Set a stake in bought credits on the Stake step to add one.'
          : null
  return (
    <div className="space-y-6">
      <StepHead title="Rewards" intro="Finishers always get their stake back. Add a sponsor pool to give them something extra." />
      {none ? (
        <p className="rounded-2xl bg-ground p-4 text-[15px]">{none}</p>
      ) : (
        <>
          <Field
            label="Sponsor pool"
            hint={
              credits
                ? `Paid from your bought credits when you publish. You have ${plural(available, 'bought credit')}.${d.host !== 'me' ? ` Organizations add a ${FEES.orgSponsorPct}% fee on top.` : ''} If nobody finishes or you cancel, it comes back to you.`
                : `Funded from your balance when you publish. You have ${cr(available)}.`
            }
          >
            <div className="relative max-w-64">
              <input
                inputMode="numeric"
                value={d.pool || ''}
                onChange={(e) => set('pool', Number(e.target.value.replace(/\D/g, '')) || 0)}
                placeholder="0"
                aria-label="Sponsor pool in credits"
                aria-invalid={over}
                className={cx(inputClass, 'font-display text-lg font-semibold tabular', 'pr-20', over && 'ring-miss')}
              />
              <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm font-semibold text-slate">credits</span>
            </div>
          </Field>
          {over && (
            <p className="-mt-3 text-sm text-miss">
              That’s more than your {credits ? 'bought credits' : 'balance'}.{' '}
              <button type="button" onClick={onAddMoney} className="font-semibold underline">
                {credits ? 'Buy credits' : 'Add money'}
              </button>{' '}
              or lower the pool.
            </p>
          )}
          {credits ? (
            <p className="text-sm text-slate">Split equally between everyone who finishes, and paid as bought credits they can withdraw.</p>
          ) : (
          <fieldset>
            <legend className="text-sm font-semibold">How the pool is split</legend>
            <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
              <Choice on={d.split === 'equal'} onClick={() => set('split', 'equal')}>
                <span className="block font-semibold">Equal shares</span>
                <span className="text-sm text-slate">Everyone who finishes gets the same</span>
              </Choice>
              <Choice on={d.split === 'weighted'} onClick={() => set('split', 'weighted')}>
                <span className="block font-semibold">By verified progress</span>
                <span className="text-sm text-slate">More consistent finishers earn more, capped</span>
              </Choice>
            </div>
          </fieldset>
          )}
        </>
      )}
      {d.stakeMode !== 'none' && (
        <div className="flex items-start justify-between gap-6 rounded-2xl bg-ground p-4">
          <div>
            <div className="font-semibold">Share forfeited stakes with finishers</div>
            <p className="mt-1 text-sm text-slate">Only where local rules allow. Otherwise forfeits are returned.</p>
          </div>
          <Toggle checked={d.forfeits} onChange={(v) => set('forfeits', v)} label="Share forfeited stakes with finishers" />
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ Rules */

/** Ready-made extra rules, so creators see what a good, checkable rule looks like. */
const RULE_IDEAS: Record<Category, string[]> = {
  Coding: ['Write tests for new code', 'Push a short devlog to the README each week', 'No AI-generated commits'],
  Web3: ['Deploy to devnet before mainnet', 'Share the program address in chat', 'Write one test per instruction'],
  Fitness: ['Show the workout screen with today’s date', 'Stretch for 10 minutes', 'Post your weekly total'],
  Learning: ['Photo of today’s page or lesson screen', 'Write a three-line summary', 'Finish one module each week'],
  Building: ['Photo of today’s progress', 'Share a demo link by the end', 'Post a weekly update'],
  Writing: ['Screenshot of today’s word count', 'Publish one post each week', 'No AI-written text'],
  'Content Creation': ['Link to today’s post', 'Publish one long piece each week', 'Reply to comments'],
  Productivity: ['Photo of today’s finished task list', 'Plan tomorrow before 10 pm', 'Weekly review each Sunday'],
  Gaming: ['Post your best game of the week in chat', 'No playing after midnight', 'Review one lost game each week'],
  Languages: ['Say one sentence out loud in the chat', 'Learn five new words a day', 'One conversation with a native speaker each week'],
  Social: ['Start one real conversation with someone new', 'Put your phone away at dinner', 'Text one old friend each week'],
  Lifestyle: ['Photo outside with today’s date', 'Bed before midnight', 'No doom-scrolling before noon'],
}

/** The verification matrix editor: what's checked automatically, extra rules, and a live preview. */
function RulesStep({ d, set }: { d: Draft; set: SetFn }) {
  const postSoon = usePostComingSoon()
  const gh = d.gh
  const setGh = (patch: Partial<Draft['gh']>) => set('gh', { ...gh, ...patch })
  const [path, setPath] = useState('')
  const criteria = d.criteria
  const setRule = (i: number, patch: Partial<Criterion>) =>
    set(
      'criteria',
      criteria.map((r, j) => {
        if (j !== i) return r
        const next = { ...r, ...patch }
        // Rules on trust can't be enforced, so they can't decide whether a day counts.
        return next.check === 'self' ? { ...next, required: false } : next
      }),
    )
  const addRule = (text = '') => set('criteria', [...criteria, { text, frequency: d.mode === 'days' ? 'daily' : 'total', check: d.provider === 'Photo' ? 'photo' : 'self', required: d.provider === 'Photo' }])
  const preview = draftMatrix(d)

  return (
    <div className="space-y-8">
      <StepHead
        title="Verification matrix"
        intro="Spell out exactly what’s checked. Participants see this before they stake, and it’s locked for everyone once people join."
      />

      <div className="flex items-start justify-between gap-4 rounded-3xl bg-surface p-5">
        <span>
          <span className="flex items-center gap-2 font-semibold">
            <ShieldCheck size={18} className="text-calm" /> Fair-play checks
          </span>
          <span className="mt-1 block text-sm text-slate">
            Stops the usual tricks: instant-resign chess games, tasks made and ticked off the same day, achievement unlockers, old photos (each photo shows a daily code), friends vouching for each other, videos deleted after they count, sending crypto to yourself, and impossible coding hours. Recommended.
          </span>
        </span>
        <Toggle checked={d.strict} onChange={(v) => set('strict', v)} label="Fair-play checks" />
      </div>

      <section className="rounded-3xl bg-surface p-5 sm:p-6">
        <h3 className="flex items-center gap-2 font-sans font-semibold">
          <ProviderMark provider={d.provider} size={18} /> Checked automatically by {d.provider}
        </h3>
        <p className="mt-1 text-sm text-slate">No screenshots needed. {d.provider} is read directly once people link their account.</p>

        {d.provider === 'GitHub' && d.mode === 'days' && (
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2">
            <Field label="Commits a day" hint="Each one needs real changes">
              <Select label="Commits a day" value={String(gh.minCommits)} onChange={(v) => setGh({ minCommits: Number(v) })} options={[1, 2, 3, 5].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'commit' : 'commits'}` }))} />
            </Field>
            <Field label="Changed lines per commit" hint="Lockfiles and formatting don’t count">
              <Select label="Changed lines per commit" value={String(gh.minChangedLines)} onChange={(v) => setGh({ minChangedLines: Number(v) })} options={[1, 5, 20, 50, 100].map((n) => ({ value: String(n), label: `${n}+ lines` }))} />
            </Field>
            <Field label="Languages" hint="Only changes in these languages count; pushing another language won’t. Leave empty for any language.">
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGES.map((l) => {
                  const on = gh.languages.includes(l)
                  return (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && gh.languages.length >= 5}
                      onClick={() => setGh({ languages: on ? gh.languages.filter((x) => x !== l) : [...gh.languages, l] })}
                      className={cx('rounded-full px-3 py-1 text-sm font-semibold ring-1 ring-inset disabled:opacity-40', on ? 'bg-cobalt-soft text-cobalt-deep ring-cobalt' : 'ring-line hover:ring-slate')}
                    >
                      {l}
                    </button>
                  )
                })}
              </div>
            </Field>
            <Field label="Files or folders that must change" hint="e.g. src/ or Cargo.toml. Leave empty for anywhere in the repo.">
              <div>
                <div className="flex gap-2">
                  <input
                    value={path}
                    onChange={(e) => setPath(e.target.value.replace(/[^A-Za-z0-9_./-]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return
                      e.preventDefault()
                      if (path && !path.includes('..') && gh.paths.length < 5 && !gh.paths.includes(path)) setGh({ paths: [...gh.paths, path] })
                      setPath('')
                    }}
                    placeholder="src/"
                    className={inputClass}
                  />
                  <Button
                    variant="secondary"
                    disabled={!path || path.includes('..') || gh.paths.length >= 5}
                    onClick={() => {
                      if (!gh.paths.includes(path)) setGh({ paths: [...gh.paths, path] })
                      setPath('')
                    }}
                  >
                    Add
                  </Button>
                </div>
                {gh.paths.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {gh.paths.map((p) => (
                      <button key={p} type="button" onClick={() => setGh({ paths: gh.paths.filter((x) => x !== p) })} className="inline-flex items-center gap-1 rounded-full bg-ground px-3 py-1 font-mono text-sm" aria-label={`Remove ${p}`}>
                        {p} <X size={13} />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Field>
            <fieldset className="sm:col-span-2">
              <legend className="text-sm font-semibold">Which repository counts</legend>
              <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3">
                {(
                  [
                    ['own', 'Each member’s own', 'Everyone names their repo when they join, like your-name/leetcode'],
                    ['shared', 'One shared repo', 'Everyone pushes to the same repository'],
                    ['any', 'Any repository', 'Commits to any repo on their account count'],
                  ] as const
                ).map(([v, t, s]) => (
                  <Choice key={v} on={gh.repoMode === v} onClick={() => setGh({ repoMode: v })}>
                    <span className="block font-semibold">{t}</span>
                    <span className="text-sm text-slate">{s}</span>
                  </Choice>
                ))}
              </div>
              {gh.repoMode === 'shared' && (
                <div className="mt-3 max-w-md">
                  <Field label="Shared repository" hint="owner/name. Members need push access, or can send pull requests.">
                    <input value={gh.repo} onChange={(e) => setGh({ repo: e.target.value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '') })} placeholder="your-team/leetcode-daily" className={inputClass} />
                  </Field>
                </div>
              )}
            </fieldset>
            <div className="flex items-start justify-between gap-4 rounded-2xl bg-ground p-4 sm:col-span-2">
              <span>
                <span className="block text-sm font-semibold">Code files only</span>
                <span className="text-sm text-slate">
                  Edits to README and other .md or .txt notes, config, data and images don’t count, and neither do blank lines, comments or reformatting. Only real lines of code do.
                </span>
              </span>
              <Toggle checked={gh.codeOnly} onChange={(v) => setGh({ codeOnly: v })} label="Code files only" />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-2xl bg-ground p-4 sm:col-span-2">
              <span>
                <span className="block text-sm font-semibold">Pushed that day</span>
                <span className="text-sm text-slate">Only code GitHub receives during the day counts. Commits with a faked or old date don’t, so nobody can make a month of commits in one night.</span>
              </span>
              <Toggle checked={gh.pushedInWindow} onChange={(v) => setGh({ pushedInWindow: v })} label="Pushed that day" />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-2xl bg-ground p-4 sm:col-span-2">
              <span>
                <span className="block text-sm font-semibold">A new file every day</span>
                <span className="text-sm text-slate">Each day’s commit must add a new code file, like one new LeetCode solution a day. Tweaking yesterday’s file doesn’t count.</span>
              </span>
              <Toggle checked={gh.newFile} onChange={(v) => setGh({ newFile: v })} label="A new file every day" />
            </div>
            <div className="flex items-start justify-between gap-4 rounded-2xl bg-ground p-4 sm:col-span-2">
              <span>
                <span className="block text-sm font-semibold">Also needs a LeetCode solve</span>
                <span className="text-sm text-slate">Each day needs an accepted LeetCode submission as well as the push, so pushing an unsolved file isn’t enough. Members connect LeetCode when they join.</span>
              </span>
              <Toggle checked={gh.alsoLeetcode} onChange={(v) => setGh({ alsoLeetcode: v })} label="Also needs a LeetCode solve" />
            </div>
            <Field label="Send big pastes to me" hint="A day where one file gains this many lines of code in one commit waits for you to confirm it. If you don’t review it, it counts after 24 hours. Code matching another member’s is held too.">
              <Select
                label="Send big pastes to me"
                value={String(gh.reviewOver)}
                onChange={(v) => setGh({ reviewOver: Number(v) })}
                options={[
                  { value: '0', label: 'Off' },
                  ...[150, 300, 500, 1000].map((n) => ({ value: String(n), label: `Over ${n} lines` })),
                ]}
              />
            </Field>
            <div className="flex items-start justify-between gap-4 self-end rounded-2xl bg-ground p-4">
              <span>
                <span className="block text-sm font-semibold">A pull request can count for the day</span>
                <span className="text-sm text-slate">Only with the one-commit rule, and its files must pass the same checks</span>
              </span>
              <Toggle checked={gh.countPRs} onChange={(v) => setGh({ countPRs: v })} label="A pull request can count for the day" />
            </div>
          </div>
        )}
        {d.provider === 'WakaTime' && d.mode === 'days' && (
          <div className="mt-5 max-w-xs">
            <Field label="Coding time a day">
              <Select label="Coding time a day" value={String(d.wakaMinutes)} onChange={(v) => set('wakaMinutes', Number(v))} options={[15, 30, 60, 90, 120, 180].map((n) => ({ value: String(n), label: `${n} minutes` }))} />
            </Field>
          </div>
        )}
        {d.provider === 'WakaTime' && d.mode === 'days' && (
          <div className="mt-4 flex items-start justify-between gap-4 rounded-2xl bg-ground p-4">
            <span>
              <span className="block text-sm font-semibold">Also needs a GitHub commit</span>
              <span className="text-sm text-slate">Tracked time can be sent by a script. Asking for a real commit of code the same day proves the time went somewhere.</span>
            </span>
            <Toggle checked={d.wakaAlsoGithub} onChange={(v) => set('wakaAlsoGithub', v)} label="Also needs a GitHub commit" />
          </div>
        )}
        {d.provider === 'Duolingo' && d.mode === 'days' && (
          <div className="mt-5 max-w-xs">
            <Field label="XP a day" hint="One lesson is usually 10 to 20 XP">
              <Select label="XP a day" value={String(d.duoXp)} onChange={(v) => set('duoXp', Number(v))} options={[10, 20, 30, 50, 100].map((n) => ({ value: String(n), label: `${n} XP` }))} />
            </Field>
          </div>
        )}
        {d.provider === 'Friends' && (
          <div className="mt-5 max-w-sm space-y-2">
            <Field label="Confirmations needed each day" hint={`Other members (or you, as host) confirm each day. Stakes go up to ${cr(FRIEND_MAX_STAKE)}, since people vouch for each other.`}>
              <Select
                label="Confirmations needed"
                value={String(d.friendsConfirms)}
                onChange={(v) => set('friendsConfirms', Number(v))}
                options={[1, 2, 3].map((n) => ({ value: String(n), label: n === 1 ? '1 other member' : `${n} other members` }))}
              />
            </Field>
          </div>
        )}
        {d.provider === 'Check-in' && <CheckinSettings d={d} set={set} />}
        {d.provider === 'YouTube' && d.mode === 'days' && (
          <div className="mt-5 max-w-xs">
            <Field label="Uploads a day" hint="Videos and Shorts both count">
              <Select label="Uploads a day" value={String(d.ytUploads)} onChange={(v) => set('ytUploads', Number(v))} options={[1, 2, 3].map((n) => ({ value: String(n), label: n === 1 ? '1 upload' : `${n} uploads` }))} />
            </Field>
          </div>
        )}
        {d.provider === 'Twitch' && d.mode === 'days' && (
          <div className="mt-5 max-w-xs">
            <Field label="Streaming a day">
              <Select label="Streaming a day" value={String(d.twitchMinutes)} onChange={(v) => set('twitchMinutes', Number(v))} options={[30, 60, 90, 120, 180].map((n) => ({ value: String(n), label: n < 60 ? `${n} minutes` : `${n / 60} hour${n === 60 ? '' : 's'}` }))} />
            </Field>
          </div>
        )}
        {d.provider === 'Steam' && (
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] max-w-xl gap-4 sm:grid-cols-2">
            <Field label="Steam game" hint="Paste its Steam store link, or the app ID">
              <input value={d.steam.appId} onChange={(e) => set('steam', { ...d.steam, appId: e.target.value })} placeholder="store.steampowered.com/app/1145360/…" aria-invalid={!!d.steam.appId && !steamAppId(d.steam.appId)} className={inputClass} />
            </Field>
            <Field label="Game name" hint="Shown to people joining">
              <input value={d.steam.game} maxLength={80} onChange={(e) => set('steam', { ...d.steam, game: e.target.value })} placeholder="e.g. Hades" className={inputClass} />
            </Field>
          </div>
        )}
        {d.provider === 'Todoist' && d.mode === 'days' && (
          <div className="mt-5 max-w-xs">
            <Field label="Tasks a day">
              <Select label="Tasks a day" value={String(d.todoistTasks)} onChange={(v) => set('todoistTasks', Number(v))} options={[1, 3, 5, 8, 10].map((n) => ({ value: String(n), label: n === 1 ? '1 task' : `${n} tasks` }))} />
            </Field>
          </div>
        )}
        {d.provider === 'Post' && (
          <div className="mt-5 space-y-4">
            <fieldset>
              <legend className="text-sm font-semibold">Where the post can go</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {POST_PLATFORMS.map((p) => {
                  const on = d.post.platforms.includes(p.key)
                  if (postSoon(p.key))
                    return (
                      <span key={p.key} aria-disabled="true" className="inline-flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold opacity-70">
                        {p.label} <ComingSoonTag />
                      </span>
                    )
                  return (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const next = on ? d.post.platforms.filter((x) => x !== p.key) : [...d.post.platforms, p.key]
                        // Keep at least one platform that can actually be checked.
                        if (next.some((x) => !postSoon(x))) set('post', { ...d.post, platforms: next })
                      }}
                      className={cx(
                        'inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold ring-1 ring-inset transition-colors',
                        on ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line hover:ring-slate',
                      )}
                    >
                      {on && <Check size={14} strokeWidth={3} />}
                      {p.label}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <div className="max-w-sm">
              <Field label="Hashtag or phrase the post must include" hint="Optional, e.g. #100DaysOfCode or #BuildInPublic">
                <input value={d.post.tag} maxLength={60} onChange={(e) => set('post', { ...d.post, tag: e.target.value })} placeholder="#100DaysOfCode" className={inputClass} />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
              <span>
                <span className="block text-sm font-semibold">The post says which day it is</span>
                <span className="text-sm text-slate">“Day 12”, “day 12/100” or “#Day12” all count</span>
              </span>
              <Toggle checked={d.post.dayNumber} onChange={(v) => set('post', { ...d.post, dayNumber: v })} label="The post says which day it is" />
            </div>
          </div>
        )}
        {(d.provider === 'Chess.com' || d.provider === 'Lichess') && (
          <div className="mt-5 space-y-3">
            {d.mode === 'days' && (
              <div className="max-w-xs">
                <Field label="Games a day">
                  <Select label="Games a day" value={String(d.chess.minGames)} onChange={(v) => set('chess', { ...d.chess, minGames: Number(v) })} options={[1, 2, 3, 5, 10].map((n) => ({ value: String(n), label: n === 1 ? '1 game' : `${n} games` }))} />
                </Field>
              </div>
            )}
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
              <span>
                <span className="block text-sm font-semibold">Rated games only</span>
                <span className="text-sm text-slate">Casual and unrated games don’t count</span>
              </span>
              <Toggle checked={!!d.chess.ratedOnly} onChange={(v) => set('chess', { ...d.chess, ratedOnly: v })} label="Rated games only" />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
              <span>
                <span className="block text-sm font-semibold">Wins only</span>
                <span className="text-sm text-slate">Losses and draws don’t count</span>
              </span>
              <Toggle checked={!!d.chess.winsOnly} onChange={(v) => set('chess', { ...d.chess, winsOnly: v })} label="Wins only" />
            </div>
          </div>
        )}
        {d.provider === 'LeetCode' && d.mode === 'days' && <LeetcodeProblems d={d} set={set} />}
        {d.provider === 'Reading' && <ReadingSetup r={d.reading} duration={d.duration} onChange={(r) => set('reading', r)} />}
        {d.provider === 'LeetCode' && d.lcSource === 'any' && (
          <div className="mt-5 max-w-xs">
            <Field label="Hardest allowed to skip">
              <Select
                label="Minimum difficulty"
                value={d.lcMin}
                onChange={(v) => set('lcMin', v as Draft['lcMin'])}
                options={(['Easy', 'Medium', 'Hard'] as const).map((l) => ({ value: l, label: l === 'Easy' ? 'Any difficulty' : `${l} or harder` }))}
              />
            </Field>
          </div>
        )}
        {d.provider === 'Camera' && (
          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] max-w-md gap-5 sm:grid-cols-2">
            <Field label="Exercise">
              <Select label="Exercise" value={d.camera.exercise} onChange={(v) => set('camera', { ...d.camera, exercise: v as Draft['camera']['exercise'] })} options={[{ value: 'pushups', label: 'Push-ups' }, { value: 'situps', label: 'Sit-ups' }, { value: 'squats', label: 'Squats' }]} />
            </Field>
            {d.mode === 'days' && (
              <Field label="Reps a day">
                <Select label="Reps a day" value={String(d.camera.reps)} onChange={(v) => set('camera', { ...d.camera, reps: Number(v) })} options={[20, 50, 100, 150, 200].map((n) => ({ value: String(n), label: `${n} reps` }))} />
              </Field>
            )}
          </div>
        )}
        {d.provider === 'Photo' && (
          <div className="mt-5">
            <Field label="What the daily photo must show" hint="Reviewers approve each photo against this. Be specific.">
              <input maxLength={300} value={d.photoInstructions} onChange={(e) => set('photoInstructions', e.target.value)} placeholder="e.g. The book open at today’s page, with today’s date written on a note" className={inputClass} />
            </Field>
          </div>
        )}
      </section>

      <section className="rounded-3xl bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-sans font-semibold">Extra rules</h3>
            <p className="mt-1 text-sm text-slate">Anything else you expect. Rules checked by photo can be required; rules on trust are guidance only.</p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => addRule()} disabled={criteria.length >= 10}>
            <Plus size={15} /> Add a rule
          </Button>
        </div>

        {criteria.length > 0 && (
          <ul className="mt-4 space-y-3">
            {criteria.map((r, i) => (
              <li key={i} className="rounded-2xl bg-ground p-4">
                <div className="flex items-start gap-2">
                  <input
                    value={r.text}
                    maxLength={200}
                    onChange={(e) => setRule(i, { text: e.target.value })}
                    placeholder="e.g. Read at least 20 pages"
                    aria-label={`Rule ${i + 1}`}
                    aria-invalid={r.text.trim().length > 0 && r.text.trim().length < 5}
                    className={inputClass}
                  />
                  <button type="button" onClick={() => set('criteria', criteria.filter((_, j) => j !== i))} aria-label={`Remove rule ${i + 1}`} className="mt-2 rounded-full p-1.5 text-slate hover:bg-surface hover:text-miss">
                    <Trash2 size={17} />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
                  <Select
                    label="How often"
                    value={r.frequency}
                    onChange={(v) => setRule(i, { frequency: v as Criterion['frequency'] })}
                    options={[
                      { value: 'daily', label: 'Every day' },
                      { value: 'weekly', label: 'Each week' },
                      { value: 'total', label: 'By the end' },
                    ]}
                  />
                  <Select
                    label="How it’s checked"
                    value={r.check}
                    onChange={(v) => setRule(i, { check: v as Criterion['check'], required: v === 'photo' })}
                    options={[
                      { value: 'photo', label: 'Shown in the daily photo', hint: 'A reviewer approves it' },
                      { value: 'self', label: 'On trust', hint: 'Guidance; never fails a day' },
                    ]}
                  />
                  <label className={cx('flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2 ring-1 ring-line', r.check === 'self' && 'opacity-50')}>
                    <span className="text-sm font-semibold">Required</span>
                    <Toggle checked={r.required} onChange={(v) => setRule(i, { required: v })} label={`Rule ${i + 1} required`} disabled={r.check === 'self'} />
                  </label>
                </div>
              </li>
            ))}
          </ul>
        )}

        {criteria.some((r) => r.check === 'photo') && d.provider !== 'Photo' && (
          <p className="mt-3 rounded-2xl bg-cobalt-soft p-3 text-sm text-cobalt-deep">
            Photo-checked rules add a daily photo to {d.provider}. A day then needs both: {d.provider} and an approved photo.
          </p>
        )}

        <div className="mt-4">
          <p className="text-sm font-semibold text-slate">Ideas for {d.category.toLowerCase()}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {RULE_IDEAS[d.category].map((idea) => (
              <button key={idea} type="button" disabled={criteria.length >= 10 || criteria.some((r) => r.text === idea)} onClick={() => addRule(idea)} className="rounded-full px-3 py-1 text-sm ring-1 ring-line ring-inset hover:ring-slate disabled:opacity-40">
                + {idea}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h3 className="flex items-center gap-2 font-sans font-semibold">
          <Eye size={17} /> What participants will see
        </h3>
        <div className="mt-3 space-y-3">
          <RulesMatrix rows={matrixRows(preview)} />
          <AtStake o={outcomes({ ...preview, freeStrikes: freeStrikes(d, d.preset), penalties: [...presets[d.preset].penalties], staked: d.stakeMode !== 'none', duel: d.format === 'duel' })} />
        </div>
      </section>
    </div>
  )
}

/** A problem list as typed: one line per day; links or slugs separated by commas or spaces. */
function parseProblemList(text: string) {
  const bad: string[] = []
  const days = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) =>
      line
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((t) => {
          const m = /leetcode\.com\/problems\/([a-z0-9-]+)/i.exec(t)
          const slug = (m ? m[1] : t).toLowerCase()
          if (!/^[a-z0-9-]{1,100}$/.test(slug)) bad.push(t)
          return slug
        }),
    )
  const tooMany = days.findIndex((dd) => dd.length > 5)
  return { days, bad, tooMany, ok: (duration: number) => days.length === duration && !bad.length && tooMany === -1 }
}

/** Where the day's LeetCode problems come from, and the creator's own list. */
function LeetcodeProblems({ d, set }: { d: Draft; set: SetFn }) {
  const parsed = parseProblemList(d.lcList)
  return (
    <div className="mt-5 space-y-4">
      <fieldset>
        <legend className="text-sm font-semibold">Which problems count</legend>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3">
          {(
            [
              ['any', 'Any new problem', 'Whatever they choose, as long as it’s new to them'],
              ['daily', 'LeetCode’s daily question', 'Everyone solves the official daily problem'],
              ['list', 'Your problem list', 'You set one or more problems for each day'],
            ] as const
          ).map(([k, t, s]) => (
            <Choice key={k} on={d.lcSource === k} onClick={() => set('lcSource', k)}>
              <span className="block font-semibold">{t}</span>
              <span className="text-sm text-slate">{s}</span>
            </Choice>
          ))}
        </div>
      </fieldset>
      {d.lcSource !== 'any' && <p className="rounded-2xl bg-cobalt-soft p-3 text-sm text-cobalt-deep">Everyone gets the day’s problems each morning, in the app and by email. A day counts once each one has an accepted submission that day.</p>}
      {d.lcSource === 'list' && (
        <Field label={`Problems for each day (${parsed.days.length} of ${plural(d.duration, 'day')})`} hint="One line per day. Paste LeetCode links or problem names; put several on a line, separated by commas, for more than one a day.">
          <textarea
            rows={8}
            value={d.lcList}
            onChange={(e) => set('lcList', e.target.value)}
            placeholder={'https://leetcode.com/problems/two-sum/\nadd-two-numbers, valid-parentheses\nmerge-two-sorted-lists'}
            aria-invalid={parsed.bad.length > 0 || parsed.tooMany >= 0}
            className={cx(inputClass, 'resize-y font-mono text-sm')}
          />
          {parsed.bad.length > 0 && <p className="mt-1.5 text-sm text-miss">These aren’t LeetCode problems: {parsed.bad.slice(0, 3).join(', ')}</p>}
          {parsed.tooMany >= 0 && <p className="mt-1.5 text-sm text-miss">Day {parsed.tooMany + 1} has more than 5 problems.</p>}
          {!parsed.bad.length && parsed.days.length !== d.duration && d.lcList.trim() && (
            <p className="mt-1.5 text-sm text-gold-ink">{parsed.days.length < d.duration ? `Add ${d.duration - parsed.days.length} more ${d.duration - parsed.days.length === 1 ? 'day' : 'days'}.` : `That’s ${parsed.days.length - d.duration} more than the ${d.duration} days.`}</p>
          )}
        </Field>
      )}
    </div>
  )
}

/** The draft as the matrix sees it, the same way participants will. */
function draftMatrix(d: Draft): MatrixInput {
  const photoRules = d.criteria.some((r) => r.check === 'photo') && d.provider !== 'Photo'
  return {
    providers:
      d.provider === 'GitHub' && d.gh.alsoLeetcode
        ? ['GitHub', 'LeetCode']
        : d.provider === 'WakaTime' && d.wakaAlsoGithub
          ? ['WakaTime', 'GitHub']
          : photoRules
            ? [d.provider, 'Photo']
            : [d.provider],
    mode: d.mode,
    durationDays: d.duration,
    requiredDays: neededDays(d),
    targetCount: d.target,
    countUnit: unitOf(d),
    // The headline is built from these rows (requirementText), so it isn't an input here.
    requirement: '',
    verification: verificationConfig(d),
  }
}

/** Verification settings for the API, from the draft. Only the chosen method's settings are sent. */
function verificationConfig(d: Draft): VerificationSettings {
  const criteria = d.criteria.filter((r) => r.text.trim().length >= 5).map((r) => ({ ...r, text: r.text.trim() }))
  const v: VerificationSettings = {}
  if (d.provider === 'GitHub') {
    v.github = {
      minCommits: d.gh.minCommits,
      minChangedLines: d.gh.minChangedLines,
      countPullRequests: d.gh.countPRs,
      ...(d.gh.languages.length ? { languages: d.gh.languages } : {}),
      ...(d.gh.paths.length ? { paths: d.gh.paths } : {}),
      ...(d.gh.repoMode === 'shared' && /^[\w.-]+\/[\w.-]+$/.test(d.gh.repo) ? { repo: d.gh.repo } : {}),
      ...(d.gh.repoMode === 'own' ? { ownRepo: true } : {}),
      codeOnly: d.gh.codeOnly,
      pushedInWindow: d.gh.pushedInWindow,
      newFile: d.gh.newFile,
      ...(d.gh.reviewOver ? { reviewOver: d.gh.reviewOver } : {}),
    }
    // "Also needs a LeetCode solve": the day needs both.
    if (d.gh.alsoLeetcode) v.leetcode = { newOnly: true }
  }
  if (d.provider === 'WakaTime') v.wakatime = { minMinutes: d.wakaMinutes }
  if (d.provider === 'WakaTime' && d.wakaAlsoGithub) v.github = { minCommits: 1, minChangedLines: 5, codeOnly: true, pushedInWindow: true }
  if (d.strict) v.strict = true
  if (d.provider === 'Duolingo') v.duolingo = { minXp: d.duoXp }
  if (d.provider === 'Chess.com') v.chesscom = d.chess
  if (d.provider === 'Lichess') v.lichess = d.chess
  if (d.provider === 'Friends') v.friends = { minConfirms: d.friendsConfirms }
  if (d.provider === 'Check-in') v.checkin = { radiusM: d.checkin.radiusM, ...(d.checkin.mode === 'host' && d.checkin.place ? { place: { ...d.checkin.place, name: d.checkin.place.name.trim() } } : {}), ...(d.checkin.minMinutes ? { minMinutes: d.checkin.minMinutes } : {}) }
  if (d.provider === 'YouTube') v.youtube = { minUploads: d.ytUploads }
  if (d.provider === 'Twitch') v.twitch = { minMinutes: d.twitchMinutes }
  if (d.provider === 'Steam') v.steam = { appId: steamAppId(d.steam.appId) ?? 0, ...(d.steam.game.trim() ? { game: d.steam.game.trim() } : {}) }
  if (d.provider === 'Todoist') v.todoist = { minTasks: d.todoistTasks }
  if (d.provider === 'Post') v.post = { platforms: d.post.platforms, ...(d.post.tag.trim() ? { tag: d.post.tag.trim() } : {}), ...(d.post.dayNumber ? { dayNumber: true } : {}) }
  if (d.provider === 'LeetCode') {
    v.leetcode = { newOnly: true, ...(d.lcMin !== 'Easy' && d.lcSource === 'any' ? { minDifficulty: d.lcMin } : {}) }
    if (d.mode === 'days' && d.lcSource === 'daily') v.leetcode.assigned = 'daily'
    if (d.mode === 'days' && d.lcSource === 'list') Object.assign(v.leetcode, { assigned: 'list', schedule: parseProblemList(d.lcList).days })
  }
  if (d.provider === 'Camera') v.camera = d.camera
  if (d.provider === 'Reading') v.reading = readingConfig(d.reading, d.duration) as VerificationSettings['reading']
  if (d.provider === 'Photo' || criteria.some((r) => r.check === 'photo')) v.photo = { instructions: d.photoInstructions.trim() || 'Show today’s progress clearly' }
  if (criteria.length) v.criteria = criteria
  return v
}

function rulesList(d: Draft): [string, string][] {
  const p = presets[d.preset]
  const free = freeStrikes(d, d.preset)
  return [
    ['Requirement', requirementText(d)],
    ['Starts', d.start ? new Date(`${d.start}T00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'Not picked yet'],
    ['Stake', d.stakeMode === 'none' ? 'No stake' : `${d.stakeMode === 'fixed' ? crNum(d.stake) : `${crNum(d.range[0])}–${crNum(d.range[1])}`} ${inCredits(d) ? (d.creditPool === 'bought' ? 'bought credits' : d.creditPool === 'welcome' ? 'welcome credits' : 'credits (kind not chosen)') : 'credits'}`],
    ['Strikes', d.stakeMode === 'none' ? `${p.name}: ${free} free, then the next miss is out` : `${p.name}: ${free} free, then ${p.penalties.join('%, ')}%`],
    ['Freeze', d.freeze ? `Up to ${plural(freezeLength(d), 'day')}, once` : 'Not allowed'],
    ['Sponsor pool', d.pool ? (inCredits(d) ? `${poolText(d)}, equal shares` : `${cr(d.pool)}, ${d.split === 'equal' ? 'equal shares' : 'by progress'}`) : 'None'],
    ['Verification', `${d.provider}, ${verificationLevel(d)} level`],
    ['Who can join', d.format === 'duel' ? '1 on 1: you and one person with your code' : d.privacy === 'public' ? 'Anyone' : d.privacy === 'private' ? 'Private: only people with your link or code' : 'Organization members only'],
    ['Fees', feesText(d.stakeMode !== 'none', inCredits(d))],
  ]
}

function Review({ d, available, agreed, onAgree }: { d: Draft; available: number; agreed: boolean; onAgree: (v: boolean) => void }) {
  return (
    <div className="space-y-6">
      <StepHead title="Review and publish" intro="Once people join, these rules are locked for everyone, you included." />
      <div>
        <h3 className="font-sans text-sm font-semibold">What’s checked</h3>
        <div className="mt-2">
          <RulesMatrix rows={matrixRows(draftMatrix(d))} compact />
        </div>
      </div>
      <dl className="divide-y divide-line border-y border-line">
        {rulesList(d).map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,1fr)] gap-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <dt className="text-[15px] text-slate">{k}</dt>
            <dd className="text-[15px] font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {d.pool > 0 && (
        <div className="rounded-2xl bg-ground p-4 text-[15px]">
          {inCredits(d) ? (
            <>
              Publishing takes <span className="font-semibold">{poolText(d)}</span> from your bought credits for the sponsor pool{d.host !== 'me' ? `, plus the ${FEES.orgSponsorPct}% organization fee` : ''}. Bought credits after:{' '}
              <span className="font-semibold tabular">{plural(Math.max(0, available - d.pool), 'credit')}</span>.
            </>
          ) : (
            <>
              Publishing moves <span className="font-semibold">{cr(d.pool)}</span> from your balance into this challenge’s escrow.
              Balance after: <span className="font-semibold tabular">{cr(available - d.pool)}</span>.
            </>
          )}
        </div>
      )}
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-surface p-4 text-[15px] ring-1 ring-line">
        <input type="checkbox" checked={agreed} onChange={(e) => onAgree(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[var(--color-cobalt)]" />
        <span>
          I agree to these challenge rules and the{' '}
          <a href="/terms" target="_blank" rel="noreferrer" className="font-semibold text-cobalt hover:underline">
            Terms of Service
          </a>
          . I understand the rules can’t be changed once people join.
        </span>
      </label>
      {!agreed && <p className="-mt-3 text-sm text-slate">Tick the box to publish.</p>}
    </div>
  )
}

function Preview({ d, hosts }: { d: Draft; hosts: MyOrg[] }) {
  const me = personOf(useAuth().session)
  const host = hosts.find((h) => h.slug === d.host)
  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <div className="text-sm font-semibold text-slate">Preview</div>
      <div className="mt-3 rounded-3xl bg-surface p-5">
        <div className="flex items-center justify-between gap-2 text-sm text-slate">
          <span className="inline-flex items-center gap-1.5">
            <ProviderMark provider={d.provider} size={14} /> {d.category}
          </span>
          {d.privacy !== 'public' && (
            <Tag>
              <Lock size={12} /> {d.privacy === 'org' ? 'Members' : 'Invite only'}
            </Tag>
          )}
        </div>
        <h3 className={cx('mt-2 text-xl font-semibold', !d.title && 'text-slate')}>{d.title || 'Your challenge name'}</h3>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate">
          <Avatar person={host?.person ?? me} size={18} /> by {host?.name ?? 'you'}
        </p>
        <p className="mt-2 text-[15px] font-medium">{requirementText(d)}</p>
        {d.description.trim() && <p className="mt-1 line-clamp-3 text-sm text-slate">{d.description.trim()}</p>}
        <ul className="mt-3 space-y-1.5 border-t border-line pt-3 text-sm">
          {matrixRows(draftMatrix(d))
            .slice(0, 4)
            .map((r) => (
              <li key={r.key} className="flex items-start gap-2">
                <Check size={14} strokeWidth={3} className={cx('mt-0.5 shrink-0', r.required ? 'text-cobalt' : 'text-slate')} />
                <span className={cx(!r.required && 'text-slate')}>
                  {r.rule}
                  {!r.required && ' (optional)'}
                </span>
              </li>
            ))}
        </ul>
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-slate">Stake</dt>
            <dd className="font-display text-base font-semibold tabular">
              {d.stakeMode === 'none' ? 'None' : d.stakeMode === 'fixed' ? crNum(d.stake) : `${crNum(d.range[0])}+`}
              {d.stakeMode !== 'none' && <span className="ml-1 text-sm font-normal text-slate">credits</span>}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Pool</dt>
            <dd className="font-display text-base font-semibold text-gold-ink tabular">{d.pool ? poolText(d) : '–'}</dd>
          </div>
          <div>
            <dt className="text-slate">Length</dt>
            <dd className="font-display text-base font-semibold tabular">{d.duration}d</dd>
          </div>
        </dl>
        <div className="mt-4 flex items-center justify-between border-t border-line pt-4">
          <span className="text-sm text-slate">Free strikes</span>
          <Strikes total={freeStrikes(d, d.preset)} used={0} size={16} />
        </div>
      </div>
      <p className="mt-3 text-sm text-slate">This is how it appears in Explore and on invites.</p>
    </aside>
  )
}

function Published({ d, root, created }: { d: Draft; root: RefObject<HTMLDivElement | null>; created: { id: string; inviteCode?: string } | null }) {
  const [copied, setCopied] = useState(false)
  const code = created ? (created.inviteCode ?? '') : (d.title.replace(/[^a-z]/gi, '').slice(0, 4) || 'JOIN').toUpperCase() + '-' + String(d.duration).padStart(2, '0')
  const link = created
    ? `${window.location.origin}/${d.privacy === 'public' ? `c/${created.id}` : `i/${created.inviteCode}`}`
    : `${window.location.origin}/c/${d.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'new-challenge'}`

  useGSAP(
    () => {
      if (!prefersMotion()) return
      gsap.from('[data-pub-mark]', { scale: 0, rotate: -40, duration: 0.6, ease: 'back.out(2.4)' })
      gsap.from('[data-pub] > *', { y: 14, autoAlpha: 0, stagger: 0.08, duration: 0.45, delay: 0.2, ease: 'power3.out' })
    },
    { scope: root },
  )

  return (
    <div ref={root} className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <span data-pub-mark className="mx-auto grid size-16 place-items-center rounded-full bg-calm text-white">
        <Check size={30} strokeWidth={3} />
      </span>
      <div data-pub>
        <h1 className="mt-6 text-4xl font-bold">{d.title} is live</h1>
        <p className="mt-3 text-lg text-slate">
          {d.privacy === 'public' ? 'It’s listed in Explore now.' : 'Share the link or code with the people you want in.'}
          {d.pool > 0 && (inCredits(d) ? ` Its sponsor pool holds ${poolText(d)}.` : !created && ` ${cr(d.pool)} is in escrow for the sponsor pool.`)}
        </p>
        {created && d.pool > 0 && !inCredits(d) && <FundPool id={created.id} amount={d.pool} org={d.host === 'me' ? undefined : d.host} />}
        <div className="mt-8 space-y-2 text-left">
          <div className="flex items-center gap-2 rounded-2xl bg-surface p-2 pl-4">
            <span className="min-w-0 flex-1 truncate text-[15px]">{link}</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard?.writeText(link)
                setCopied(true)
              }}
            >
              <Copy size={15} /> {copied ? 'Copied' : 'Copy link'}
            </Button>
          </div>
          {d.privacy !== 'public' && code && (
            <div className="flex items-center justify-between rounded-2xl bg-surface p-4">
              <span className="text-[15px] text-slate">Invite code</span>
              <span className="font-display text-xl font-bold">{code}</span>
            </div>
          )}
        </div>
        {created && (
          <div className="mt-6 rounded-2xl bg-cobalt-soft p-4 text-left">
            <p className="font-semibold text-cobalt-deep">Taking part yourself?</p>
            <p className="mt-1 text-[15px] text-cobalt-deep">
              Hosting doesn’t add you as a member. Join now to accept the rules{d.stakeMode !== 'none' ? ' and stake' : ''}, or later. It stays in My challenges under Hosting either way.
            </p>
            <Button to={`/c/${created.id}?join=1`} className="mt-3">
              <Users size={17} /> Join it myself
            </Button>
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button to="/overview" variant="secondary">
            Back to overview
          </Button>
          <Button to={created ? `/c/${created.id}` : '/explore'} variant="secondary">
            {created ? 'Open the challenge' : 'See it in Explore'}
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * A pledged sponsor pool is paid from the host's wallet into the challenge's escrow. The escrow is
 * created on Solana a moment after publishing, so this waits for that, then the wallet signs.
 */
function FundPool({ id, amount, org }: { id: string; amount: number; org?: string }) {
  const toast = useToast()
  const [done, setDone] = useState(false)
  // Organizations pay a fee on top (refunded if the challenge is cancelled); the API charges the same.
  const fee = org ? Math.round(amount * FEES.orgSponsorPct) / 100 : 0
  async function fund(sign: SignBytes) {
    try {
      const r = await api<{ status: 'needs_signature'; contributionId: string; transaction: string }>(`/payments/sponsor/${encodeURIComponent(id)}`, { method: 'POST', body: { amount, org } })
      const signature = await signAndSubmit(r.transaction, sign)
      await api(`/payments/sponsorships/${r.contributionId}/confirm`, { method: 'POST', body: { signature } })
      setDone(true)
      toast({ title: 'Sponsor pool funded', body: `${cr(amount)} is in escrow for the people who finish.` })
    } catch (err) {
      const declined = /reject|declin|cancel/i.test(String(err))
      toast({
        tone: 'error',
        title: declined ? 'Funding cancelled' : 'Pool not funded yet',
        body: err instanceof ApiError ? err.message : declined ? 'Nothing was taken.' : 'Try again in a minute: the challenge may still be setting up.',
        inbox: false,
      })
    }
  }
  if (done) return <p className="mt-6 rounded-2xl bg-calm-soft p-4 text-[15px] font-semibold text-calm">{cr(amount)} sponsor pool funded.</p>
  return (
    <div className="mt-6 rounded-2xl bg-gold-soft p-4 text-left">
      <p className="font-semibold text-gold-ink">One more step: fund the {cr(amount)} sponsor pool</p>
      <p className="mt-1 text-sm text-gold-ink">It goes from your balance into the challenge’s escrow, for everyone who finishes. Setting up the escrow takes about a minute after publishing.</p>
      {fee > 0 && (
        <p className="mt-2 text-sm text-gold-ink">
          Plus a {crNum(fee)}-credit Stake-Sync fee ({FEES.orgSponsorPct}%), refunded if the challenge is cancelled. Total {cr(amount + fee)}.
        </p>
      )}
      <div className="mt-3">
        <Suspense fallback={<Button className="w-full" busy>Fund {cr(amount + fee)}</Button>}>
          <SignButton label={`Fund ${cr(amount + fee)}`} onSign={fund} />
        </Suspense>
      </div>
    </div>
  )
}
