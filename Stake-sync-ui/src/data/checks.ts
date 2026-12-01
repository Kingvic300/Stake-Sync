import type { Provider } from './types'

/** What each check counts and refuses. Shared by the landing page and /verification. */
export interface Check {
  provider: Provider
  counts: string[]
  ignored: string[]
  example: string
}

export const CHECKS: Check[] = [
  {
    provider: 'GitHub',
    counts: ['Commits with real code changes', 'Opened and merged pull requests', 'Published releases', 'Activity on the days you need it'],
    ignored: ['Empty or formatting-only commits', 'Bulk commits backdated to fill gaps', 'Activity on repositories you don’t own or contribute to'],
    example: '30 Days of Code: qualifying activity on 25 of 30 days',
  },
  {
    provider: 'Solana',
    counts: ['Program deployments and upgrades', 'Transactions from your linked wallet', 'Interactions with specific programs', 'Activity on devnet or mainnet'],
    ignored: ['Transactions from wallets you haven’t linked', 'Self-transfers designed to look like activity'],
    example: '30-Day Solana Builder: one devnet deployment every week',
  },
  {
    provider: 'LeetCode',
    counts: ['Accepted submissions', 'Number of problems solved', 'Difficulty: Easy, Medium, Hard', 'Problems you hadn’t solved before'],
    ignored: ['Resubmitting a problem you already solved', 'Submissions that didn’t pass'],
    example: 'A campus DSA sprint: 50 new problems, 10 or more Medium or Hard',
  },
  {
    provider: 'Codeforces',
    counts: ['Accepted solutions', 'Number of problems solved', 'A minimum problem rating', 'Problems you hadn’t solved before'],
    ignored: ['Resubmitting a problem you already solved', 'Submissions that didn’t pass'],
    example: 'Contest Prep Sprint: one new 1200+ rated problem a day',
  },
  {
    provider: 'WakaTime',
    counts: ['Minutes of coding tracked in your editor', 'Coding time on the days you need it', 'Time per project and language'],
    ignored: ['Time with the editor open but idle', 'Time added by hand'],
    example: 'Code an Hour a Day: 60 tracked minutes on 25 of 30 days',
  },
  {
    provider: 'Duolingo',
    counts: ['A lesson on the day: your streak moved and you earned XP', 'Total XP earned during the challenge'],
    ignored: ['Streak freezes', 'XP from before the challenge started'],
    example: 'Duolingo streak, no excuses: a 20 XP lesson on 27 of 30 days',
  },
  {
    provider: 'Chess.com',
    counts: ['Finished games on the day', 'Rated games or wins only, if the host says so', 'Total games or wins'],
    ignored: ['Aborted games', 'Games from before the challenge started'],
    example: 'Chess.com grind: 3 finished games on 18 of 21 days',
  },
  {
    provider: 'Lichess',
    counts: ['Finished games on the day', 'Rated games or wins only, if the host says so', 'Total games or wins'],
    ignored: ['Aborted games', 'Games from before the challenge started'],
    example: '50 wins on Lichess: 50 rated wins in 30 days',
  },
  {
    provider: 'Friends',
    counts: ['Your update for the day, confirmed by other members or the host', 'Anything without an app: rizz, prayer, no junk food'],
    ignored: ['Confirming your own day', 'Days other members say didn’t happen'],
    example: '1 on 1: you and a friend confirm each other for 30 days',
  },
  {
    provider: 'Check-in',
    counts: ['Being within a set distance of the place', 'A check-in and check-out far enough apart, if the host asks', 'Your own place (locked after the first check-in) or one for everyone'],
    ignored: ['Locations that look simulated (held for review)', 'Check-ins far from the place'],
    example: 'Gym rat: 45 minutes at your gym on 21 of 30 days',
  },
  {
    provider: 'YouTube',
    counts: ['Videos and Shorts uploaded to your channel that day'],
    ignored: ['Uploads to other channels', 'Videos published before the challenge'],
    example: 'Shorts every day: an upload on 25 of 30 days',
  },
  {
    provider: 'Twitch',
    counts: ['Minutes streamed, from your past broadcasts'],
    ignored: ['Streams Twitch didn’t keep (turn on “Store past broadcasts”)'],
    example: 'Stream on schedule: an hour a day, 20 of 30 days',
  },
  {
    provider: 'Steam',
    counts: ['New achievements in the host’s chosen game, with unlock times'],
    ignored: ['Achievements you had before joining', 'Private game details'],
    example: '100% Hades: a new achievement on 15 of 30 days',
  },
  {
    provider: 'Todoist',
    counts: ['Tasks you completed that day'],
    ignored: ['Tasks completed outside the challenge days'],
    example: 'Clear your to-do list: 3 tasks on 22 of 30 days',
  },
  {
    provider: 'Post',
    counts: ['A public post on X, LinkedIn or Bluesky (TikTok coming soon), from your connected account', 'Posted during that challenge day', 'The host’s hashtag, and the day number if they ask for it'],
    ignored: ['Posts from someone else’s account', 'A post used for another day or by another member', 'Private or deleted posts'],
    example: '#100DaysOfCode: a post saying “Day N” on 90 of 100 days',
  },
  {
    provider: 'Camera',
    counts: ['Full push-ups, sit-ups and squats', 'Reps counted live by your phone camera', 'Sets spread across the day'],
    ignored: ['Half reps that don’t go all the way down', 'Arm pumps while standing instead of push-ups', 'Video, unless you choose to send it to the host'],
    example: '100 Push-ups a Day: 100 camera-counted reps on 18 of 21 days',
  },
  {
    provider: 'Health',
    counts: ['Daily steps from Apple Health or Health Connect', 'Walking and running distance', 'Data recorded by your phone or watch'],
    ignored: ['Steps you typed in by hand', 'Data added by other apps after the day ended'],
    example: '10,000 Steps a Day: synced each evening by the Stake-Sync mobile app',
  },
  {
    provider: 'Photo',
    counts: ['A photo or a short video taken today of your progress', 'Approved by the challenge host', 'If the host doesn’t review in time, checked against the challenge rules'],
    ignored: ['Old, edited or duplicate photos and videos', 'Files whose dates don’t match the day', 'The same photo used twice or by two accounts'],
    example: 'Read 20 Pages a Day: a photo of the page you reached, approved by the host',
  },
  {
    provider: 'Reading',
    counts: ['The day’s pages of the host’s book (PDF, Word or text), read in the Stake-Sync reader', 'Minutes of reading while the reader is open', 'A “still reading?” check every 10 minutes', 'A quiz on that day’s pages, written by the host or by AI'],
    ignored: ['Time with the reader closed or in the background', 'Time after a check went unanswered', 'Skipping pages', 'A quiz score below the host’s pass mark'],
    example: 'Read a textbook in 90 days: 10 pages and 30 minutes a day, 60% on each quiz',
  },
]

/** The checks grouped by what people do, for the landing page. */
export const CHECK_GROUPS: { id: string; title: string; blurb: string; providers: Provider[] }[] = [
  { id: 'code', title: 'Code', blurb: 'Commits, solved problems and time in your editor.', providers: ['GitHub', 'LeetCode', 'Codeforces', 'WakaTime', 'Solana'] },
  { id: 'learning', title: 'Learning and habits', blurb: 'Lessons, books and to-do lists, checked each day.', providers: ['Duolingo', 'Reading', 'Todoist'] },
  { id: 'games', title: 'Games', blurb: 'Finished games and achievements, read from your public profile.', providers: ['Chess.com', 'Lichess', 'Steam'] },
  { id: 'body', title: 'Fitness and places', blurb: 'Reps, steps and showing up, measured by your phone.', providers: ['Camera', 'Check-in', 'Health'] },
  { id: 'posts', title: 'Posts and video', blurb: 'Building in public, uploads and streams.', providers: ['Post', 'YouTube', 'Twitch'] },
  { id: 'anything', title: 'Anything else', blurb: 'No app for it? Friends confirm your day, or a photo is reviewed.', providers: ['Friends', 'Photo'] },
]

export const checkFor = (p: Provider) => CHECKS.find((c) => c.provider === p)
