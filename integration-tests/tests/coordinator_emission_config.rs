use coordinator_pool::{
    constants::SEASONS_SEED, state::coordinator_pool::CoordinatorPoolData, state::season::Seasons,
    utils::types::FRAC_64_MULTIPLIER,
};
use integration_tests::{
    assert_anchor_error,
    coordinator_pool::{
        instructions::{add_coordinator_to_pool, create_season, initialise_seasons, lock_season},
        update_coordinator_emission_config_instruction::update_coordinator_emission_config,
    },
    setup::{setup, SetupProps, TestContext, STARTING_EPOCH},
    staking_helpers::instructions::create_stake_account,
    utils::helpers::fetch_zero_copy_account,
};
use solana_sdk::{pubkey::Pubkey, signer::Signer};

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

    // Add coordinator to pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Add coordinator to pool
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

    // Test case 1: Try to update with percentages that sum to less than 100%
    let coordinator_pct = 500_000_000; // 50%
    let staker_pct = 400_000_000; // 40%
    let crunch_fund_pct = 50_000_000; // 5% - total is only 95%

    let result = update_coordinator_emission_config(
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

    let result = update_coordinator_emission_config(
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

#[tokio::test]
async fn test_update_coordinator_emission_config_correct_split() {
    let mut ctx = setup_emission_config_test().await;

    // Test with a valid split (70/20/10)
    let coordinator_pct = 700_000_000; // 70%
    let staker_pct = 200_000_000; // 20%
    let crunch_fund_pct = 100_000_000; // 10%

    let result = update_coordinator_emission_config(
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

    // Try to update emission config without adding coordinator to pool
    let coordinator_pct = 500_000_000; // 50%
    let staker_pct = 400_000_000; // 40%
    let crunch_fund_pct = 100_000_000; // 10%

    let result = update_coordinator_emission_config(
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

    // Get the pool's current epoch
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
    let coordinator_pct = 60 * FRAC_64_MULTIPLIER / 100; // 60%
    let staker_pct = 30 * FRAC_64_MULTIPLIER / 100; // 30%
    let crunch_fund_pct = 10 * FRAC_64_MULTIPLIER / 100; // 10%

    let result = update_coordinator_emission_config(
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

    let result = update_coordinator_emission_config(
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

    // Edge case: give 100% to coordinator, 0% to others
    let coordinator_pct = FRAC_64_MULTIPLIER; // 100%
    let staker_pct = 0; // 0%
    let crunch_fund_pct = 0; // 0%

    let result = update_coordinator_emission_config(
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
        "Should allow 100% to coordinator (edge case)"
    );

    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let config = pool_data.coordinator_emissions_config[0];
    assert_eq!(config.coordinator_pct, FRAC_64_MULTIPLIER);
    assert_eq!(config.staker_pct, 0);
    assert_eq!(config.crunch_fund_pct, 0);
}
