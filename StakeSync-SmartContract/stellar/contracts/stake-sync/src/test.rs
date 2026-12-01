#![cfg(test)]
extern crate std;

use soroban_sdk::testutils::{Address as _, Ledger};
use soroban_sdk::token::{StellarAssetClient, TokenClient};
use soroban_sdk::{vec, Address, BytesN, Env};

use crate::{ChallengeArgs, ChallengeStatus, ConfigUpdate, Error, Fees, Outcome, StakeSync, StakeSyncClient};

const USDC: i128 = 10_000_000; // 7 decimals
const DAY: u64 = 86_400;
const T0: u64 = 1_800_000_000;

struct Setup<'a> {
    env: Env,
    client: StakeSyncClient<'a>,
    token: TokenClient<'a>,
    mint: StellarAssetClient<'a>,
    admin: Address,
    verifier: Address,
    treasury: Address,
}

fn setup() -> Setup<'static> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(T0);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let (admin, verifier, treasury) = (Address::generate(&env), Address::generate(&env), Address::generate(&env));
    let fees = Fees { forfeit_bps: 6_000, join_bps: 200 };
    let id = env.register(StakeSync, (admin.clone(), verifier.clone(), treasury.clone(), sac.address(), fees));
    Setup {
        client: StakeSyncClient::new(&env, &id),
        token: TokenClient::new(&env, &sac.address()),
        mint: StellarAssetClient::new(&env, &sac.address()),
        env,
        admin,
        verifier,
        treasury,
    }
}

fn rules(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[7; 32])
}

/// Five daily periods, four required, stake 10–50 USDC, one free strike then 10%.
fn args(env: &Env) -> ChallengeArgs {
    ChallengeArgs {
        rules_hash: rules(env),
        stake_min: 10 * USDC,
        stake_max: 50 * USDC,
        start_ts: T0 + DAY,
        period_secs: DAY,
        period_count: 5,
        required_periods: 3,
        join_deadline: T0 + DAY / 2,
        dispute_window_secs: DAY,
        free_strikes: 1,
        penalty_bps: vec![env, 1_000],
        freeze_periods: 1,
        max_participants: 0,
        forfeits_to_finishers: true,
    }
}

fn funded(s: &Setup, amount: i128) -> Address {
    let a = Address::generate(&s.env);
    s.mint.mint(&a, &amount);
    a
}

fn at(s: &Setup, ts: u64) {
    s.env.ledger().set_timestamp(ts);
}

#[test]
fn full_challenge_pays_everyone_exactly_once() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    assert_eq!(id, 1);
    let (alice, bob, carol) = (funded(&s, 100 * USDC), funded(&s, 100 * USDC), funded(&s, 100 * USDC));
    let sponsor = funded(&s, 30 * USDC);

    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    s.client.join(&id, &bob, &(20 * USDC), &rules(&s.env));
    s.client.join(&id, &carol, &(10 * USDC), &rules(&s.env));
    s.client.sponsor(&id, &sponsor, &(30 * USDC));
    // 2% joining fee on top.
    assert_eq!(s.token.balance(&alice), 100 * USDC - 20 * USDC - 4_000_000);

    let c = s.client.get_challenge(&id);
    for p in 0..5 {
        at(&s, c.period_end(p));
        s.client.record_period(&id, &alice, &p, &Outcome::Verified);
        // Bob misses two: one free strike, one 10% penalty, still completes (3 of 5 required).
        s.client.record_period(&id, &bob, &p, &if p < 2 { Outcome::Missed } else { Outcome::Verified });
        // Carol misses three: fails.
        s.client.record_period(&id, &carol, &p, &if p < 3 { Outcome::Missed } else { Outcome::Verified });
    }

    assert_eq!(s.client.try_finalize(&id), Err(Ok(Error::TooEarlyToSettle.into())));
    at(&s, c.settle_after());
    assert_eq!(s.client.try_finalize(&id), Err(Ok(Error::NotAllSettled.into())));
    for u in [&alice, &bob, &carol] {
        s.client.settle_participant(&id, u);
    }
    s.client.finalize(&id);

    // Forfeits: carol's 10 + bob's 2 penalty = 12. Platform 60% = 7.2, finishers split 4.8 + 30 sponsored.
    let c = s.client.get_challenge(&id);
    assert_eq!(c.status, ChallengeStatus::Settled);
    assert_eq!(c.reward_per_finisher, 174 * USDC / 10);
    let joining = 4_000_000 + 4_000_000 + 2_000_000;
    assert_eq!(s.token.balance(&s.treasury), 72 * USDC / 10 + joining);

    assert_eq!(s.client.claim(&id, &alice), 20 * USDC + 174 * USDC / 10);
    assert_eq!(s.client.claim(&id, &bob), 18 * USDC + 174 * USDC / 10);
    assert_eq!(s.client.try_claim(&id, &alice), Err(Ok(Error::AlreadyClaimed.into())));
    assert_eq!(s.client.try_claim(&id, &carol), Err(Ok(Error::NothingToClaim.into())));
    assert_eq!(s.client.try_reclaim_sponsorship(&id, &sponsor), Err(Ok(Error::CannotReclaim.into())));

    // Everything deposited left the contract exactly once.
    assert_eq!(s.token.balance(&s.client.address), 0);
    assert_eq!(s.client.get_challenge(&id).balance, 0);
}

#[test]
fn cancelled_challenge_refunds_stakes_fees_and_sponsors() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    let sponsor = funded(&s, 30 * USDC);
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    s.client.sponsor(&id, &sponsor, &(30 * USDC));

    let stranger = Address::generate(&s.env);
    assert_eq!(s.client.try_cancel_challenge(&id, &stranger), Err(Ok(Error::NotAllowedToCancel.into())));
    s.client.cancel_challenge(&id, &s.admin);
    assert_eq!(s.client.try_join(&id, &funded(&s, 100 * USDC), &(20 * USDC), &rules(&s.env)), Err(Ok(Error::NotOpen.into())));

    assert_eq!(s.client.refund_cancelled(&id, &alice), 20 * USDC + 4_000_000);
    assert_eq!(s.client.try_refund_cancelled(&id, &alice), Err(Ok(Error::AlreadyClaimed.into())));
    assert_eq!(s.client.reclaim_sponsorship(&id, &sponsor), 30 * USDC);
    assert_eq!(s.token.balance(&alice), 100 * USDC);
    assert_eq!(s.token.balance(&sponsor), 30 * USDC);
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn cannot_cancel_after_start() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    at(&s, T0 + DAY);
    assert_eq!(s.client.try_cancel_challenge(&id, &s.admin), Err(Ok(Error::TooLateToCancel.into())));
}

#[test]
fn nobody_finishes_sponsors_reclaim_and_forfeits_go_to_treasury() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    let sponsor = funded(&s, 30 * USDC);
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    s.client.sponsor(&id, &sponsor, &(30 * USDC));
    let c = s.client.get_challenge(&id);
    for p in 0..5 {
        at(&s, c.period_end(p));
        s.client.record_period(&id, &alice, &p, &Outcome::Missed);
    }
    at(&s, c.settle_after());
    s.client.settle_participant(&id, &alice);
    s.client.finalize(&id);
    assert_eq!(s.token.balance(&s.treasury), 20 * USDC + 4_000_000);
    assert_eq!(s.client.reclaim_sponsorship(&id, &sponsor), 30 * USDC);
    assert_eq!(s.token.balance(&s.client.address), 0);
}

#[test]
fn join_checks_rules_stake_deadline_and_duplicates() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    let wrong = BytesN::from_array(&s.env, &[1; 32]);
    assert_eq!(s.client.try_join(&id, &alice, &(20 * USDC), &wrong), Err(Ok(Error::RulesMismatch.into())));
    assert_eq!(s.client.try_join(&id, &alice, &(5 * USDC), &rules(&s.env)), Err(Ok(Error::StakeOutOfRange.into())));
    assert_eq!(s.client.try_join(&id, &alice, &(60 * USDC), &rules(&s.env)), Err(Ok(Error::StakeOutOfRange.into())));
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    assert_eq!(s.client.try_join(&id, &alice, &(20 * USDC), &rules(&s.env)), Err(Ok(Error::AlreadyJoined.into())));
    at(&s, T0 + DAY / 2 + 1);
    assert_eq!(s.client.try_join(&id, &funded(&s, 100 * USDC), &(20 * USDC), &rules(&s.env)), Err(Ok(Error::JoinClosed.into())));
    assert_eq!(s.client.try_join(&99, &alice, &(20 * USDC), &rules(&s.env)), Err(Ok(Error::ChallengeNotFound.into())));
}

#[test]
fn max_participants_is_enforced() {
    let s = setup();
    let mut a = args(&s.env);
    a.max_participants = 1;
    let id = s.client.create_challenge(&s.admin, &a);
    s.client.join(&id, &funded(&s, 100 * USDC), &(20 * USDC), &rules(&s.env));
    assert_eq!(s.client.try_join(&id, &funded(&s, 100 * USDC), &(20 * USDC), &rules(&s.env)), Err(Ok(Error::ChallengeFull.into())));
}

#[test]
fn rules_are_validated() {
    let s = setup();
    let mut a = args(&s.env);
    a.start_ts = T0;
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::StartInPast.into())));
    let mut a = args(&s.env);
    a.required_periods = 6;
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::InvalidRules.into())));
    let mut a = args(&s.env);
    a.penalty_bps = vec![&s.env, 6_000];
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::InvalidRules.into())));
    let mut a = args(&s.env);
    a.penalty_bps = vec![&s.env];
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::InvalidRules.into())));
    let mut a = args(&s.env);
    a.period_count = 129;
    a.required_periods = 1;
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::InvalidRules.into())));
    let mut a = args(&s.env);
    a.stake_min = -1;
    assert_eq!(s.client.try_create_challenge(&s.admin, &a), Err(Ok(Error::InvalidRules.into())));
}

#[test]
fn results_wait_for_period_end_and_protected_periods_never_become_misses() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    let c = s.client.get_challenge(&id);

    at(&s, c.period_end(0) - 1);
    assert_eq!(s.client.try_record_period(&id, &alice, &0, &Outcome::Verified), Err(Ok(Error::PeriodNotOver.into())));
    at(&s, c.period_end(0));
    s.client.record_period(&id, &alice, &0, &Outcome::Excused);
    assert_eq!(s.client.try_record_period(&id, &alice, &0, &Outcome::Missed), Err(Ok(Error::PeriodProtected.into())));
    // An excused period can still be verified later, then it's final.
    s.client.record_period(&id, &alice, &0, &Outcome::Verified);
    assert_eq!(s.client.try_record_period(&id, &alice, &0, &Outcome::Missed), Err(Ok(Error::AlreadyRecorded.into())));
    assert_eq!(s.client.try_record_period(&id, &alice, &5, &Outcome::Missed), Err(Ok(Error::PeriodOutOfRange.into())));
}

#[test]
fn freeze_protects_future_periods_once() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    let c = s.client.get_challenge(&id);

    at(&s, c.period_end(0));
    assert_eq!(s.client.try_use_freeze(&id, &alice, &0), Err(Ok(Error::FreezeInvalid.into())));
    s.client.use_freeze(&id, &alice, &2);
    assert_eq!(s.client.try_use_freeze(&id, &alice, &3), Err(Ok(Error::FreezeUnavailable.into())));
    at(&s, c.period_end(2));
    assert_eq!(s.client.try_record_period(&id, &alice, &2, &Outcome::Missed), Err(Ok(Error::PeriodProtected.into())));
}

#[test]
fn disputes_hold_only_the_disputer_until_resolved() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let (alice, bob) = (funded(&s, 100 * USDC), funded(&s, 100 * USDC));
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    s.client.join(&id, &bob, &(20 * USDC), &rules(&s.env));
    let c = s.client.get_challenge(&id);
    for p in 0..5 {
        at(&s, c.period_end(p));
        s.client.record_period(&id, &alice, &p, &if p < 3 { Outcome::Missed } else { Outcome::Verified });
        s.client.record_period(&id, &bob, &p, &Outcome::Verified);
    }
    assert_eq!(s.client.try_open_dispute(&id, &alice, &4), Err(Ok(Error::NotDisputable.into())));
    s.client.open_dispute(&id, &alice, &0);
    assert_eq!(s.client.try_open_dispute(&id, &alice, &0), Err(Ok(Error::AlreadyDisputed.into())));

    at(&s, c.settle_after());
    assert_eq!(s.client.try_open_dispute(&id, &alice, &1), Err(Ok(Error::DisputeWindowClosed.into())));
    s.client.settle_participant(&id, &bob);
    assert_eq!(s.client.try_settle_participant(&id, &alice), Err(Ok(Error::DisputesOpen.into())));
    assert_eq!(s.client.try_finalize(&id), Err(Ok(Error::DisputesOpen.into())));

    // Upheld: the miss becomes verified, so alice now has 2 misses and completes.
    s.client.resolve_dispute(&id, &alice, &0, &true);
    s.client.settle_participant(&id, &alice);
    s.client.finalize(&id);
    let p = s.client.get_participant(&id, &alice);
    assert!(p.completed);
    assert_eq!(p.penalty, 2 * USDC);
}

#[test]
fn verifier_and_admin_auth_is_required() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let alice = funded(&s, 100 * USDC);
    s.client.join(&id, &alice, &(20 * USDC), &rules(&s.env));
    at(&s, s.client.get_challenge(&id).period_end(0));
    s.client.record_period(&id, &alice, &0, &Outcome::Verified);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, s.verifier);

    s.client.update_config(&ConfigUpdate { admin: None, verifier: None, treasury: None, forfeit_bps: None, join_bps: None, paused: Some(true) });
    assert_eq!(s.env.auths()[0].0, s.admin);
}

#[test]
fn pause_stops_new_challenges_and_joins_but_not_running_ones() {
    let s = setup();
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    s.client.update_config(&ConfigUpdate { admin: None, verifier: None, treasury: None, forfeit_bps: None, join_bps: None, paused: Some(true) });
    assert_eq!(s.client.try_create_challenge(&s.admin, &args(&s.env)), Err(Ok(Error::Paused.into())));
    assert_eq!(s.client.try_join(&id, &funded(&s, 100 * USDC), &(20 * USDC), &rules(&s.env)), Err(Ok(Error::Paused.into())));
    s.client.cancel_challenge(&id, &s.admin);
}

#[test]
fn fees_are_capped_and_fixed_per_challenge() {
    let s = setup();
    assert_eq!(
        s.client.try_update_config(&ConfigUpdate { admin: None, verifier: None, treasury: None, forfeit_bps: Some(6_001), join_bps: None, paused: None }),
        Err(Ok(Error::FeeTooHigh.into()))
    );
    let id = s.client.create_challenge(&s.admin, &args(&s.env));
    let new_treasury = Address::generate(&s.env);
    s.client.update_config(&ConfigUpdate { admin: None, verifier: None, treasury: Some(new_treasury), forfeit_bps: Some(1_000), join_bps: Some(500), paused: None });
    let c = s.client.get_challenge(&id);
    assert_eq!((c.fee_bps, c.join_fee_bps), (6_000, 200));
    assert_eq!(c.treasury, s.treasury);
}

#[test]
#[should_panic]
fn constructor_rejects_high_fees() {
    let env = Env::default();
    let a = Address::generate(&env);
    env.register(StakeSync, (a.clone(), a.clone(), a.clone(), a, Fees { forfeit_bps: 0, join_bps: 501 }));
}
