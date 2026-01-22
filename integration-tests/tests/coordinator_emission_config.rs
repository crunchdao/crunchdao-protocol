use coordinator_pool::{
    state::coordinator_pool::CoordinatorPoolData, utils::types::FRAC_64_MULTIPLIER,
};
use integration_tests::{
    assert_anchor_error,
    coordinator_helpers::instructions::approve_coordinator,
    coordinator_pool::instructions::{
        add_coordinator_to_pool, advance_epoch_until_current, create_season, initialise_seasons,
        lock_season, set_coordinator_emission_config,
    },
    setup::{setup, SetupProps, TestContext},
    staking_helpers::instructions::create_stake_account,
    utils::helpers::fetch_zero_copy_account,
};
use solana_sdk::signer::Signer;

/// Helper to setup test context for coordinator emission config tests
async fn setup_emission_config_test() -> TestContext {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Create stake account for coordinator
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    // Approve and add coordinator to pool
    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .unwrap();
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Approve and add coordinator_2 to pool
    approve_coordinator(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator_2.pubkey(),
    )
    .await
    .unwrap();
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_2.pubkey(),
    )
    .await
    .unwrap();

    // Initialize seasons
    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .unwrap();

    ctx
}

#[tokio::test]
async fn test_update_coordinator_emission_config_invalid_sum() {
    let mut ctx = setup_emission_config_test().await;

    // Advance pool to current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Test case 1: Try to update with percentages that sum to less than 100%
    let coordinator_pct = 500_000_000; // 50%
    let staker_pct = 400_000_000; // 40%
    let crunch_fund_pct = 50_000_000; // 5% - total is only 95%

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    // Should fail with InvalidEmissionConfig error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidEmissionConfig
    );

    // Test case 2: Try to update with percentages that sum to more than 100%
    let coordinator_pct = 600_000_000; // 60%
    let staker_pct = 400_000_000; // 40%
    let crunch_fund_pct = 100_000_000; // 10% - total is 110%

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    // Should fail with InvalidEmissionConfig error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidEmissionConfig
    );
}

fn valid_emission_config() -> (u64, u64, u64) {
    let staker_pct = 200_000_000; // 20%
    let coordinator_pct = 100_000_000; // 10%
    let crunch_fund_pct = 700_000_000; // 70%

    (coordinator_pct, staker_pct, crunch_fund_pct)
}

#[tokio::test]
async fn test_update_coordinator_emission_config_correct_split() {
    let mut ctx = setup_emission_config_test().await;

    // Advance pool to current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    let (coordinator_pct, staker_pct, crunch_fund_pct) = valid_emission_config();

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    assert!(
        result.is_ok(),
        "Should successfully update emission config with different split"
    );

    // Verify the config was updated
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let config = pool_data.coordinator_emissions_config[0];
    assert_eq!(config.coordinator_pct, coordinator_pct);
    assert_eq!(config.staker_pct, staker_pct);
    assert_eq!(config.crunch_fund_pct, crunch_fund_pct);
}

#[tokio::test]
async fn test_update_coordinator_emission_config_coordinator_not_in_pool() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Initialize seasons
    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .unwrap();

    let (coordinator_pct, staker_pct, crunch_fund_pct) = valid_emission_config();

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    // Should fail with CoordinatorNotFound error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::CoordinatorNotFound
    );
}

#[tokio::test]
async fn test_update_coordinator_emission_config_season_locked() {
    let mut ctx = setup_emission_config_test().await;

    // Advance pool to current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Get the pool's current epoch (after advancing)
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    let current_epoch = pool_data.last_updated_epoch;

    // Create a season that covers the current epoch
    create_season(
        &mut ctx.banks_client,
        &ctx.payer,
        current_epoch,      // start_epoch (covers current pool state)
        current_epoch + 10, // end_epoch
        1_000_000,          // epoch_emission
    )
    .await
    .unwrap();

    // Lock the season with the coordinator (index 0 since it's the first coordinator added)
    lock_season(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        0,       // season_index (first season)
        vec![0], // coordinators (coordinator at index 0)
    )
    .await
    .unwrap();

    // Try to update emission config while season is locked
    let (coordinator_pct, staker_pct, crunch_fund_pct) = valid_emission_config();

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    // Should fail with SeasonIsLocked error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::SeasonIsLocked
    );

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator_2,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    assert!(
        result.is_ok(),
        "Should allow coordinator 2 to update emission config because is not in the season"
    );
}

#[tokio::test]
async fn test_update_coordinator_emission_config_edge_case_100_0_0() {
    let mut ctx = setup_emission_config_test().await;

    // Advance pool to current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Edge case: give 100% to coordinator, 0% to others
    let coordinator_pct = FRAC_64_MULTIPLIER; // 100%
    let staker_pct = 0; // 0%
    let crunch_fund_pct = 0; // 0%

    let result = set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidEmissionConfig
    );
}
