mod helpers;

use anchor_lang::prelude::Pubkey;
use coordinator_pool::{
    constants::CRUNCH_DECIMALS_MULTIPLIER,
    state::{
        coordinator_pool::CoordinatorPoolData, emission_checkpoint::EmissionCheckpointsBuffer,
        season::Season,
    },
};
use helpers::{advance_pool_epoch, init_pool_data};

#[test]
fn test_effective_stake_on_season_boundary() {
    let mut pool = init_pool_data();
    let coordinator = Pubkey::new_unique();

    // Season runs for single epoch: epoch 1
    let season = Season {
        start_epoch: 1,
        end_epoch: 1,
        epoch_emission: 200_000 * CRUNCH_DECIMALS_MULTIPLIER, // 200,000 CRUNCH
        coordinators: vec![0],                                // coordinator at index 0
    };

    pool.add_coordinator(coordinator).unwrap();

    let (coordinator_stake_account, _) =
        CoordinatorPoolData::derive_coordinator_accounts(&coordinator);
    pool.add_delegation(&coordinator, &coordinator_stake_account, 1_000_000, 0)
        .unwrap();

    let stake_account = Pubkey::new_unique();
    pool.add_delegation(&coordinator, &stake_account, 1_000_000, 0)
        .unwrap();

    let mut emission_checkpoints_buffer = EmissionCheckpointsBuffer::default();

    // Advance to epoch 1 (processing epoch 0 - before season)
    //but this folds int the delta delegation
    advance_pool_epoch(&mut pool, 1, &season, &mut emission_checkpoints_buffer).unwrap();

    let rewards_before_season = pool.claimable_rewards;

    // Advance to epoch 2 (processing epoch 1 - the season epoch)
    // With epoch_advance_from, checks is_active(1) → TRUE → gets season emissions
    advance_pool_epoch(&mut pool, 2, &season, &mut emission_checkpoints_buffer).unwrap();

    let rewards_during_season = pool.claimable_rewards - rewards_before_season;

    // Exact calculation for epoch 1 rewards (with season active):
    // From helpers.rs via advance_pool_epoch:
    // - base_emission: 100,000 CRUNCH
    // - season_emission: 200,000 CRUNCH
    // Total: 300,000 CRUNCH
    //
    // After emission splits (from CoordinatorEmissionConfig default):
    // - Coordinator (20%): 300,000 * 0.20 = 60,000 CRUNCH
    // - Staker (30%): 300,000 * 0.30 = 90,000 CRUNCH
    // - Crunch fund (50%): 300,000 * 0.50 = 150,000 CRUNCH (not claimable)
    //
    // After fund deductions (10% of coordinator and staker portions):
    // - Coordinator claimable: 60,000 * 0.90 = 54,000 CRUNCH
    // - Staker claimable: 90,000 * 0.90 = 81,000 CRUNCH
    // Total claimable: 135,000 CRUNCH
    let expected_rewards_for_last_epoch_in_season = 135_000 * CRUNCH_DECIMALS_MULTIPLIER;

    assert_eq!(
        rewards_during_season, expected_rewards_for_last_epoch_in_season,
        "Expected exactly {} (135,000 CRUNCH with season), got {}. Last epoch season emissions not applied correctly!",
        expected_rewards_for_last_epoch_in_season,
        rewards_during_season
    );
}
