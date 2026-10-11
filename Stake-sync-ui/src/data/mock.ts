// Placeholder data until the API is wired up. Shapes live in ./types.ts.
import type {
  Achievement,
  Challenge,
  ChatMessage,
  DayRecord,
  Dispute,
  FeedItem,
  LeaderRow,
  Notice,
  Participation,
  Person,
  Txn,
} from './types'

export const TODAY = '2026-10-08'
/** The app's notion of "now" for placeholder data: 6:47 pm in Lagos. */
export const NOW = '2026-10-08T17:47:00Z'

export const people = {
  you: { name: 'Ladipo Samuel', handle: 'ladipo', hue: 225 },
  hailey: { name: 'Hailey Okafor', handle: 'hailey', hue: 340 },
  samuel: { name: 'Samuel Adeyemi', handle: 'samuel', hue: 30 },
  tobi: { name: 'Tobi Bakare', handle: 'tobi', hue: 160 },
  amara: { name: 'Amara Nwosu', handle: 'amara', hue: 270 },
  kemi: { name: 'Kemi Alabi', handle: 'kemi', hue: 10 },
  dayo: { name: 'Dayo Ogun', handle: 'dayo', hue: 195 },
  ife: { name: 'Ifeoluwa Eze', handle: 'ife', hue: 95 },
  superteam: { name: 'Superteam Nigeria', handle: 'superteam-ng', hue: 250 },
  unilag: { name: 'UNILAG CS Society', handle: 'unilag-cs', hue: 205 },
} satisfies Record<string, Person>

export const challenges: Challenge[] = [
  {
    id: '30-days-of-code',
    title: '30 Days of Code',
    summary: 'Ship qualifying code on 25 of the next 30 days.',
    description:
      'A month of steady building. Any public repository counts, as long as the work is real: commits with meaningful diffs, pull requests or releases. Formatting-only and empty commits are filtered out.',
    category: 'Coding',
    providers: ['GitHub'],
    creator: people.tobi,
    org: { name: 'Stake-Sync', slug: 'stake-sync' },
    participants: 842,
    stake: 20,
    stakeMode: 'fixed',
    sponsorPool: 5000,
    durationDays: 30,
    mode: 'days',
    requirement: 'Qualifying GitHub activity on at least 25 of 30 days',
    requiredDays: 25,
    freeStrikes: 3,
    penalties: [5, 10, 15],
    startsAt: '2026-09-21',
    joinBy: '2026-09-20',
    difficulty: 'Steady',
    privacy: 'public',
    verificationLevel: 'Verified user',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 2 },
    status: 'live',
  },
  {
    id: 'solana-builder-30',
    title: '30-Day Solana Builder Challenge',
    summary: 'Push code and deploy to devnet every week for a month.',
    description:
      'Superteam Nigeria is backing 500 builders to go from idea to deployed program. Commit on GitHub at least five days a week and deploy or upgrade a program on Solana devnet once a week.',
    category: 'Web3',
    providers: ['GitHub', 'Solana'],
    creator: people.superteam,
    org: { name: 'Superteam Nigeria', slug: 'superteam-ng' },
    participants: 488,
    limit: 500,
    stake: 10,
    stakeMode: 'fixed',
    sponsorPool: 10000,
    durationDays: 30,
    mode: 'days',
    requirement: 'GitHub activity 5 days a week and one devnet deployment each week',
    requiredDays: 22,
    freeStrikes: 3,
    penalties: [5, 10, 15],
    startsAt: '2026-10-03',
    joinBy: '2026-10-02',
    difficulty: 'Hard',
    privacy: 'public',
    verificationLevel: 'Enhanced',
    distribution: 'Weighted by verified progress, capped at 3× the median share',
    freeze: { allowed: true, days: 3 },
    status: 'live',
  },
  {
    id: 'unilag-dsa-grind',
    title: 'UNILAG DSA Grind',
    summary: '50 LeetCode problems you have not solved before.',
    description:
      'Twenty of us, one month, fifty new problems each. Only problems you had not already solved before the start date count, and at least ten must be Medium or Hard.',
    category: 'Learning',
    providers: ['LeetCode'],
    creator: people.unilag,
    org: { name: 'UNILAG CS Society', slug: 'unilag-cs' },
    participants: 20,
    limit: 20,
    stake: 5,
    stakeMode: 'fixed',
    sponsorPool: 0,
    durationDays: 30,
    mode: 'count',
    requirement: '50 previously unsolved problems, 10 or more Medium/Hard',
    targetCount: 50,
    countUnit: 'problems',
    freeStrikes: 0,
    penalties: [],
    startsAt: '2026-09-25',
    joinBy: '2026-09-24',
    difficulty: 'Hard',
    privacy: 'private',
    verificationLevel: 'Verified user',
    distribution: 'Forfeited stakes split between finishers',
    freeze: { allowed: false, days: 0 },
    status: 'live',
  },
  {
    id: 'lagos-10k-buildup',
    title: 'Lagos 10K Build-up',
    summary: 'Run four times a week until you can finish 10K.',
    description:
      'Eight weeks from easy jogs to a full 10K. Each week needs four runs recorded by your phone or watch and synced from Apple Health or Health Connect; the final week needs one continuous 10 km run. Activities typed in by hand do not count.',
    category: 'Fitness',
    providers: ['Health'],
    creator: people.kemi,
    participants: 1290,
    stake: 15,
    stakeMode: 'range',
    stakeRange: [5, 50],
    sponsorPool: 2500,
    durationDays: 56,
    mode: 'days',
    requirement: '4 recorded runs a week, then one 10 km run',
    requiredDays: 32,
    freeStrikes: 3,
    penalties: [5, 10, 15],
    startsAt: '2026-10-12',
    joinBy: '2026-10-11',
    difficulty: 'Steady',
    privacy: 'public',
    verificationLevel: 'Verified user',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 5 },
    status: 'open',
  },
  {
    id: 'anchor-in-14',
    title: 'Learn Anchor in 14 Days',
    summary: 'Deploy one new Anchor program to devnet every other day.',
    description:
      'Seven programs in two weeks, from a counter to an escrow. Each deployment must be a new program ID owned by your connected wallet.',
    category: 'Web3',
    providers: ['Solana', 'GitHub'],
    creator: people.amara,
    participants: 214,
    stake: 10,
    stakeMode: 'fixed',
    sponsorPool: 1500,
    durationDays: 14,
    mode: 'count',
    requirement: '7 new devnet program deployments',
    targetCount: 7,
    countUnit: 'deployments',
    freeStrikes: 1,
    penalties: [10, 15],
    startsAt: '2026-10-10',
    joinBy: '2026-10-09',
    difficulty: 'Hard',
    privacy: 'public',
    verificationLevel: 'Verified user',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: false, days: 0 },
    status: 'open',
  },
  {
    id: 'tutorial-a-week',
    title: 'One Tutorial a Week',
    summary: 'Publish four technical tutorials in a month.',
    description:
      'Write and publish a tutorial each week to a public GitHub repository or docs site backed by one. Each needs at least 800 words and working code samples.',
    category: 'Writing',
    providers: ['GitHub'],
    creator: people.hailey,
    participants: 167,
    stake: 0,
    stakeMode: 'none',
    sponsorPool: 800,
    durationDays: 28,
    mode: 'count',
    requirement: '4 merged tutorial pull requests',
    targetCount: 4,
    countUnit: 'tutorials',
    freeStrikes: 1,
    penalties: [],
    startsAt: '2026-10-13',
    joinBy: '2026-10-12',
    difficulty: 'Starter',
    privacy: 'public',
    verificationLevel: 'Basic',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 7 },
    status: 'open',
  },
  {
    id: 'leetcode-21',
    title: 'Daily LeetCode, 21 Days',
    summary: 'One accepted submission every day for three weeks.',
    description:
      'Small and daily. Any difficulty counts, but resubmitting a problem you already solved does not.',
    category: 'Coding',
    providers: ['LeetCode'],
    creator: people.dayo,
    participants: 2310,
    stake: 5,
    stakeMode: 'range',
    stakeRange: [0, 25],
    sponsorPool: 0,
    durationDays: 21,
    mode: 'days',
    requirement: 'A new accepted submission on at least 19 of 21 days',
    requiredDays: 19,
    freeStrikes: 2,
    penalties: [5, 10],
    startsAt: '2026-10-09',
    joinBy: '2026-10-09',
    difficulty: 'Starter',
    privacy: 'public',
    verificationLevel: 'Basic',
    distribution: 'Forfeited stakes split between finishers',
    freeze: { allowed: true, days: 1 },
    status: 'open',
  },
  {
    id: 'ship-month-oct',
    title: 'Solana Ship Month',
    summary: 'Ship a mainnet program or dApp by the end of the month.',
    description:
      'A month to get something real on mainnet. Weekly GitHub progress plus one verified mainnet deployment by day 30.',
    category: 'Building',
    providers: ['GitHub', 'Solana'],
    creator: people.superteam,
    org: { name: 'Superteam Nigeria', slug: 'superteam-ng' },
    participants: 312,
    stake: 12,
    stakeMode: 'fixed',
    sponsorPool: 6000,
    durationDays: 30,
    mode: 'days',
    requirement: 'Weekly GitHub activity and a mainnet deployment by day 30',
    requiredDays: 4,
    freeStrikes: 1,
    penalties: [10],
    startsAt: '2026-09-01',
    joinBy: '2026-08-31',
    difficulty: 'Hard',
    privacy: 'public',
    verificationLevel: 'Enhanced',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: false, days: 0 },
    status: 'ended',
  },
]

export function getChallenge(id: string) {
  return challenges.find((c) => c.id === id)
}

function days(total: number, today: number, missed: number[], extra: Record<number, DayRecord['state']> = {}) {
  return Array.from({ length: total }, (_, i): DayRecord => {
    const day = i + 1
    if (extra[day]) return { day, state: extra[day] }
    if (day > today) return { day, state: 'upcoming' }
    if (missed.includes(day)) return { day, state: 'failed' }
    return { day, state: 'verified' }
  })
}

export const participations: Participation[] = [
  {
    challengeId: '30-days-of-code',
    today: 18,
    days: days(30, 18, [7, 13]),
    strikesUsed: 2,
    stake: 20,
    position: 126,
    freezeUsed: false,
    nextDeadline: '2026-10-08T23:59:00+01:00',
    history: [
      { id: 'v1', at: '2026-10-08T10:14:00Z', day: 18, state: 'verified', provider: 'GitHub', detail: '3 commits to ladipo/escrow-cli, 214 lines changed' },
      { id: 'v2', at: '2026-10-07T21:40:00Z', day: 17, state: 'verified', provider: 'GitHub', detail: 'Merged PR #41 in ladipo/escrow-cli' },
      { id: 'v3', at: '2026-10-06T23:10:00Z', day: 16, state: 'verified', provider: 'GitHub', detail: 'Verified on retry after GitHub was unreachable for 2 hours' },
      { id: 'v4', at: '2026-10-06T20:55:00Z', day: 16, state: 'unavailable', provider: 'GitHub', detail: 'GitHub API unreachable. Nothing counted against you; retrying' },
      { id: 'v5', at: '2026-10-05T19:02:00Z', day: 15, state: 'verified', provider: 'GitHub', detail: '5 commits across 2 repositories' },
      { id: 'v6', at: '2026-10-03T23:59:00Z', day: 13, state: 'failed', provider: 'GitHub', detail: 'No qualifying activity. 1 strike used' },
    ],
  },
  {
    challengeId: 'solana-builder-30',
    today: 6,
    days: days(30, 6, [], { 6: 'pending' }),
    strikesUsed: 0,
    stake: 10,
    position: 41,
    freezeUsed: false,
    nextDeadline: '2026-10-08T23:59:00+01:00',
    history: [
      { id: 'b1', at: '2026-10-08T08:30:00Z', day: 6, state: 'pending', provider: 'Solana', detail: 'Waiting for devnet deployment to finalize' },
      { id: 'b2', at: '2026-10-07T18:12:00Z', day: 5, state: 'verified', provider: 'GitHub', detail: '2 commits to ladipo/stake-pool' },
    ],
  },
  {
    challengeId: 'unilag-dsa-grind',
    today: 14,
    days: days(30, 14, [], { 9: 'disputed' }),
    count: 31,
    strikesUsed: 0,
    stake: 5,
    position: 3,
    freezeUsed: false,
    nextDeadline: '2026-10-24T23:59:00+01:00',
    history: [
      { id: 'u1', at: '2026-10-08T07:45:00Z', state: 'verified', provider: 'LeetCode', detail: 'Accepted: 238. Product of Array Except Self (Medium)' },
      { id: 'u2', at: '2026-10-03T12:00:00Z', day: 9, state: 'disputed', provider: 'LeetCode', detail: '2 accepted submissions not counted. You opened a dispute' },
    ],
  },
]

export function getParticipation(id: string) {
  return participations.find((p) => p.challengeId === id)
}

export const leaderboard: LeaderRow[] = [
  { rank: 1, person: people.hailey, completed: 18, consistency: 100 },
  { rank: 2, person: people.samuel, completed: 18, consistency: 100 },
  { rank: 3, person: people.amara, completed: 18, consistency: 100 },
  { rank: 4, person: people.dayo, completed: 18, consistency: 100 },
  { rank: 5, person: people.ife, completed: 17, consistency: 94 },
  { rank: 6, person: people.kemi, completed: 17, consistency: 94 },
  { rank: 126, person: people.you, completed: 16, consistency: 89, you: true },
]

export const chat: ChatMessage[] = [
  {
    id: 'm1',
    person: people.tobi,
    at: '2026-09-21T08:00:00Z',
    body: 'Welcome in. Formatting-only commits and empty commits are filtered, so make each day count. Post what you are building below.',
    pinned: true,
    announcement: true,
  },
  {
    id: 'm2',
    person: people.samuel,
    at: '2026-10-08T07:12:00Z',
    body: 'Day 18 done before work for once. Finally got the escrow tests green.',
    reactions: [{ emoji: '🔥', count: 24 }, { emoji: '👏', count: 9, mine: true }],
  },
  {
    id: 'm3',
    person: people.hailey,
    at: '2026-10-08T08:40:00Z',
    body: '@samuel which test framework? Bankrun has been fast for me.',
    replyTo: 'm2',
  },
  {
    id: 'm4',
    person: people.ife,
    at: '2026-10-08T09:05:00Z',
    body: 'Used my second strike yesterday. Power cut all evening. Not losing the third.',
    reactions: [{ emoji: '💪', count: 31 }],
  },
]

export const feed: FeedItem[] = [
  { id: 'f1', at: '2026-10-08T09:30:00Z', text: '512 participants have completed today’s requirement', kind: 'milestone' },
  { id: 'f2', at: '2026-10-08T07:12:00Z', text: 'Samuel completed Day 18', kind: 'day' },
  { id: 'f3', at: '2026-10-08T06:58:00Z', text: 'Hailey moved into the top 10', kind: 'rank' },
  { id: 'f4', at: '2026-10-07T22:10:00Z', text: 'Kemi completed Day 17', kind: 'day' },
]

export const notices: Notice[] = [
  { id: 'n1', kind: 'deadline', at: '2026-10-08T17:00:00Z', title: 'Day 6 needs a devnet deployment', body: '30-Day Solana Builder Challenge. You have until 11:59 pm.', href: '/dashboard', unread: true },
  { id: 'n2', kind: 'verified', at: '2026-10-08T10:14:00Z', title: 'Day 18 verified', body: '30 Days of Code. 3 commits to ladipo/escrow-cli.', href: '/dashboard', unread: true },
  { id: 'n3', kind: 'dispute', at: '2026-10-07T15:00:00Z', title: 'Your dispute needs more evidence', body: 'UNILAG DSA Grind, day 9. Add links to the two submissions.', href: '/disputes', unread: true },
  { id: 'n4', kind: 'reward', at: '2026-10-02T12:00:00Z', title: '$26.20 ready to claim', body: 'Solana Ship Month settled. Your stake plus your share of the sponsor pool.', href: '/wallet' },
  { id: 'n5', kind: 'message', at: '2026-10-08T08:40:00Z', title: 'Hailey replied to Samuel', body: '“which test framework? Bankrun has been fast for me.”', href: '/c/30-days-of-code' },
  { id: 'n6', kind: 'strike', at: '2026-10-03T23:59:00Z', title: 'You used a strike on day 13', body: '30 Days of Code. 1 strike left before penalties start.', href: '/dashboard' },
  { id: 'n7', kind: 'announcement', at: '2026-10-01T09:00:00Z', title: 'Superteam Nigeria', body: 'Office hours every Friday at 5 pm for builders in the challenge.', href: '/c/solana-builder-30' },
  { id: 'n8', kind: 'leaderboard', at: '2026-09-30T09:00:00Z', title: 'You moved up 38 places', body: 'UNILAG DSA Grind. You are now 3rd.', href: '/c/unilag-dsa-grind' },
]

export const disputes: Dispute[] = [
  {
    id: 'd-1042',
    challengeId: 'unilag-dsa-grind',
    day: 9,
    opened: '2026-10-03T12:20:00Z',
    status: 'Needs evidence',
    reason: 'Two accepted submissions (Medium) were not counted toward my total.',
    amountLocked: 5,
    timeline: [
      { at: '2026-10-03T12:20:00Z', text: 'You opened the dispute' },
      { at: '2026-10-04T09:00:00Z', text: 'A moderator started reviewing LeetCode data' },
      { at: '2026-10-07T15:00:00Z', text: 'Moderator asked for links to both submissions' },
    ],
  },
  {
    id: 'd-0977',
    challengeId: 'ship-month-oct',
    day: 22,
    opened: '2026-09-23T08:00:00Z',
    status: 'Approved',
    reason: 'Deployment was made from a second wallet I own, linked after the fact.',
    amountLocked: 0,
    timeline: [
      { at: '2026-09-23T08:00:00Z', text: 'You opened the dispute' },
      { at: '2026-09-24T11:30:00Z', text: 'Wallet ownership confirmed by signature' },
      { at: '2026-09-24T11:32:00Z', text: 'Approved. Day 22 marked complete' },
    ],
  },
]

export const transactions: Txn[] = [
  { id: 't1', at: '2026-10-02T12:00:00Z', kind: 'Stake returned', challengeId: 'ship-month-oct', amount: 12, signature: '4xQh…9Lme' },
  { id: 't2', at: '2026-10-02T12:00:00Z', kind: 'Reward claimed', challengeId: 'ship-month-oct', amount: 14.2, signature: '4xQh…9Lme' },
  { id: 't3', at: '2026-10-02T18:40:00Z', kind: 'Stake deposited', challengeId: 'solana-builder-30', amount: -10, signature: '2bNf…kP3s' },
  { id: 't4', at: '2026-09-24T10:02:00Z', kind: 'Stake deposited', challengeId: 'unilag-dsa-grind', amount: -5, signature: '9mRt…aa1Q' },
  { id: 't5', at: '2026-09-20T16:20:00Z', kind: 'Stake deposited', challengeId: '30-days-of-code', amount: -20, signature: '7cWe…Yu2D' },
  { id: 't6', at: '2026-08-31T09:15:00Z', kind: 'Stake deposited', challengeId: 'ship-month-oct', amount: -12, signature: '5pLk…Hh8v' },
]

export const wallet = {
  address: '7Gk3…q9Xa',
  available: 84.5,
  locked: 35,
  claimable: 26.2,
  forfeited: 0,
  lifetimeRewards: 61.75,
}

export const profile = {
  person: people.you,
  bio: 'Backend engineer in Lagos. Writing Solana programs after hours.',
  score: 941,
  entered: 42,
  completed: 39,
  joined: 'March 2025',
  connected: [
    { provider: 'GitHub' as const, account: 'ladipo' },
    { provider: 'Solana' as const, account: '7Gk3…q9Xa' },
    { provider: 'LeetCode' as const, account: 'ladipo_s' },
  ],
  orgs: ['Superteam Nigeria', 'UNILAG CS Society'],
}

export const achievements: Achievement[] = [
  { id: 'a1', title: 'Solana Ship Month', provider: 'Solana', earned: 'October 2026', detail: 'Mainnet deployment verified' },
  { id: 'a2', title: 'DSA 50', provider: 'LeetCode', earned: 'July 2026', detail: '50 new problems, 18 Medium/Hard' },
  { id: 'a3', title: '30 Days of Code', provider: 'GitHub', earned: 'May 2026', detail: '28 of 30 days verified' },
  { id: 'a4', title: 'Learn Anchor in 14 Days', provider: 'Solana', earned: 'April 2026', detail: '7 programs deployed' },
]

export const pastChallenges = [
  { id: 'ship-month-oct', title: 'Solana Ship Month', result: 'Completed', when: 'Sep 2026', earned: 26.2 },
  { id: 'x2', title: 'DSA 50', result: 'Completed', when: 'Jul 2026', earned: 9.4 },
  { id: 'x3', title: 'Run 100 km in June', result: 'Not completed', when: 'Jun 2026', earned: -3 },
  { id: 'x4', title: '30 Days of Code', result: 'Completed', when: 'May 2026', earned: 25.9 },
]

export const org = {
  name: 'Superteam Nigeria',
  slug: 'superteam-ng',
  plan: 'Organization plan',
  members: 1840,
  sponsored: 16000,
  challenges: ['solana-builder-30', 'ship-month-oct'],
  stats: {
    active: 488,
    onTrack: 412,
    atRisk: 61,
    out: 15,
    dailyCompletion: [74, 81, 79, 85, 83, 88],
  },
}

export const categories: Challenge['category'][] = [
  'Coding',
  'Web3',
  'Fitness',
  'Learning',
  'Building',
  'Writing',
  'Content Creation',
  'Productivity',
]

export type OrgRole = 'Owner' | 'Admin' | 'Moderator' | 'Member'

export const orgMembers: { person: Person; role: OrgRole; joined: string; challenges: number; completion: number }[] = [
  { person: people.amara, role: 'Owner', joined: '2025-01-10', challenges: 9, completion: 100 },
  { person: people.you, role: 'Admin', joined: '2025-03-02', challenges: 7, completion: 86 },
  { person: people.tobi, role: 'Moderator', joined: '2025-04-18', challenges: 6, completion: 83 },
  { person: people.hailey, role: 'Member', joined: '2025-06-01', challenges: 5, completion: 100 },
  { person: people.samuel, role: 'Member', joined: '2025-07-22', challenges: 4, completion: 75 },
  { person: people.kemi, role: 'Member', joined: '2025-09-09', challenges: 3, completion: 67 },
  { person: people.ife, role: 'Member', joined: '2026-01-14', challenges: 2, completion: 50 },
  { person: people.dayo, role: 'Member', joined: '2026-05-30', challenges: 1, completion: 100 },
]

export const atRisk: { person: Person; challengeId: string; strikesUsed: number; lastVerified: string }[] = [
  { person: people.ife, challengeId: 'solana-builder-30', strikesUsed: 2, lastVerified: '2026-10-05' },
  { person: people.kemi, challengeId: 'solana-builder-30', strikesUsed: 2, lastVerified: '2026-10-06' },
  { person: people.dayo, challengeId: 'solana-builder-30', strikesUsed: 3, lastVerified: '2026-10-04' },
]

export const reports: { id: string; kind: 'message' | 'account'; subject: Person; detail: string; reason: string; at: string; source: string }[] = [
  {
    id: 'r1',
    kind: 'account',
    subject: { name: 'builder_4471', handle: 'builder_4471', hue: 60 },
    detail: 'Funded from the same wallet as 3 other new accounts in this challenge',
    reason: 'Flagged by risk checks',
    at: '2026-10-08T06:10:00Z',
    source: 'Automatic',
  },
  {
    id: 'r2',
    kind: 'message',
    subject: { name: 'quickgains', handle: 'quickgains', hue: 120 },
    detail: '“DM me for a bot that auto-commits every day, guaranteed payout”',
    reason: 'Spam or scam',
    at: '2026-10-07T19:40:00Z',
    source: 'Reported by 4 members',
  },
  {
    id: 'r3',
    kind: 'account',
    subject: { name: 'devnet_dan', handle: 'devnet_dan', hue: 300 },
    detail: 'Identical deployment transactions submitted as proof by two accounts',
    reason: 'Possible duplicate proof',
    at: '2026-10-07T11:05:00Z',
    source: 'Automatic',
  },
]

export const announcements: { id: string; challengeId: string; body: string; at: string; pinned: boolean; reach: number }[] = [
  { id: 'an1', challengeId: 'solana-builder-30', body: 'Office hours every Friday at 5 pm for builders in the challenge. Bring your deploy errors.', at: '2026-10-01T09:00:00Z', pinned: true, reach: 471 },
  { id: 'an2', challengeId: 'solana-builder-30', body: 'Week 1 is done. 412 of you are on track. If you used two strikes already, reach out and we’ll pair you with a mentor.', at: '2026-10-07T17:00:00Z', pinned: false, reach: 455 },
]

/* ------------------------------------------------------------ Orgs + invites */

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

export const orgsData: OrgInfo[] = [
  {
    slug: 'superteam-ng',
    name: 'Superteam Nigeria',
    person: people.superteam,
    about: 'The home for Solana builders in Nigeria. Bounties, grants and builder challenges.',
    members: 1840,
    inviteCode: 'STNG-2026',
    role: 'Admin',
    challenges: ['solana-builder-30', 'ship-month-oct'],
    sponsored: 16000,
    stats: { active: 488, onTrack: 412, atRisk: 61, out: 15, dailyCompletion: [74, 81, 79, 85, 83, 88] },
  },
  {
    slug: 'unilag-cs',
    name: 'UNILAG CS Society',
    person: people.unilag,
    about: 'Computer Science students at the University of Lagos, practising together.',
    members: 214,
    inviteCode: 'UNILAG-CS',
    role: 'Admin',
    challenges: ['unilag-dsa-grind'],
    sponsored: 0,
    stats: { active: 20, onTrack: 17, atRisk: 2, out: 1, dailyCompletion: [95, 90, 90, 85, 95, 90] },
  },
  {
    slug: 'lagos-runners',
    name: 'Lagos Runners Club',
    person: { name: 'Lagos Runners Club', handle: 'lagos-runners', hue: 25 },
    about: 'Weekend long runs and weekday training groups across Lagos.',
    members: 2650,
    inviteCode: 'RUN-LAGOS',
    role: null,
    challenges: ['lagos-10k-buildup'],
    sponsored: 2500,
    stats: { active: 1290, onTrack: 1100, atRisk: 150, out: 40, dailyCompletion: [70, 72, 75, 71, 78, 80] },
  },
]

export function getOrg(slug: string) {
  return orgsData.find((o) => o.slug === slug)
}

export function orgByInvite(code: string) {
  return orgsData.find((o) => o.inviteCode.toLowerCase() === code.toLowerCase())
}

/** Invite codes for challenges. Public challenges can be shared by their id too. */
const challengeCodes: Record<string, string> = {
  'unilag-dsa-grind': 'DSA-GRIND',
  'solana-builder-30': 'SOL-BUILD',
  '30-days-of-code': 'CODE-30',
  'lagos-10k-buildup': 'RUN-10K',
  'anchor-in-14': 'ANCHOR-14',
  'tutorial-a-week': 'WRITE-4',
  'leetcode-21': 'LC-21',
}

export function inviteCodeFor(challengeId: string) {
  return challengeCodes[challengeId] ?? challengeId.toUpperCase()
}

export function challengeByInvite(code: string) {
  const id = Object.entries(challengeCodes).find(([, c]) => c.toLowerCase() === code.toLowerCase())?.[0] ?? code
  return getChallenge(id)
}

/* --------------------------------------------------------------- Leaderboards */

export interface PersonRank {
  person: Person
  score: number
  completed: number
  rate: number
  streak: number
  top: Challenge['category']
  org?: string
  change: number
}

const extra = (name: string, handle: string, hue: number): Person => ({ name, handle, hue })

export const peopleBoard: PersonRank[] = [
  { person: people.hailey, score: 988, completed: 51, rate: 98.1, streak: 112, top: 'Coding', org: 'Superteam Nigeria', change: 0 },
  { person: people.amara, score: 974, completed: 47, rate: 97.9, streak: 86, top: 'Web3', org: 'Superteam Nigeria', change: 1 },
  { person: extra('Chidi Okeke', 'chidi', 140), score: 966, completed: 44, rate: 95.7, streak: 64, top: 'Fitness', org: 'Lagos Runners Club', change: -1 },
  { person: people.samuel, score: 958, completed: 40, rate: 95.2, streak: 58, top: 'Coding', change: 2 },
  { person: extra('Zainab Bello', 'zainab', 310), score: 951, completed: 38, rate: 97.4, streak: 71, top: 'Learning', org: 'UNILAG CS Society', change: 0 },
  { person: people.you, score: 941, completed: 39, rate: 92.9, streak: 18, top: 'Web3', org: 'Superteam Nigeria', change: 3 },
  { person: people.kemi, score: 933, completed: 36, rate: 94.7, streak: 40, top: 'Fitness', org: 'Lagos Runners Club', change: -2 },
  { person: people.tobi, score: 927, completed: 35, rate: 92.1, streak: 33, top: 'Coding', change: 0 },
  { person: extra('Musa Ibrahim', 'musa', 60), score: 919, completed: 31, rate: 93.9, streak: 27, top: 'Building', change: 4 },
  { person: people.ife, score: 904, completed: 28, rate: 90.3, streak: 12, top: 'Writing', change: -1 },
  { person: people.dayo, score: 897, completed: 26, rate: 89.7, streak: 21, top: 'Coding', org: 'UNILAG CS Society', change: 1 },
  { person: extra('Grace Udo', 'grace', 350), score: 889, completed: 24, rate: 88.9, streak: 9, top: 'Productivity', change: -3 },
]

export interface OrgRank {
  name: string
  slug: string
  person: Person
  active: number
  rate: number
  challenges: number
  sponsored: number
  change: number
}

export const orgBoard: OrgRank[] = [
  { name: 'UNILAG CS Society', slug: 'unilag-cs', person: people.unilag, active: 20, rate: 91, challenges: 6, sponsored: 0, change: 1 },
  { name: 'Superteam Nigeria', slug: 'superteam-ng', person: people.superteam, active: 488, rate: 87, challenges: 14, sponsored: 16000, change: 0 },
  { name: 'Lagos Runners Club', slug: 'lagos-runners', person: { name: 'Lagos Runners Club', handle: 'lagos-runners', hue: 25 }, active: 1290, rate: 84, challenges: 9, sponsored: 2500, change: -1 },
  { name: 'Ingressive Campus', slug: 'ingressive', person: extra('Ingressive Campus', 'ingressive', 170), active: 640, rate: 82, challenges: 11, sponsored: 6000, change: 2 },
  { name: 'Abuja Devs', slug: 'abuja-devs', person: extra('Abuja Devs', 'abuja-devs', 280), active: 215, rate: 79, challenges: 5, sponsored: 1200, change: 0 },
  { name: 'Covenant ACM', slug: 'covenant-acm', person: extra('Covenant ACM', 'covenant-acm', 200), active: 96, rate: 77, challenges: 4, sponsored: 0, change: -2 },
  { name: 'Ibadan Fit Fam', slug: 'ibadan-fit', person: extra('Ibadan Fit Fam', 'ibadan-fit', 15), active: 330, rate: 74, challenges: 7, sponsored: 800, change: 1 },
]

/* ------------------------------------------- Challenges using the newer methods */

challenges.push(
  {
    id: 'pushups-100',
    title: '100 Push-ups a Day',
    summary: 'Do 100 push-ups every day for 21 days, counted by your phone’s camera.',
    description:
      'Open Stake-Sync, prop your phone up and start a set. Your camera counts each full push-up on your phone; video never leaves it. Split the 100 across as many sets as you like.',
    category: 'Fitness',
    providers: ['Camera'],
    creator: people.kemi,
    participants: 734,
    stake: 10,
    stakeMode: 'fixed',
    sponsorPool: 1200,
    durationDays: 21,
    mode: 'days',
    requirement: '100 camera-counted push-ups on at least 18 of 21 days',
    requiredDays: 18,
    freeStrikes: 3,
    penalties: [5, 10, 15],
    startsAt: '2026-10-12',
    joinBy: '2026-10-11',
    difficulty: 'Steady',
    privacy: 'public',
    verificationLevel: 'Verified user',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 2 },
    status: 'open',
    exercise: 'pushups',
  },
  {
    id: 'steps-10k',
    title: '10,000 Steps a Day',
    summary: 'Walk 10,000 steps a day for a month, read from Apple Health or Health Connect.',
    description:
      'Your phone already counts your steps. The Stake-Sync app reads your daily total from Apple Health on iPhone or Health Connect on Android. Manually added steps don’t count.',
    category: 'Fitness',
    providers: ['Health'],
    creator: people.dayo,
    participants: 3120,
    stake: 5,
    stakeMode: 'range',
    stakeRange: [0, 25],
    sponsorPool: 3000,
    durationDays: 30,
    mode: 'days',
    requirement: '10,000 recorded steps on at least 25 of 30 days',
    requiredDays: 25,
    freeStrikes: 3,
    penalties: [5, 10, 15],
    startsAt: '2026-10-14',
    joinBy: '2026-10-13',
    difficulty: 'Starter',
    privacy: 'public',
    verificationLevel: 'Verified user',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 3 },
    status: 'open',
    metric: 'steps',
  },
  {
    id: 'read-20-pages',
    title: 'Read 20 Pages a Day',
    summary: 'Photograph the page you finished on each day. Reviewed by other readers.',
    description:
      'Take a photo of the page number you reached, in the app, each day. Photos are checked for duplicates and edits, then reviewed by other participants before they count.',
    category: 'Learning',
    providers: ['Photo'],
    creator: people.amara,
    participants: 410,
    stake: 0,
    stakeMode: 'none',
    sponsorPool: 300,
    durationDays: 30,
    mode: 'days',
    requirement: 'A photo of your progress on at least 25 of 30 days, approved by review',
    requiredDays: 25,
    freeStrikes: 3,
    penalties: [],
    startsAt: '2026-10-15',
    joinBy: '2026-10-14',
    difficulty: 'Starter',
    privacy: 'public',
    verificationLevel: 'Basic',
    distribution: 'Split equally between everyone who completes',
    freeze: { allowed: true, days: 3 },
    status: 'open',
  },
)
