use soroban_sdk::{contracttype, Address, BytesN, Vec};

/// Longest challenge, in periods. Each participant bitmap is a u128, one bit per period.
pub const MAX_PERIODS: u32 = 128;
/// Most disputes one participant can have open at once. Each holds that participant's settlement.
pub const MAX_OPEN_DISPUTES: u32 = 3;

/// Platform settings. The admin governs settings and the verifier key, but nothing here lets any
/// key move escrowed funds (PRD §17, §29).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    pub admin: Address,
    /// Backend key that records verification results.
    pub verifier: Address,
    /// Receives the platform fee and undistributed forfeits.
    pub treasury: Address,
    /// Stellar Asset Contract of the stake token (Circle USDC on mainnet).
    pub token: Address,
    /// Platform's share of forfeited stakes and penalties; finishers split the rest.
    pub fee_bps: u32,
    /// Fee charged on top of each stake when joining.
    pub join_fee_bps: u32,
    /// Stops new challenges and new joins. Running challenges, claims and refunds keep working.
    pub paused: bool,
}

/// Platform fees in basis points (100 = 1%).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Fees {
    /// Platform's share of forfeited stakes and penalties (the rest goes to finishers).
    pub forfeit_bps: u32,
    /// On top of each stake when joining.
    pub join_bps: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ConfigUpdate {
    pub admin: Option<Address>,
    pub verifier: Option<Address>,
    pub treasury: Option<Address>,
    /// Platform share of forfeits, basis points.
    pub forfeit_bps: Option<u32>,
    /// Joining fee, basis points.
    pub join_bps: Option<u32>,
    pub paused: Option<bool>,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum ChallengeStatus {
    /// Accepting joins and recording results until settlement.
    Open = 0,
    /// Every participant settled; claims open.
    Settled = 1,
    /// Cancelled before it started; everyone gets their money back.
    Cancelled = 2,
}

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Outcome {
    Verified = 0,
    Missed = 1,
    /// The verification provider was unavailable. Protects the period from ever becoming a miss.
    Excused = 2,
}

/// Rules a creator picks when creating a challenge. Locked once created.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChallengeArgs {
    /// sha256 of the full off-chain rules document participants accept.
    pub rules_hash: BytesN<32>,
    /// Equal min and max means a fixed stake; both zero means no stake.
    pub stake_min: i128,
    pub stake_max: i128,
    pub start_ts: u64,
    pub period_secs: u64,
    pub period_count: u32,
    pub required_periods: u32,
    pub join_deadline: u64,
    pub dispute_window_secs: u64,
    pub free_strikes: u32,
    /// Extra share of the stake lost on each miss after the free strikes, in basis points.
    /// One to three steps; the last one repeats for further misses.
    pub penalty_bps: Vec<u32>,
    pub freeze_periods: u32,
    /// 0 means unlimited.
    pub max_participants: u32,
    /// Share forfeited stakes with finishers; otherwise they go to the treasury.
    pub forfeits_to_finishers: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Challenge {
    pub id: u64,
    pub creator: Address,
    pub token: Address,
    /// Treasury at creation. Finalize pays only here, so a later config change can't redirect fees.
    pub treasury: Address,
    pub rules_hash: BytesN<32>,
    pub stake_min: i128,
    pub stake_max: i128,
    pub start_ts: u64,
    pub period_secs: u64,
    pub period_count: u32,
    pub required_periods: u32,
    pub join_deadline: u64,
    pub dispute_window_secs: u64,
    pub free_strikes: u32,
    pub penalty_bps: Vec<u32>,
    pub freeze_periods: u32,
    pub max_participants: u32,
    pub forfeits_to_finishers: bool,
    /// Copied from Config at creation, so later fee changes never touch running challenges.
    pub fee_bps: u32,
    pub join_fee_bps: u32,

    pub status: ChallengeStatus,
    pub participant_count: u32,
    pub total_staked: i128,
    /// Joining fees held in escrow; paid to the treasury at finalize, refunded on cancel.
    pub join_fees: i128,
    pub sponsor_pool: i128,
    pub open_disputes: u32,

    pub settled_count: u32,
    pub finisher_count: u32,
    pub forfeited_total: i128,
    pub reward_per_finisher: i128,
    pub treasury_amount: i128,

    /// Tokens this challenge holds in the contract. Every deposit adds to it and every payout must
    /// fit inside it, so one challenge can never pay out another challenge's money.
    pub balance: i128,
}

impl Challenge {
    pub fn end_ts(&self) -> u64 {
        self.start_ts + self.period_secs * self.period_count as u64
    }

    /// End of a period: results for it can only be recorded after this.
    pub fn period_end(&self, period: u32) -> u64 {
        self.start_ts + self.period_secs * (period as u64 + 1)
    }

    /// Settlement opens once the last period has closed and its dispute window has passed.
    pub fn settle_after(&self) -> u64 {
        self.end_ts() + self.dispute_window_secs
    }

    /// The penalty ladder as three steps, the last repeated to fill.
    pub fn ladder(&self) -> [u32; 3] {
        let n = self.penalty_bps.len();
        let at = |i: u32| self.penalty_bps.get(i.min(n.saturating_sub(1))).unwrap_or(0);
        [at(0), at(1), at(2)]
    }
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Participant {
    pub user: Address,
    pub stake: i128,
    /// Joining fee paid on top of the stake.
    pub join_fee: i128,
    pub joined_at: u64,
    pub verified: u128,
    pub missed: u128,
    /// Provider was down: protected, can never become a miss.
    pub excused: u128,
    pub frozen: u128,
    pub disputed: u128,
    pub verified_count: u32,
    pub missed_count: u32,
    pub open_disputes: u32,
    pub freeze_used: bool,
    pub settled: bool,
    pub completed: bool,
    pub penalty: i128,
    pub claimed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sponsorship {
    pub sponsor: Address,
    pub amount: i128,
    pub reclaimed: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Config,
    NextId,
    Challenge(u64),
    Participant(u64, Address),
    Sponsorship(u64, Address),
}

pub fn bit(map: u128, i: u32) -> bool {
    map & (1u128 << i) != 0
}

pub fn set_bit(map: &mut u128, i: u32) {
    *map |= 1u128 << i;
}

pub fn clear_bit(map: &mut u128, i: u32) {
    *map &= !(1u128 << i);
}
