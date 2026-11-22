export type Category =
  | 'Coding'
  | 'Web3'
  | 'Fitness'
  | 'Learning'
  | 'Building'
  | 'Writing'
  | 'Content Creation'
  | 'Productivity'
  | 'Gaming'
  | 'Languages'
  | 'Social'
  | 'Lifestyle'

/**
 * How progress is proven. GitHub/Solana/LeetCode/Codeforces/WakaTime/Duolingo/Chess.com/Lichess are API
 * integrations; Camera counts reps
 * on-device in the app; Health reads Apple Health or Health Connect through the mobile app;
 * Photo is uploaded proof that is checked and reviewed before it counts.
 */
export type Provider =
  | 'GitHub'
  | 'Solana'
  | 'LeetCode'
  | 'Codeforces'
  | 'WakaTime'
  | 'Duolingo'
  | 'Chess.com'
  | 'Lichess'
  | 'Post'
  | 'Friends'
  | 'Check-in'
  | 'YouTube'
  | 'Twitch'
  | 'Steam'
  | 'Todoist'
  | 'Camera'
  | 'Health'
  | 'Photo'
  | 'Reading'

/** Every provider, in the order pickers and filters list them. */
export const PROVIDERS: Provider[] = ['GitHub', 'Solana', 'LeetCode', 'Codeforces', 'WakaTime', 'Duolingo', 'Chess.com', 'Lichess', 'Post', 'Friends', 'Check-in', 'YouTube', 'Twitch', 'Steam', 'Todoist', 'Camera', 'Health', 'Photo', 'Reading']

/** The API's key for a provider ("Chess.com" is "chesscom"). */
export const providerKey = (p: Provider) => p.toLowerCase().replace(/[^a-z]/g, '')

export type Exercise = 'pushups' | 'situps' | 'squats'

/** PRD §10: verification is never binary internally. `upcoming` and `frozen` are UI-only. */
export type ProofState =
  | 'verified'
  | 'failed'
  | 'pending'
  | 'unavailable'
  | 'disputed'
  | 'frozen'
  | 'upcoming'

export type Privacy = 'public' | 'private' | 'org'
export type Difficulty = 'Starter' | 'Steady' | 'Hard'
export type VerificationLevel = 'Basic' | 'Verified user' | 'Enhanced'
export type ChallengeStatus = 'open' | 'live' | 'settling' | 'ended'

export interface Person {
  name: string
  handle: string
  hue: number
  /** Their uploaded photo; initials show without one */
  avatarUrl?: string | null
}

export interface Org {
  name: string
  slug: string
}

export interface Challenge {
  id: string
  title: string
  summary: string
  description: string
  category: Category
  providers: Provider[]
  creator: Person
  org?: Org
  participants: number
  limit?: number
  /** 'duel': two people, private */
  format?: 'group' | 'duel'
  /** 0 means no stake required */
  stake: number
  stakeMode: 'none' | 'fixed' | 'range'
  /** 'credits': stakes paid in welcome credits, which can't be withdrawn */
  currency?: 'usd' | 'credits'
  /** Credit challenges: which credits they take. Bought-credit winnings can be withdrawn. */
  creditPool?: 'welcome' | 'bought'
  /** The fees this challenge was created with (each challenge keeps its own) */
  fees?: { joinPercent: number; platformSharePercent: number; leavePercent?: number; freezePercent?: number; summary?: string }
  stakeRange?: [number, number]
  sponsorPool: number
  durationDays: number
  /** How completion is measured: per-day, or a count over the whole challenge */
  mode: 'days' | 'count'
  requirement: string
  requiredDays?: number
  targetCount?: number
  countUnit?: string
  freeStrikes: number
  /** Additional % of stake lost on each miss after free strikes run out */
  penalties: number[]
  startsAt: string
  joinBy: string
  difficulty: Difficulty
  privacy: Privacy
  /** False when the host switched the group chat off */
  chatEnabled?: boolean
  /** Set when stakes sit in the on-chain escrow; its rules (spots included) can't change. */
  escrow?: { address: string | null; challengeAccount: string | null } | null
  verificationLevel: VerificationLevel
  distribution: string
  freeze: { allowed: boolean; days: number }
  status: ChallengeStatus
  /** For Camera challenges: which exercise is counted */
  exercise?: Exercise
  /** For Health challenges: what is read from the phone */
  metric?: 'steps' | 'distance'
  /** Everything that's checked: the verification matrix */
  verification?: VerificationSettings
  /** True when the host cancelled it (shown as ended) */
  cancelled?: boolean
  /** Finished challenges: how many people won and lost */
  results?: { won: number; lost: number }
}

export interface DayRecord {
  day: number
  state: ProofState
  note?: string
}

export interface Participation {
  challengeId: string
  today: number
  days: DayRecord[]
  count?: number
  strikesUsed: number
  stake: number
  /** Null until the challenge starts */
  position: number | null
  freezeUsed: boolean
  /** Null before the challenge starts and after it ends */
  nextDeadline: string | null
  history: VerificationEvent[]
  /** Set when the person left early and forfeited their stake. */
  leftAt?: string | null
  /** What's left of the stake after penalties so far, and the penalties themselves */
  stakeRemaining?: number
  penaltySoFar?: number
}

export interface VerificationEvent {
  id: string
  at: string
  day?: number
  state: ProofState
  provider: Provider
  detail: string
}

export interface LeaderRow {
  rank: number
  person: Person
  completed: number
  consistency: number
  /** Set once the challenge has ended */
  outcome?: 'won' | 'lost'
  /** Net result once ended: winnings over the stake, or a negative for what was lost */
  amount?: number
  you?: boolean
}

export interface ChatMessage {
  id: string
  person: Person
  at: string
  body: string
  pinned?: boolean
  announcement?: boolean
  replyTo?: string
  /** A photo posted with the message; the file comes from GET /messages/:id/image */
  image?: { w: number; h: number }
  /** 'joined': a "Tolu joined" line rather than a message */
  kind?: 'joined'
  reactions?: { emoji: string; count: number; mine?: boolean }[]
}

export interface FeedItem {
  id: string
  at: string
  text: string
  kind: 'day' | 'rank' | 'milestone'
}

export type NotificationKind =
  | 'starting'
  | 'verified'
  | 'deadline'
  | 'strike'
  | 'penalty'
  | 'message'
  | 'leaderboard'
  | 'completed'
  | 'reward'
  | 'dispute'
  | 'announcement'
  | 'activity'
  | 'problem'

export interface Notice {
  id: string
  kind: NotificationKind
  at: string
  title: string
  body: string
  href: string
  unread?: boolean
  /** Final place on a finished challenge (completed notices) */
  rank?: number | null
}

export interface Dispute {
  id: string
  challengeId: string
  day: number
  opened: string
  status: 'Under review' | 'Needs evidence' | 'Approved' | 'Failure confirmed'
  reason: string
  amountLocked: number
  timeline: { at: string; text: string }[]
}

export interface Txn {
  id: string
  at: string
  kind: 'Stake deposited' | 'Stake returned' | 'Reward claimed' | 'Sponsored' | 'Penalty'
  challengeId: string
  amount: number
  signature: string
}

export interface Achievement {
  id: string
  title: string
  provider: Provider
  earned: string
  detail: string
}

export type OrgRole = 'Owner' | 'Admin' | 'Moderator' | 'Member'

export interface OrgInfo {
  slug: string
  name: string
  person: Person
  about: string
  members: number
  inviteCode: string
  /** Your role, or null if you're not a member yet */
  role: OrgRole | null
  challenges: string[]
  sponsored: number
  stats: { active: number; onTrack: number; atRisk: number; out: number; dailyCompletion: number[] }
}


export interface PersonRank {
  person: Person
  score: number
  completed: number
  rate: number
  streak: number
  /** Days with a verified check in the last 30 days: what the live ranking is built on */
  verified30?: number
  /** Verified share of decided days in the last 30 days, in percent */
  consistency?: number
  top: Challenge['category']
  org?: string
  change: number
  /** Place on the whole board */
  rank?: number
  /** Signed-in person ranked below the listed 100: shown on their own */
  outside?: boolean
  you?: boolean
}

export interface OrgRank {
  name: string
  slug: string
  person: Person
  active: number
  /** People in the organization */
  members?: number
  rate: number
  challenges: number
  sponsored: number
  change: number
}

/** One extra rule the creator wrote. Photo rules are judged by reviewers; self rules are on trust. */
export interface Criterion {
  id?: string
  text: string
  frequency: 'daily' | 'weekly' | 'total'
  check: 'photo' | 'self'
  required: boolean
}

export interface Place {
  name: string
  lat: number
  lng: number
}

/** Where a daily public post can go. Each needs its own account connected. */
export type PostPlatform = 'x' | 'linkedin' | 'bluesky' | 'tiktok'

export const POST_PLATFORMS: { key: PostPlatform; label: 'X' | 'LinkedIn' | 'Bluesky' | 'TikTok' }[] = [
  { key: 'x', label: 'X' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'bluesky', label: 'Bluesky' },
  { key: 'tiktok', label: 'TikTok' },
]

export interface ChessSettings {
  minGames: number
  ratedOnly?: boolean
  winsOnly?: boolean
}

/** A challenge's verification settings, as the API stores them (locked with the rules). */
export interface VerificationSettings {
  /** Fair-play checks (on for new challenges): see the rules matrix rows for what they do */
  strict?: boolean
  github?: {
    minChangedLines?: number
    countPullRequests?: boolean
    mergedOnly?: boolean
    /** One shared repository everyone pushes to */
    repo?: string
    minCommits?: number
    languages?: string[]
    paths?: string[]
    /** Only real code counts: no docs, notes, config, or whitespace and comment-only edits */
    codeOnly?: boolean
    /** Each member names their own repository when joining */
    ownRepo?: boolean
    /** Only commits pushed during the day count, so backdated ones don't */
    pushedInWindow?: boolean
    /** Each day's commit must add a new code file */
    newFile?: boolean
    /** A file gaining more counted lines than this in one commit goes to the host */
    reviewOver?: number
  }
  solana?: { cluster: 'mainnet-beta' | 'devnet'; activity: 'deploy' | 'transaction' | 'program'; programId?: string }
  leetcode?: { newOnly: boolean; minDifficulty?: 'Easy' | 'Medium' | 'Hard'; minMediumHard?: number; assigned?: 'daily' | 'list'; schedule?: string[][] }
  codeforces?: { minRating?: number }
  wakatime?: { minMinutes: number }
  duolingo?: { minXp: number }
  chesscom?: ChessSettings
  lichess?: ChessSettings
  post?: { platforms: PostPlatform[]; tag?: string; dayNumber?: boolean }
  friends?: { minConfirms: number }
  checkin?: { place?: Place; radiusM: number; minMinutes?: number }
  youtube?: { minUploads: number }
  twitch?: { minMinutes: number }
  steam?: { appId: number; game?: string }
  todoist?: { minTasks: number }
  camera?: { exercise: Exercise; reps: number }
  health?: { metric: 'steps' | 'distance'; threshold: number }
  photo?: { instructions: string }
  reading?: ReadingSettings
  criteria?: Criterion[]
}

export interface QuizQuestion {
  q: string
  options: string[]
  /** Index of the right option. Only hosts ever see it. */
  answer: number
}

/** A reading challenge: the host's book, pages per day, minutes a day and the daily quiz. */
export interface ReadingSettings {
  bookId: string
  bookTitle: string
  pageCount: number
  /** [first, last] page per day, 1-based */
  plan: [number, number][]
  minMinutes: number
  quiz: 'host' | 'ai'
  questions?: QuizQuestion[][]
  questionsPerDay: number
  passPercent: number
  attempts: number
}
