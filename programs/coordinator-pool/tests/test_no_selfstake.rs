mod helpers;

use anchor_lang::prelude::Pubkey;
use coordinator_pool::state::coordinator_pool::CoordinatorPoolData;
use helpers::{
    create_advance_params, create_current_season, create_emission_checkpoint_buffer, init_pool_data,
};

#[test]
fn test_no_selfstake() {
    let mut pool = init_pool_data();
    let coordinator = Pubkey::new_unique();
    let epoch = 10;
    let season = create_current_season(epoch);

    let coordinator_index = pool.add_coordinator(coordinator).unwrap();

    let stake_account = Pubkey::new_unique();
    let _ = pool.add_delegation(&coordinator, &stake_account, 1_000_000);

    let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();

    let params = create_advance_params(epoch, season.clone(), &mut emission_checkpoints_buffer);
    let _ = pool.advance(params);
    let params = create_advance_params(epoch, season.clone(), &mut emission_checkpoints_buffer);
    let _ = pool.advance(params);

    assert_eq!(pool.claimable_rewards, 0);
    assert_eq!(pool.fund_budget[coordinator_index].num_events, 0);
}
