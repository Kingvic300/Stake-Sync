//! Events let the backend index on-chain activity and keep off-chain records in sync (PRD §28).
//! The first topic is the event name in snake_case, then the challenge id and, where there is one,
//! the address involved.

use soroban_sdk::{contractevent, Address, BytesN};

use crate::state::Outcome;

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChallengeCreated {
    #[topic]
    pub id: u64,
    #[topic]
    pub creator: Address,
    pub rules_hash: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChallengeCancelled {
    #[topic]
    pub id: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Sponsored {
    #[topic]
    pub id: u64,
    #[topic]
    pub sponsor: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Joined {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub stake: i128,
    pub fee: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PeriodRecorded {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub period: u32,
    pub outcome: Outcome,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct FreezeUsed {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub first_period: u32,
    pub periods: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeOpened {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub period: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct DisputeResolved {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub period: u32,
    pub upheld: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ParticipantSettled {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub completed: bool,
    pub penalty: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ChallengeFinalized {
    #[topic]
    pub id: u64,
    pub finishers: u32,
    pub reward_per_finisher: i128,
    pub treasury: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Claimed {
    #[topic]
    pub id: u64,
    #[topic]
    pub user: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SponsorshipReclaimed {
    #[topic]
    pub id: u64,
    #[topic]
    pub sponsor: Address,
    pub amount: i128,
}
