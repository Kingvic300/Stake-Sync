//! Pure settlement math, the same rules as the Solana program's `math.rs`. No storage, no I/O:
//! deterministic and unit-tested, so the backend can preview or audit any payout (PRD §30).
//! Amounts are token base units (USDC on Stellar has 7 decimals) and never negative.

pub const BPS: i128 = 10_000;

/// Total penalty: the first `free_strikes` misses cost nothing, each further miss adds the next
/// value from `ladder` (the last value repeats). Capped at the full stake.
pub fn penalty(stake: i128, missed: u32, free_strikes: u32, ladder: [u32; 3]) -> i128 {
    let penalized = missed.saturating_sub(free_strikes) as usize;
    let mut bps: i128 = 0;
    for i in 0..penalized {
        bps += ladder[i.min(2)] as i128;
        if bps >= BPS {
            return stake;
        }
    }
    stake * bps / BPS
}

/// Completion only counts proven misses. Periods with no result never count against anyone.
pub fn completed(missed: u32, period_count: u32, required_periods: u32) -> bool {
    missed <= period_count.saturating_sub(required_periods)
}

/// What a participant forfeits: their penalty if they finished, otherwise their whole stake.
pub fn forfeit(stake: i128, done: bool, penalty: i128) -> i128 {
    if done {
        penalty.min(stake)
    } else {
        stake
    }
}

/// Joining fee, charged on top of the stake.
pub fn join_fee(stake: i128, join_fee_bps: u32) -> i128 {
    stake * join_fee_bps as i128 / BPS
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Distribution {
    pub reward_per_finisher: i128,
    /// Platform share of forfeits, undistributed forfeits and rounding dust.
    pub treasury: i128,
    /// True when nobody finished and sponsors can take their money back.
    pub sponsors_reclaim: bool,
}

/// Splits the pot once every participant has settled. The platform keeps `fee_bps` of forfeits;
/// finishers split the rest plus all sponsor money equally. A finisher's own stake is never charged.
pub fn distribute(sponsor_pool: i128, forfeited: i128, finishers: u32, fee_bps: u32, forfeits_to_finishers: bool) -> Distribution {
    let fee = forfeited * fee_bps as i128 / BPS;
    let forfeit_net = forfeited - fee;
    if finishers == 0 {
        return Distribution { reward_per_finisher: 0, treasury: forfeited, sponsors_reclaim: true };
    }
    let pool = sponsor_pool + if forfeits_to_finishers { forfeit_net } else { 0 };
    let reward_per_finisher = pool / finishers as i128;
    let dust = pool - reward_per_finisher * finishers as i128;
    let undistributed = if forfeits_to_finishers { 0 } else { forfeit_net };
    Distribution { reward_per_finisher, treasury: fee + undistributed + dust, sponsors_reclaim: false }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LADDER: [u32; 3] = [500, 1_000, 1_500];

    #[test]
    fn strikes_absorb_first_misses() {
        assert_eq!(penalty(200_000_000, 3, 3, LADDER), 0);
        assert_eq!(penalty(200_000_000, 4, 3, LADDER), 10_000_000);
        assert_eq!(penalty(200_000_000, 5, 3, LADDER), 30_000_000);
        assert_eq!(penalty(200_000_000, 6, 3, LADDER), 60_000_000);
        assert_eq!(penalty(200_000_000, 7, 3, LADDER), 90_000_000);
    }

    #[test]
    fn penalty_never_exceeds_stake() {
        assert_eq!(penalty(200_000_000, 100, 0, [5_000, 5_000, 5_000]), 200_000_000);
        assert_eq!(penalty(0, 10, 0, LADDER), 0);
    }

    #[test]
    fn platform_keeps_sixty_percent_of_forfeits() {
        assert_eq!(join_fee(200_000_000, 200), 4_000_000);
        let d = distribute(1_000_000_000, 200_000_000, 2, 6_000, true);
        assert_eq!(d.treasury, 120_000_000);
        assert_eq!(d.reward_per_finisher, 540_000_000);
    }

    #[test]
    fn completion_counts_only_proven_misses() {
        assert!(completed(5, 30, 25));
        assert!(!completed(6, 30, 25));
        assert!(completed(0, 30, 30));
    }

    #[test]
    fn distribution_conserves_funds() {
        let stakes = [200_000_000i128, 200_000_000, 150_000_000, 70_000_000];
        for fee in [0u32, 1_000, 6_000] {
            for to_finishers in [true, false] {
                for mask in 0u8..16 {
                    let sponsor = 50_000_000_003i128;
                    let (mut forfeited, mut finishers, mut returned) = (0, 0u32, 0);
                    for (i, s) in stakes.iter().enumerate() {
                        let done = mask & (1 << i) != 0;
                        let p = if done { penalty(*s, 4, 3, LADDER) } else { 0 };
                        let f = forfeit(*s, done, p);
                        forfeited += f;
                        if done {
                            finishers += 1;
                            returned += s - f;
                        }
                    }
                    let d = distribute(sponsor, forfeited, finishers, fee, to_finishers);
                    let rewards = d.reward_per_finisher * finishers as i128;
                    let sponsor_back = if d.sponsors_reclaim { sponsor } else { 0 };
                    let total_in: i128 = stakes.iter().sum::<i128>() + sponsor;
                    assert_eq!(returned + rewards + d.treasury + sponsor_back, total_in);
                }
            }
        }
    }
}
