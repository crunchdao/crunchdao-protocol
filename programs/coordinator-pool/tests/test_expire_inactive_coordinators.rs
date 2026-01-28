mod helpers;

use anchor_lang::prelude::Pubkey;
use coordinator_pool::state::fund_budget::{FundBudget, FundBudgetEvent};
use helpers::{advance_pool_epoch, create_current_season, init_pool_data};

use crate::helpers::create_emission_checkpoint_buffer;

const INITIAL_BALANCE: u64 = 100;
const INITIAL_CLAIMABLE: u64 = 100_000;
const EVENT_0_COORDINATOR_EMISSIION: u64 = 10;
const EVENT_0_DELEGATOR_EMISSIION: u64 = 5;

#[test]
fn test_expire_inactive_coordinators() {
    let mut pool = init_pool_data();
    pool.claimable_rewards = INITIAL_CLAIMABLE;
    let coordinator = Pubkey::new_unique();

    let coordinator_index = pool.add_coordinator(coordinator).unwrap();

    let mut fund_budget = FundBudget::default();
    fund_budget.crunch_balance = INITIAL_BALANCE;
    fund_budget.coordinator_balance = INITIAL_BALANCE;
    fund_budget.delegator_balance = INITIAL_BALANCE;
    fund_budget.num_events = 1;

    let mut fund_budget_event = FundBudgetEvent::default();
    fund_budget_event.epoch = 0;
    fund_budget_event.coordinator_emission = EVENT_0_COORDINATOR_EMISSIION;
    fund_budget_event.delegator_emission = EVENT_0_DELEGATOR_EMISSIION;

    fund_budget.events[0] = fund_budget_event;
    fund_budget.events[1] = fund_budget_event;

    pool.fund_budget[coordinator_index] = fund_budget;

    let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();

    // Advance 52 epochs to trigger expiration (events expire after 52 epochs)
    for epoch in 1..=52 {
        let season = create_current_season(epoch);
        advance_pool_epoch(&mut pool, epoch, &season, &mut emission_checkpoints_buffer).unwrap();
    }

    let claimable_after_2_expire =
        INITIAL_CLAIMABLE - 2 * (EVENT_0_COORDINATOR_EMISSIION + EVENT_0_DELEGATOR_EMISSIION);
    assert_eq!(pool.claimable_rewards, claimable_after_2_expire);

    assert_eq!(
        pool.fund_budget[coordinator_index].coordinator_balance,
        INITIAL_BALANCE - 2 * EVENT_0_COORDINATOR_EMISSIION
    );

    assert_eq!(
        pool.fund_budget[coordinator_index].delegator_balance,
        INITIAL_BALANCE - 2 * EVENT_0_DELEGATOR_EMISSIION
    );
}
