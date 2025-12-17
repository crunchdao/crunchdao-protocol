use coordinator_pool::state::coordinator_pool::CoordinatorPoolData;
use integration_tests::{
    assert_anchor_error,
    coordinator_pool::instructions::{add_coordinator_to_pool, set_crunch_emission_config},
    setup::{setup, SetupProps, TestContext},
    utils::helpers::fetch_zero_copy_account,
};
use shared::{CRUNCH_DISCRIMINATOR, ID as SHARED_ID};
use solana_program::rent::Rent;
use solana_sdk::{
    account::{Account, AccountSharedData},
    pubkey::Pubkey,
    signature::{Keypair, Signer},
};

fn create_mock_crunch(ctx: &mut TestContext) -> Pubkey {
    let crunch = Keypair::new();
    let mut data = vec![0u8; 40];
    data[..8].copy_from_slice(&CRUNCH_DISCRIMINATOR);
    data[8..40].copy_from_slice(ctx.coordinator_pubkey.as_ref());

    let account = Account {
        lamports: Rent::default().minimum_balance(data.len()),
        data,
        owner: SHARED_ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&crunch.pubkey(), &AccountSharedData::from(account));

    crunch.pubkey()
}

/// Helper to setup test context for crunch emission config tests
async fn setup_crunch_emission_config_test() -> TestContext {
    setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await
}

#[tokio::test]
async fn test_set_crunch_emission_config_success() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool first
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    let crunch = create_mock_crunch(&mut ctx);

    // Set emission config
    let cruncher_emission = 1_000_000;
    let dataprovider_emission = 500_000;
    let compute_provider_emission = 250_000;

    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        cruncher_emission,
        dataprovider_emission,
        compute_provider_emission,
    )
    .await;

    assert!(result.is_ok(), "Failed to set crunch emission config");

    // Verify the config was set
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Find the coordinator index
    let mut coordinator_index = None;
    for i in 0..coordinator_pool::constants::MAX_COORDINATORS {
        if pool_data.coordinators[i] == ctx.coordinator.pubkey() {
            coordinator_index = Some(i);
            break;
        }
    }

    assert!(coordinator_index.is_some(), "Coordinator not found in pool");
    let coordinator_index = coordinator_index.unwrap();

    // Verify the first crunch config slot was populated
    let config = pool_data.coordinator_crunch_fund_config[coordinator_index][0];
    assert_eq!(config.crunch, crunch);
    assert_eq!(config.cruncher_emission_amount, cruncher_emission);
    assert_eq!(config.dataprovider_emission_amount, dataprovider_emission);
    assert_eq!(
        config.compute_provider_emission_amount,
        compute_provider_emission
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_update_existing() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    let crunch = create_mock_crunch(&mut ctx);

    // Set initial config
    set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        1_000_000,
        500_000,
        250_000,
    )
    .await
    .unwrap();

    // Update the config with different values
    let new_cruncher_emission = 2_000_000;
    let new_dataprovider_emission = 1_000_000;
    let new_compute_provider_emission = 500_000;

    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        new_cruncher_emission,
        new_dataprovider_emission,
        new_compute_provider_emission,
    )
    .await;

    assert!(result.is_ok(), "Failed to update crunch emission config");

    // Verify the config was updated
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let mut coordinator_index = None;
    for i in 0..coordinator_pool::constants::MAX_COORDINATORS {
        if pool_data.coordinators[i] == ctx.coordinator.pubkey() {
            coordinator_index = Some(i);
            break;
        }
    }
    let coordinator_index = coordinator_index.unwrap();

    let config = pool_data.coordinator_crunch_fund_config[coordinator_index][0];
    assert_eq!(config.crunch, crunch);
    assert_eq!(config.cruncher_emission_amount, new_cruncher_emission);
    assert_eq!(
        config.dataprovider_emission_amount,
        new_dataprovider_emission
    );
    assert_eq!(
        config.compute_provider_emission_amount,
        new_compute_provider_emission
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_multiple_crunches() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Create 3 different crunches
    let crunch1 = create_mock_crunch(&mut ctx);
    let crunch2 = create_mock_crunch(&mut ctx);
    let crunch3 = create_mock_crunch(&mut ctx);

    // Set config for first crunch
    set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch1,
        1_000_000,
        500_000,
        250_000,
    )
    .await
    .unwrap();

    // Set config for second crunch
    set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch2,
        2_000_000,
        1_000_000,
        500_000,
    )
    .await
    .unwrap();

    // Set config for third crunch
    set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch3,
        3_000_000,
        1_500_000,
        750_000,
    )
    .await
    .unwrap();

    // Verify all configs were set
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let mut coordinator_index = None;
    for i in 0..coordinator_pool::constants::MAX_COORDINATORS {
        if pool_data.coordinators[i] == ctx.coordinator.pubkey() {
            coordinator_index = Some(i);
            break;
        }
    }
    let coordinator_index = coordinator_index.unwrap();

    // Check first crunch
    let config1 = pool_data.coordinator_crunch_fund_config[coordinator_index][0];
    assert_eq!(config1.crunch, crunch1);
    assert_eq!(config1.cruncher_emission_amount, 1_000_000);

    // Check second crunch
    let config2 = pool_data.coordinator_crunch_fund_config[coordinator_index][1];
    assert_eq!(config2.crunch, crunch2);
    assert_eq!(config2.cruncher_emission_amount, 2_000_000);

    // Check third crunch
    let config3 = pool_data.coordinator_crunch_fund_config[coordinator_index][2];
    assert_eq!(config3.crunch, crunch3);
    assert_eq!(config3.cruncher_emission_amount, 3_000_000);
}

#[tokio::test]
async fn test_set_crunch_emission_config_max_slots_reached() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Fill all 5 slots with different crunches
    for i in 0..coordinator_pool::constants::MAX_CRUNCHES_PER_COORDINATOR {
        let crunch = create_mock_crunch(&mut ctx);
        set_crunch_emission_config(
            &mut ctx.banks_client,
            &ctx.coordinator,
            &ctx.pool_data_pubkey,
            &crunch,
            (i as u64 + 1) * 1_000_000,
            (i as u64 + 1) * 500_000,
            (i as u64 + 1) * 250_000,
        )
        .await
        .unwrap();
    }

    // Try to add a 6th crunch - should fail with MaxCrunchSlotsReached
    let extra_crunch = create_mock_crunch(&mut ctx);
    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &extra_crunch,
        6_000_000,
        3_000_000,
        1_500_000,
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::MaxCrunchSlotsReached
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_coordinator_not_found() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Don't add coordinator to pool - it should fail

    let crunch = create_mock_crunch(&mut ctx);

    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        1_000_000,
        500_000,
        250_000,
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::CoordinatorNotFound
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_invalid_crunch_pubkey() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Try to set config with default Pubkey (should fail)
    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &Pubkey::default(),
        1_000_000,
        500_000,
        250_000,
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidCrunch
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_over_max_amount() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    let crunch = create_mock_crunch(&mut ctx);

    // Try to set config with default Pubkey (should fail)
    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        2_000_000_000_100, //this one is over the max
        500_000,
        250_000,
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::CrunchEmissionAmountExceedsMax
    );
}

#[tokio::test]
async fn test_set_crunch_emission_config_zero_amounts() {
    let mut ctx = setup_crunch_emission_config_test().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    let crunch = create_mock_crunch(&mut ctx);

    // Set config with zero amounts (should be valid)
    let result = set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &crunch,
        0,
        0,
        0,
    )
    .await;

    assert!(
        result.is_ok(),
        "Setting zero emission amounts should be valid"
    );

    // Verify the config was set
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let mut coordinator_index = None;
    for i in 0..coordinator_pool::constants::MAX_COORDINATORS {
        if pool_data.coordinators[i] == ctx.coordinator.pubkey() {
            coordinator_index = Some(i);
            break;
        }
    }
    let coordinator_index = coordinator_index.unwrap();

    let config = pool_data.coordinator_crunch_fund_config[coordinator_index][0];
    assert_eq!(config.crunch, crunch);
    assert_eq!(config.cruncher_emission_amount, 0);
    assert_eq!(config.dataprovider_emission_amount, 0);
    assert_eq!(config.compute_provider_emission_amount, 0);
}
