// Stake-Sync platform fees. These mirror the API's defaults (GET /api/platform returns the live
// values, and each challenge keeps the fees it was created with).

export const FEES = {
  /** On top of each stake when joining. Refunded if the challenge is cancelled. */
  joinPct: 2,
  /** Of forfeited stakes (people who don't finish, and penalties). */
  forfeitPct: 10,
  /** Of each finisher's reward. Their own stake back is never charged. */
  rewardPct: 10,
}

const round = (n: number) => Math.round(n * 100) / 100

export const joinFee = (stake: number) => round((stake * FEES.joinPct) / 100)

export function feesText(hasStake: boolean) {
  return hasStake
    ? `${FEES.joinPct}% joining fee on top of your stake (refunded if the challenge is cancelled), ${FEES.forfeitPct}% of forfeited stakes, and ${FEES.rewardPct}% of each reward. Your own stake back is never charged.`
    : `${FEES.rewardPct}% of each reward.`
}
