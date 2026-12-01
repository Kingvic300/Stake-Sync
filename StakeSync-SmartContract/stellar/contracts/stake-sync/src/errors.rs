use soroban_sdk::contracterror;

/// Codes match the order of the Solana program's errors where both exist; new ones are at the end.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// New challenges and joins are paused.
    Paused = 1,
    /// Only the admin can do this.
    NotAdmin = 2,
    /// Fee is above its cap.
    FeeTooHigh = 3,
    /// Challenge rules are invalid.
    InvalidRules = 5,
    /// Challenge must start in the future.
    StartInPast = 6,
    /// This challenge is no longer open.
    NotOpen = 7,
    /// Joining has closed for this challenge.
    JoinClosed = 8,
    /// This challenge is full.
    ChallengeFull = 9,
    /// Stake is outside this challenge's range.
    StakeOutOfRange = 10,
    /// Accepted rules don't match this challenge's rules.
    RulesMismatch = 11,
    /// Period is outside the challenge.
    PeriodOutOfRange = 13,
    /// Results for this period can't be recorded until it ends.
    PeriodNotOver = 14,
    /// This period already has a final result.
    AlreadyRecorded = 15,
    /// This period is protected and can't be marked missed.
    PeriodProtected = 16,
    /// Freezes aren't allowed or have been used.
    FreezeUnavailable = 17,
    /// A freeze must start in a future period and not cover a missed one.
    FreezeInvalid = 18,
    /// Only a missed period can be disputed.
    NotDisputable = 19,
    /// The dispute window for this period has closed.
    DisputeWindowClosed = 20,
    /// This period is already under dispute.
    AlreadyDisputed = 21,
    /// This period isn't under dispute.
    NotDisputed = 22,
    /// Settlement hasn't opened yet.
    TooEarlyToSettle = 23,
    /// Disputes are still open.
    DisputesOpen = 24,
    /// Participant already settled.
    AlreadySettled = 25,
    /// Not every participant has settled yet.
    NotAllSettled = 26,
    /// Claims aren't open.
    NotSettled = 27,
    /// Already claimed.
    AlreadyClaimed = 28,
    /// Nothing to claim.
    NothingToClaim = 29,
    /// A challenge can only be cancelled before it starts.
    TooLateToCancel = 30,
    /// Only the creator or admin can cancel.
    NotAllowedToCancel = 31,
    /// Challenge isn't cancelled.
    NotCancelled = 32,
    /// Sponsorship can only be reclaimed when nobody finished or the challenge was cancelled.
    CannotReclaim = 33,
    /// Amount must be greater than zero.
    ZeroAmount = 34,
    /// Arithmetic overflow.
    Overflow = 35,
    /// Too many open disputes.
    TooManyDisputes = 36,
    /// No challenge with this id.
    ChallengeNotFound = 40,
    /// This address hasn't joined the challenge.
    ParticipantNotFound = 41,
    /// This address already joined the challenge.
    AlreadyJoined = 42,
    /// This address hasn't sponsored the challenge.
    SponsorshipNotFound = 43,
    /// A payout would take more than the challenge holds. Should never happen.
    InsufficientEscrow = 44,
}
