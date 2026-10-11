/** GET /admin/treasury. Money is in USD (USDC). */
export interface Treasury {
  cluster: string
  wallet: { address: string; explorer: string; usdc: number | null } | null
  /** The escrow program's own settings; null until it's deployed and set up. */
  program: { treasury: string; matches: boolean; admin: string; joinPercent: number; platformSharePercent: number; paused: boolean } | null
  fees: { joinPercent: number; platformSharePercent: number }
  totals: { allTime: number; last30: number; joinFees: number; forfeitShare: number; heldInEscrow: number; challenges: number }
  monthly: { month: string; joinFees: number; forfeitShare: number }[]
  recent: { id: string; title: string; settledAt: string | null; total: number; joinFees: number; forfeitShare: number; finishers: number }[]
}

const months = ['Nov 2025', 'Dec 2025', 'Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026']
const joins = [0, 0, 0, 0, 0, 0, 42, 118, 236, 410, 655, 388]
const forfeits = [0, 0, 0, 0, 0, 0, 310, 742, 1390, 2210, 3480, 1960]

export const demoTreasury: Treasury = {
  cluster: 'mainnet-beta',
  wallet: { address: 'Fq3vT8sGx2r9QhKcY7mNpL4wZbD6aE1uJ5tR8yH2kM9n', explorer: 'https://explorer.solana.com/address/Fq3vT8sGx2r9QhKcY7mNpL4wZbD6aE1uJ5tR8yH2kM9n', usdc: 11941.4 },
  program: { treasury: 'Fq3vT8sGx2r9QhKcY7mNpL4wZbD6aE1uJ5tR8yH2kM9n', matches: true, admin: '7Kp2wS9dLmQ4rT6vX8zB1nC3fG5hJ7kM9pR2sU4wY6aB', joinPercent: 2, platformSharePercent: 60, paused: false },
  fees: { joinPercent: 2, platformSharePercent: 60 },
  totals: { allTime: 11941.4, last30: 2348, joinFees: 1849, forfeitShare: 10092.4, heldInEscrow: 1273.6, challenges: 46 },
  monthly: months.map((month, i) => ({ month, joinFees: joins[i], forfeitShare: forfeits[i] })),
  recent: [
    { id: 'unilag-dsa-grind', title: 'UNILAG DSA Grind', settledAt: '2026-10-07T21:00:00Z', total: 612.4, joinFees: 96, forfeitShare: 516.4, finishers: 151 },
    { id: '30-days-of-code', title: '30 Days of Code', settledAt: '2026-10-05T21:00:00Z', total: 1180, joinFees: 160, forfeitShare: 1020, finishers: 302 },
    { id: 'pushups-21', title: '100 Push-ups a Day', settledAt: '2026-10-02T21:00:00Z', total: 355.6, joinFees: 61.6, forfeitShare: 294, finishers: 118 },
    { id: 'read-20-pages', title: 'Read 20 Pages a Day', settledAt: '2026-09-28T21:00:00Z', total: 200, joinFees: 70, forfeitShare: 130, finishers: 160 },
  ],
}
