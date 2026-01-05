mod helpers;

use anchor_lang::prelude::Pubkey;
use coordinator_pool::state::coordinator_pool::{CoordinatorEmissionConfig, CoordinatorPoolData};
use helpers::{
    advance_pool_epoch, create_current_season, create_emission_checkpoint_buffer, init_pool_data,
};

use crate::helpers::fp;

#[test]
fn test_no_selfstake() {
    let mut pool = init_pool_data();
    let coordinator = Pubkey::new_unique();

    let epoch = 0;
    let season = create_current_season(epoch + 1);

    let coordinator_index = pool.add_coordinator(coordinator).unwrap();
    let crunch = Pubkey::new_unique();

    pool.coordinator_emissions_config[coordinator_index] = CoordinatorEmissionConfig {
        coordinator_pct: fp(80),
        staker_pct: fp(10),
        crunch_fund_pct: fp(10),
    };

    let config_result = pool.set_crunch_fund_config(&coordinator, &crunch, fp(80), fp(10), fp(10));
    assert!(config_result.is_ok());

    let stake_account = Pubkey::new_unique();
    pool.add_delegation(&coordinator, &stake_account, 1_000_000, 0)
        .unwrap();

    let mut emission_checkpoints_buffer = create_emission_checkpoint_buffer();
    advance_pool_epoch(&mut pool, 1, &season, &mut emission_checkpoints_buffer).unwrap();
    advance_pool_epoch(&mut pool, 2, &season, &mut emission_checkpoints_buffer).unwrap();

    assert_eq!(pool.claimable_rewards, 0);
    assert_eq!(pool.fund_budget[coordinator_index].num_events, 0);

    let (coordinator_stake_account, _) =
        CoordinatorPoolData::derive_coordinator_accounts(&coordinator);
    pool.add_delegation(&coordinator, &coordinator_stake_account, 1_000_000, 2)
        .unwrap();

    advance_pool_epoch(&mut pool, 3, &season, &mut emission_checkpoints_buffer).unwrap();
    //no rewards yet, just folded into delegation from delta
    assert_eq!(pool.claimable_rewards, 0);
    advance_pool_epoch(&mut pool, 4, &season, &mut emission_checkpoints_buffer).unwrap();
    assert!(pool.claimable_rewards > 0);
}
