module stake_sync_smart_contract::challenge{

    use sui::object::UID;
    use sui::coin::{Self, Coin};
    use sui::sui::SUI;
    use sui::balance::{Self, Balance};

    public struct Particpant has store {
        user: address,
        staked_amount: u64,
        missed_days: u64,
        grace_period: u64,
        last_check_in: u64,
    }

    public struct Challenge has key {
        id: UID,
        creator: address,
        pool_balance: Balance<SUI>,
        start_time: u64,
        end_time: u64,
        participants: vector<Particpant>,
        penalty_percent: u64,
        isActive: bool,
        duration: u64,
        current_day: u64,
    }

}