mod helpers;

use anchor_lang::prelude::Pubkey;
use coordinator_pool::{
    constants::MAX_EVENTS,
    state::fund_budget::{FundBudget, FundBudgetEvent},
};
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

    let epoch = 0;
    let season = create_current_season(epoch + 1);

    let coordinator_index = pool.add_coordinator(coordinator).unwrap();

    let mut fund_budget = FundBudget::default();
    fund_budget.crunch_balance = INITIAL_BALANCE;
    fund_budget.coordinator_balance = INITIAL_BALANCE;
    fund_budget.delegator_balance = INITIAL_BALANCE;
    fund_budget.num_events = MAX_EVENTS as u64;

    let mut fund_budget_event = FundBudgetEvent::default();
    fund_budget_event.coordinator_emission = EVENT_0_COORDINATOR_EMISSIION;
    fund_budget_event.delegator_emission = EVENT_0_DELEGATOR_EMISSIION;

    fund_budget.events[0] = fund_budget_event;

    pool.fund_budget[coordinator_index] = fund_budget;

    let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();
    advance_pool_epoch(&mut pool, 1, &season, &mut emission_checkpoints_buffer).unwrap();

    assert_eq!(
        pool.fund_budget[coordinator_index].coordinator_balance,
        INITIAL_BALANCE - EVENT_0_COORDINATOR_EMISSIION
    );

    assert_eq!(
        pool.fund_budget[coordinator_index].delegator_balance,
        INITIAL_BALANCE - EVENT_0_DELEGATOR_EMISSIION
    );
}
