//! Stake-Sync escrow on Stellar: commitment challenges with USDC stakes, sponsor pools, strikes,
//! disputes and deterministic settlement. A port of the Solana program with the same rules.
//! No function lets an admin move escrowed funds.
#![no_std]

use soroban_sdk::{contract, contractimpl, panic_with_error, token, Address, BytesN, ContractExecutable, Env};

mod errors;
mod events;
pub mod math;
mod state;

#[cfg(test)]
mod test;

pub use errors::Error;
pub use state::*;

use events::*;

/// Hard caps so no config change can take more: 60% of forfeits, 5% to join.
pub const MAX_FEE_BPS: u32 = 6_000;
pub const MAX_JOIN_FEE_BPS: u32 = 500;
/// Ceiling on any single stake: 1,000,000 USDC at Stellar USDC's 7 decimals.
pub const MAX_STAKE: i128 = 10_000_000_000_000;
/// How far ahead a challenge may start.
pub const MAX_START_AHEAD_SECS: u64 = 366 * 86_400;

// Storage lifetimes, in ledgers (about 5 seconds each). Entries are extended whenever they're used;
// one that does expire is archived, not deleted, and is restored the next time it's touched.
const DAY: u32 = 17_280;
const INSTANCE_EXTEND_TO: u32 = 30 * DAY;
const INSTANCE_THRESHOLD: u32 = INSTANCE_EXTEND_TO - DAY;
const ENTRY_EXTEND_TO: u32 = 90 * DAY;
const ENTRY_THRESHOLD: u32 = ENTRY_EXTEND_TO - 7 * DAY;

#[contract]
pub struct StakeSync;

// ---------- storage ----------

fn bump_instance(env: &Env) {
    env.storage().instance().extend_ttl(INSTANCE_THRESHOLD, INSTANCE_EXTEND_TO);
}

fn config(env: &Env) -> Config {
    env.storage().instance().get(&DataKey::Config).unwrap()
}

fn load<T: soroban_sdk::TryFromVal<Env, soroban_sdk::Val>>(env: &Env, key: &DataKey, missing: Error) -> T {
    match env.storage().persistent().get::<DataKey, T>(key) {
        Some(v) => {
            env.storage().persistent().extend_ttl(key, ENTRY_THRESHOLD, ENTRY_EXTEND_TO);
            v
        }
        None => panic_with_error!(env, missing),
    }
}

fn save<T: soroban_sdk::IntoVal<Env, soroban_sdk::Val>>(env: &Env, key: &DataKey, value: &T) {
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, ENTRY_THRESHOLD, ENTRY_EXTEND_TO);
}

fn challenge(env: &Env, id: u64) -> Challenge {
    load(env, &DataKey::Challenge(id), Error::ChallengeNotFound)
}

fn participant(env: &Env, id: u64, user: &Address) -> Participant {
    load(env, &DataKey::Participant(id, user.clone()), Error::ParticipantNotFound)
}

fn now(env: &Env) -> u64 {
    env.ledger().timestamp()
}

fn ensure(env: &Env, ok: bool, err: Error) {
    if !ok {
        panic_with_error!(env, err);
    }
}

fn add(env: &Env, a: i128, b: i128) -> i128 {
    a.checked_add(b).unwrap_or_else(|| panic_with_error!(env, Error::Overflow))
}

fn validate_fees(env: &Env, fees: &Fees) {
    ensure(env, fees.forfeit_bps <= MAX_FEE_BPS && fees.join_bps <= MAX_JOIN_FEE_BPS, Error::FeeTooHigh);
}

/// The only way funds leave the contract: a rule-checked payout from one challenge's own balance.
fn pay_out(env: &Env, c: &mut Challenge, to: &Address, amount: i128) {
    if amount == 0 {
        return;
    }
    ensure(env, amount > 0 && amount <= c.balance, Error::InsufficientEscrow);
    c.balance -= amount;
    token::Client::new(env, &c.token).transfer(&env.current_contract_address(), to, &amount);
}

fn deposit(env: &Env, c: &mut Challenge, from: &Address, amount: i128) {
    if amount == 0 {
        return;
    }
    token::Client::new(env, &c.token).transfer(from, &env.current_contract_address(), &amount);
    c.balance = add(env, c.balance, amount);
}

fn validate_rules(env: &Env, a: &ChallengeArgs, now: u64) {
    ensure(env, a.start_ts > now, Error::StartInPast);
    ensure(env, a.start_ts <= now + MAX_START_AHEAD_SECS, Error::InvalidRules);
    ensure(env, a.period_secs >= 60 && a.period_secs <= 30 * 86_400, Error::InvalidRules);
    ensure(env, a.period_count >= 1 && a.period_count <= MAX_PERIODS, Error::InvalidRules);
    ensure(env, a.required_periods >= 1 && a.required_periods <= a.period_count, Error::InvalidRules);
    ensure(env, a.stake_min >= 0 && a.stake_min <= a.stake_max && a.stake_max <= MAX_STAKE, Error::InvalidRules);
    ensure(env, a.dispute_window_secs >= 3_600 && a.dispute_window_secs <= 7 * 86_400, Error::InvalidRules);
    ensure(env, a.free_strikes <= 10 && a.freeze_periods <= 14, Error::InvalidRules);
    // Approved-structure bounds: one to three steps, none above 50% (PRD §8, §19).
    ensure(env, a.penalty_bps.len() >= 1 && a.penalty_bps.len() <= 3, Error::InvalidRules);
    ensure(env, a.penalty_bps.iter().all(|b| b <= 5_000), Error::InvalidRules);
    let end = a.start_ts + a.period_secs * a.period_count as u64;
    ensure(env, a.join_deadline > now && a.join_deadline < end, Error::InvalidRules);
}

#[contractimpl]
impl StakeSync {
    // ---------- governance ----------

    /// Runs once, inside the deploy transaction, so nobody can front-run setup and become admin.
    pub fn __constructor(env: Env, admin: Address, verifier: Address, treasury: Address, token: Address, fees: Fees) {
        validate_fees(&env, &fees);
        let config = Config { admin, verifier, treasury, token, fee_bps: fees.forfeit_bps, join_fee_bps: fees.join_bps, paused: false };
        env.storage().instance().set(&DataKey::Config, &config);
        env.storage().instance().set(&DataKey::NextId, &1u64);
        bump_instance(&env);
    }

    /// Governance only. Nothing here can reach escrowed funds, and fee changes only affect
    /// challenges created afterwards.
    pub fn update_config(env: Env, update: ConfigUpdate) {
        let mut cfg = config(&env);
        cfg.admin.require_auth();
        if update.forfeit_bps.is_some() || update.join_bps.is_some() {
            let fees = Fees { forfeit_bps: update.forfeit_bps.unwrap_or(cfg.fee_bps), join_bps: update.join_bps.unwrap_or(cfg.join_fee_bps) };
            validate_fees(&env, &fees);
            cfg.fee_bps = fees.forfeit_bps;
            cfg.join_fee_bps = fees.join_bps;
        }
        if let Some(v) = update.verifier {
            cfg.verifier = v;
        }
        if let Some(t) = update.treasury {
            cfg.treasury = t;
        }
        if let Some(p) = update.paused {
            cfg.paused = p;
        }
        if let Some(a) = update.admin {
            // The new admin signs too, so control can't be handed to a mistyped address.
            a.require_auth();
            cfg.admin = a;
        }
        env.storage().instance().set(&DataKey::Config, &cfg);
        bump_instance(&env);
    }

    /// Replaces the contract code, like the Solana program's upgrade authority. Admin only; keep
    /// the admin a multisig account.
    pub fn upgrade(env: Env, wasm_hash: BytesN<32>) {
        config(&env).admin.require_auth();
        env.deployer().update_current_contract(ContractExecutable::Wasm(wasm_hash));
    }

    // ---------- challenges ----------

    /// Creates a challenge with validated, locked rules. Returns its id.
    pub fn create_challenge(env: Env, creator: Address, args: ChallengeArgs) -> u64 {
        creator.require_auth();
        let cfg = config(&env);
        ensure(&env, !cfg.paused, Error::Paused);
        validate_rules(&env, &args, now(&env));

        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(1);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));
        bump_instance(&env);

        let c = Challenge {
            id,
            creator: creator.clone(),
            token: cfg.token,
            treasury: cfg.treasury,
            rules_hash: args.rules_hash.clone(),
            stake_min: args.stake_min,
            stake_max: args.stake_max,
            start_ts: args.start_ts,
            period_secs: args.period_secs,
            period_count: args.period_count,
            required_periods: args.required_periods,
            join_deadline: args.join_deadline,
            dispute_window_secs: args.dispute_window_secs,
            free_strikes: args.free_strikes,
            penalty_bps: args.penalty_bps,
            freeze_periods: args.freeze_periods,
            max_participants: args.max_participants,
            forfeits_to_finishers: args.forfeits_to_finishers,
            fee_bps: cfg.fee_bps,
            join_fee_bps: cfg.join_fee_bps,
            status: ChallengeStatus::Open,
            participant_count: 0,
            total_staked: 0,
            join_fees: 0,
            sponsor_pool: 0,
            open_disputes: 0,
            settled_count: 0,
            finisher_count: 0,
            forfeited_total: 0,
            reward_per_finisher: 0,
            treasury_amount: 0,
            balance: 0,
        };
        save(&env, &DataKey::Challenge(id), &c);
        ChallengeCreated { id, creator, rules_hash: args.rules_hash }.publish(&env);
        id
    }

    /// Anyone can add to the reward pool until the challenge ends.
    pub fn sponsor(env: Env, id: u64, sponsor: Address, amount: i128) {
        sponsor.require_auth();
        ensure(&env, amount > 0, Error::ZeroAmount);
        let mut c = challenge(&env, id);
        ensure(&env, c.status == ChallengeStatus::Open && now(&env) < c.end_ts(), Error::NotOpen);

        deposit(&env, &mut c, &sponsor, amount);
        let key = DataKey::Sponsorship(id, sponsor.clone());
        let mut s: Sponsorship = env.storage().persistent().get(&key).unwrap_or(Sponsorship { sponsor: sponsor.clone(), amount: 0, reclaimed: false });
        s.amount = add(&env, s.amount, amount);
        c.sponsor_pool = add(&env, c.sponsor_pool, amount);
        save(&env, &key, &s);
        save(&env, &DataKey::Challenge(id), &c);
        Sponsored { id, sponsor, amount }.publish(&env);
    }

    /// Before it starts, the creator or admin can cancel. Cancelling only unlocks refunds to the
    /// people who deposited; it never sends funds anywhere else.
    pub fn cancel_challenge(env: Env, id: u64, caller: Address) {
        caller.require_auth();
        let mut c = challenge(&env, id);
        ensure(&env, caller == c.creator || caller == config(&env).admin, Error::NotAllowedToCancel);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, now(&env) < c.start_ts, Error::TooLateToCancel);
        c.status = ChallengeStatus::Cancelled;
        save(&env, &DataKey::Challenge(id), &c);
        ChallengeCancelled { id }.publish(&env);
    }

    // ---------- participants ----------

    /// Joining requires the hash of the exact rules the person accepted (PRD §7). Deposits the
    /// stake plus the joining fee; the fee reaches the treasury only at settlement.
    pub fn join(env: Env, id: u64, user: Address, stake: i128, accepted_rules_hash: BytesN<32>) {
        user.require_auth();
        ensure(&env, !config(&env).paused, Error::Paused);
        let mut c = challenge(&env, id);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, now(&env) <= c.join_deadline, Error::JoinClosed);
        ensure(&env, c.max_participants == 0 || c.participant_count < c.max_participants, Error::ChallengeFull);
        ensure(&env, stake >= c.stake_min && stake <= c.stake_max, Error::StakeOutOfRange);
        ensure(&env, accepted_rules_hash == c.rules_hash, Error::RulesMismatch);
        let key = DataKey::Participant(id, user.clone());
        ensure(&env, !env.storage().persistent().has(&key), Error::AlreadyJoined);

        let fee = math::join_fee(stake, c.join_fee_bps);
        deposit(&env, &mut c, &user, add(&env, stake, fee));

        let p = Participant {
            user: user.clone(),
            stake,
            join_fee: fee,
            joined_at: now(&env),
            verified: 0,
            missed: 0,
            excused: 0,
            frozen: 0,
            disputed: 0,
            verified_count: 0,
            missed_count: 0,
            open_disputes: 0,
            freeze_used: false,
            settled: false,
            completed: false,
            penalty: 0,
            claimed: false,
        };
        c.participant_count += 1;
        c.total_staked = add(&env, c.total_staked, stake);
        c.join_fees = add(&env, c.join_fees, fee);
        save(&env, &key, &p);
        save(&env, &DataKey::Challenge(id), &c);
        Joined { id, user, stake, fee }.publish(&env);
    }

    /// Emergency freeze (PRD §20): once per challenge, for a fixed number of future periods, and
    /// never over a period already recorded as missed.
    pub fn use_freeze(env: Env, id: u64, user: Address, first_period: u32) {
        user.require_auth();
        let c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, c.freeze_periods > 0 && !p.freeze_used, Error::FreezeUnavailable);

        let t = now(&env);
        let current = if t < c.start_ts { 0 } else { ((t - c.start_ts) / c.period_secs).min(u32::MAX as u64) as u32 };
        let last = first_period.checked_add(c.freeze_periods - 1).unwrap_or_else(|| panic_with_error!(&env, Error::Overflow));
        ensure(&env, first_period >= current && last < c.period_count, Error::FreezeInvalid);
        for i in first_period..=last {
            ensure(&env, !bit(p.missed, i), Error::FreezeInvalid);
        }
        for i in first_period..=last {
            set_bit(&mut p.frozen, i);
        }
        p.freeze_used = true;
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        FreezeUsed { id, user, first_period, periods: c.freeze_periods }.publish(&env);
    }

    /// Contest a missed period. Holds this participant's settlement until it's resolved (PRD §21).
    pub fn open_dispute(env: Env, id: u64, user: Address, period: u32) {
        user.require_auth();
        let mut c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, period < c.period_count, Error::PeriodOutOfRange);
        ensure(&env, bit(p.missed, period), Error::NotDisputable);
        ensure(&env, !bit(p.disputed, period), Error::AlreadyDisputed);
        ensure(&env, !p.settled, Error::AlreadySettled);
        ensure(&env, p.open_disputes < MAX_OPEN_DISPUTES, Error::TooManyDisputes);
        // Disputes stay open until settlement starts, so a late-recorded miss can still be contested.
        ensure(&env, now(&env) < c.settle_after(), Error::DisputeWindowClosed);

        set_bit(&mut p.disputed, period);
        p.open_disputes += 1;
        c.open_disputes += 1;
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        save(&env, &DataKey::Challenge(id), &c);
        DisputeOpened { id, user, period }.publish(&env);
    }

    // ---------- verification (verifier key only) ----------

    /// Records one period's result. Results are final once written, except that an excused period
    /// may later be verified. Only a proven miss ever counts against someone.
    pub fn record_period(env: Env, id: u64, user: Address, period: u32, outcome: Outcome) {
        config(&env).verifier.require_auth();
        let c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Open && !p.settled, Error::NotOpen);
        ensure(&env, period < c.period_count, Error::PeriodOutOfRange);
        ensure(&env, now(&env) >= c.period_end(period), Error::PeriodNotOver);
        ensure(&env, !bit(p.verified, period) && !bit(p.missed, period), Error::AlreadyRecorded);

        match outcome {
            Outcome::Verified => {
                clear_bit(&mut p.excused, period);
                set_bit(&mut p.verified, period);
                p.verified_count += 1;
            }
            Outcome::Missed => {
                // A provider outage or an emergency freeze can never turn into a miss (PRD §3, §20, §32).
                ensure(&env, !bit(p.excused, period) && !bit(p.frozen, period), Error::PeriodProtected);
                set_bit(&mut p.missed, period);
                p.missed_count += 1;
            }
            Outcome::Excused => {
                ensure(&env, !bit(p.excused, period), Error::AlreadyRecorded);
                set_bit(&mut p.excused, period);
            }
        }
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        PeriodRecorded { id, user, period, outcome }.publish(&env);
    }

    /// Moderator decision on a dispute, submitted through the verifier key. Upheld turns the miss
    /// into a verified period; rejected keeps the miss. Either way the hold is released.
    pub fn resolve_dispute(env: Env, id: u64, user: Address, period: u32, upheld: bool) {
        config(&env).verifier.require_auth();
        let mut c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Open && !p.settled, Error::NotOpen);
        ensure(&env, period < c.period_count, Error::PeriodOutOfRange);
        ensure(&env, bit(p.disputed, period), Error::NotDisputed);

        if upheld {
            clear_bit(&mut p.missed, period);
            p.missed_count -= 1;
            set_bit(&mut p.verified, period);
            p.verified_count += 1;
        }
        clear_bit(&mut p.disputed, period);
        p.open_disputes -= 1;
        c.open_disputes -= 1;
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        save(&env, &DataKey::Challenge(id), &c);
        DisputeResolved { id, user, period, upheld }.publish(&env);
    }

    // ---------- settlement (permissionless) and withdrawals ----------

    /// Anyone can crank settlement; the outcome is fully determined by recorded results. Only this
    /// participant's own disputes hold it, and no new disputes open after `settle_after`.
    pub fn settle_participant(env: Env, id: u64, user: Address) {
        let mut c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, now(&env) >= c.settle_after(), Error::TooEarlyToSettle);
        ensure(&env, p.open_disputes == 0, Error::DisputesOpen);
        ensure(&env, !p.settled, Error::AlreadySettled);

        let done = math::completed(p.missed_count, c.period_count, c.required_periods);
        let penalty = if done { math::penalty(p.stake, p.missed_count, c.free_strikes, c.ladder()) } else { 0 };
        let forfeit = math::forfeit(p.stake, done, penalty);

        p.settled = true;
        p.completed = done;
        p.penalty = penalty;
        c.settled_count += 1;
        c.forfeited_total = add(&env, c.forfeited_total, forfeit);
        if done {
            c.finisher_count += 1;
        }
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        save(&env, &DataKey::Challenge(id), &c);
        ParticipantSettled { id, user, completed: done, penalty }.publish(&env);
    }

    /// Closes the books once every participant is settled: fixes each finisher's reward and pays
    /// the fee and undistributed forfeits to the treasury recorded at creation.
    pub fn finalize(env: Env, id: u64) {
        let mut c = challenge(&env, id);
        ensure(&env, c.status == ChallengeStatus::Open, Error::NotOpen);
        ensure(&env, now(&env) >= c.settle_after(), Error::TooEarlyToSettle);
        ensure(&env, c.open_disputes == 0, Error::DisputesOpen);
        ensure(&env, c.settled_count == c.participant_count, Error::NotAllSettled);

        let d = math::distribute(c.sponsor_pool, c.forfeited_total, c.finisher_count, c.fee_bps, c.forfeits_to_finishers);
        let to_treasury = add(&env, d.treasury, c.join_fees);
        c.reward_per_finisher = d.reward_per_finisher;
        c.treasury_amount = to_treasury;
        c.status = ChallengeStatus::Settled;
        let treasury = c.treasury.clone();
        pay_out(&env, &mut c, &treasury, to_treasury);
        save(&env, &DataKey::Challenge(id), &c);
        ChallengeFinalized { id, finishers: c.finisher_count, reward_per_finisher: d.reward_per_finisher, treasury: to_treasury }.publish(&env);
    }

    /// Pays a finisher their stake (less any penalty) plus their reward share. Anyone can submit
    /// it, so the platform can pay winners automatically; the money only ever goes to `user`.
    pub fn claim(env: Env, id: u64, user: Address) -> i128 {
        let mut c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Settled, Error::NotSettled);
        ensure(&env, !p.claimed, Error::AlreadyClaimed);
        ensure(&env, p.completed, Error::NothingToClaim);
        let amount = add(&env, p.stake - p.penalty, c.reward_per_finisher);

        p.claimed = true;
        pay_out(&env, &mut c, &user, amount);
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        save(&env, &DataKey::Challenge(id), &c);
        Claimed { id, user, amount }.publish(&env);
        amount
    }

    /// Full refund, joining fee included, when a challenge was cancelled. Anyone can submit it;
    /// the money only ever goes to `user`.
    pub fn refund_cancelled(env: Env, id: u64, user: Address) -> i128 {
        let mut c = challenge(&env, id);
        let mut p = participant(&env, id, &user);
        ensure(&env, c.status == ChallengeStatus::Cancelled, Error::NotCancelled);
        ensure(&env, !p.claimed, Error::AlreadyClaimed);
        let amount = add(&env, p.stake, p.join_fee);

        p.claimed = true;
        pay_out(&env, &mut c, &user, amount);
        save(&env, &DataKey::Participant(id, user.clone()), &p);
        save(&env, &DataKey::Challenge(id), &c);
        Claimed { id, user, amount }.publish(&env);
        amount
    }

    /// Sponsors get their money back if the challenge was cancelled or nobody finished. Anyone can
    /// submit it; the money only ever goes to `sponsor`.
    pub fn reclaim_sponsorship(env: Env, id: u64, sponsor: Address) -> i128 {
        let mut c = challenge(&env, id);
        let key = DataKey::Sponsorship(id, sponsor.clone());
        let mut s: Sponsorship = load(&env, &key, Error::SponsorshipNotFound);
        let allowed = c.status == ChallengeStatus::Cancelled || (c.status == ChallengeStatus::Settled && c.finisher_count == 0);
        ensure(&env, allowed, Error::CannotReclaim);
        ensure(&env, !s.reclaimed, Error::AlreadyClaimed);
        let amount = s.amount;

        s.reclaimed = true;
        pay_out(&env, &mut c, &sponsor, amount);
        save(&env, &key, &s);
        save(&env, &DataKey::Challenge(id), &c);
        SponsorshipReclaimed { id, sponsor, amount }.publish(&env);
        amount
    }

    // ---------- reads ----------

    pub fn get_config(env: Env) -> Config {
        config(&env)
    }

    pub fn get_challenge(env: Env, id: u64) -> Challenge {
        challenge(&env, id)
    }

    pub fn get_participant(env: Env, id: u64, user: Address) -> Participant {
        participant(&env, id, &user)
    }

    pub fn get_sponsorship(env: Env, id: u64, sponsor: Address) -> Sponsorship {
        load(&env, &DataKey::Sponsorship(id, sponsor), Error::SponsorshipNotFound)
    }

    /// Id the next challenge will get.
    pub fn next_challenge_id(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::NextId).unwrap_or(1)
    }

    /// Payout preview for a settled-or-not participant, using the same math as settlement.
    pub fn preview_penalty(env: Env, id: u64, user: Address) -> i128 {
        let c = challenge(&env, id);
        let p = participant(&env, id, &user);
        math::penalty(p.stake, p.missed_count, c.free_strikes, c.ladder())
    }
}
