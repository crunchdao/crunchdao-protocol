use coordinator_pool::{constants::COORDINATOR_POOL_CONFIG, state::config::CoordinatorPoolConfig};
use integration_tests::{
    assert_anchor_error,
    coordinator_pool::update_pool_config_instruction::{
        update_base_emission, update_coordinator_max_effective_stake,
        update_coordinator_min_activation_selfstake, update_coordinator_min_crunch_stake,
    },
    setup::{setup, SetupProps, TestContext},
    utils::helpers::fetch_account_data,
};
use solana_program_test::BanksClient;
use solana_sdk::pubkey::Pubkey;

/// Helper to setup test context for pool config tests
async fn setup_pool_config_test() -> TestContext {
    setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await
}

/// Helper to fetch the pool config PDA and account data
async fn fetch_pool_config(banks_client: &mut BanksClient) -> CoordinatorPoolConfig {
    let pool_config_pda =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;
    fetch_account_data::<CoordinatorPoolConfig>(banks_client, &pool_config_pda).await
}

#[tokio::test]
async fn test_pool_config_update_with_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    // Add self-delegation of 500,000 CRNCH (5x the minimum of 100,000)
    let result = update_base_emission(&mut ctx.banks_client, &ctx.coordinator, 500_000).await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_base_emission() {
    let mut ctx = setup_pool_config_test().await;

    // Update base emission with the correct authority (payer)
    let base_emission = 500_342;
    let result = update_base_emission(&mut ctx.banks_client, &ctx.payer, base_emission).await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(pool_config.base_emission, base_emission);
}

#[tokio::test]
async fn test_pool_config_update_coordinator_min_activation_selfstake() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator min activation selfstake with the correct authority (payer)
    let coordinator_min_activation_selfstake = 500_253;
    let result = update_coordinator_min_activation_selfstake(
        &mut ctx.banks_client,
        &ctx.payer,
        coordinator_min_activation_selfstake,
    )
    .await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(
        pool_config.coordinator_min_activation_selfstake,
        coordinator_min_activation_selfstake
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_min_crunch_stake() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator min activation selfstake with the correct authority (payer)
    let coordinator_min_crunch_stake = 634_253;
    let result = update_coordinator_min_crunch_stake(
        &mut ctx.banks_client,
        &ctx.payer,
        coordinator_min_crunch_stake,
    )
    .await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(
        pool_config.coordinator_min_crunch_stake,
        coordinator_min_crunch_stake
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_max_effective_stake() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator min activation selfstake with the correct authority (payer)
    let coordinator_max_effective_stake = 734_231;
    let result = update_coordinator_max_effective_stake(
        &mut ctx.banks_client,
        &ctx.payer,
        coordinator_max_effective_stake,
    )
    .await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(
        pool_config.coordinator_max_effective_stake,
        coordinator_max_effective_stake
    );
}
