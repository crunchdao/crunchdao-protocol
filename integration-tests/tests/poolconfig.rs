use coordinator_pool::{constants::COORDINATOR_POOL_CONFIG, state::config::CoordinatorPoolConfig};
use integration_tests::{
    assert_anchor_error,
    coordinator_pool::instructions::update_pool_config_instruction::{
        update_base_emission, update_coordinator_fund_pct, update_coordinator_max_effective_stake,
        update_coordinator_min_activation_selfstake, update_coordinator_min_active_stake,
        update_slash_custody, update_staker_fund_pct,
    },
    setup::{setup, SetupProps, TestContext},
    utils::{
        helpers::fetch_account_data,
        token::{create_token_account, init_mint_account},
    },
};
use solana_program_test::BanksClient;
use solana_sdk::{
    pubkey::Pubkey,
    signature::{Keypair, Signer},
};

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
async fn test_pool_config_update_base_emission_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result = update_base_emission(&mut ctx.banks_client, &ctx.coordinator, 500_000).await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_min_activation_selfstake_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result = update_coordinator_min_activation_selfstake(
        &mut ctx.banks_client,
        &ctx.coordinator,
        500_000,
    )
    .await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_min_active_stake_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result =
        update_coordinator_min_active_stake(&mut ctx.banks_client, &ctx.coordinator, 600_000).await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_max_effective_stake_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result =
        update_coordinator_max_effective_stake(&mut ctx.banks_client, &ctx.coordinator, 700_000)
            .await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_fund_pct_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result =
        update_coordinator_fund_pct(&mut ctx.banks_client, &ctx.coordinator, 300_000_000).await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_staker_fund_pct_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result = update_staker_fund_pct(&mut ctx.banks_client, &ctx.coordinator, 400_000_000).await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_slash_custody_wrong_authority() {
    let mut ctx = setup_pool_config_test().await;

    let result = update_slash_custody(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.slash_custody,
        ctx.crnch_mint.pubkey(),
    )
    .await;

    // Should fail with InvalidRewardProgramAuthority error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidRewardProgramAuthority
    );
}

#[tokio::test]
async fn test_pool_config_update_slash_custody_wrong_mint() {
    let mut ctx = setup_pool_config_test().await;

    // Create a new mint to simulate a foreign token (e.g. USDC)
    let usdc_mint = Keypair::new();
    init_mint_account(&mut ctx.banks_client, &ctx.payer, &usdc_mint, 6).await;

    // Create a token account for that mint owned by the pool config PDA
    let foreign_custody = Keypair::new();
    create_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &foreign_custody,
        &usdc_mint.pubkey(),
        &ctx.pool_config_pubkey,
    )
    .await;

    let result = update_slash_custody(
        &mut ctx.banks_client,
        &ctx.payer,
        foreign_custody.pubkey(),
        ctx.crnch_mint.pubkey(),
    )
    .await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidMint
    );
}

#[tokio::test]
async fn test_pool_config_update_slash_custody() {
    let mut ctx = setup_pool_config_test().await;

    let new_slash_custody = Keypair::new();

    create_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &new_slash_custody,
        &ctx.crnch_mint.pubkey(),
        &ctx.pool_config_pubkey,
    )
    .await;

    let result = update_slash_custody(
        &mut ctx.banks_client,
        &ctx.payer,
        new_slash_custody.pubkey(),
        ctx.crnch_mint.pubkey(),
    )
    .await;

    assert!(result.is_ok());

    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(pool_config.slash_custody, new_slash_custody.pubkey());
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
async fn test_pool_config_update_base_emission_too_high() {
    let mut ctx = setup_pool_config_test().await;

    // Update base emission with the correct authority (payer)
    let base_emission = 10_000_000 * coordinator_pool::constants::CRUNCH_DECIMALS_MULTIPLIER;
    let result = update_base_emission(&mut ctx.banks_client, &ctx.payer, base_emission).await;

    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::BaseEmissionTooHigh
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_min_active_stake() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator min active stake with the correct authority (payer)
    let coordinator_min_active_stake = 634_253;
    let result = update_coordinator_min_active_stake(
        &mut ctx.banks_client,
        &ctx.payer,
        coordinator_min_active_stake,
    )
    .await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(
        pool_config.coordinator_min_active_stake,
        coordinator_min_active_stake
    );
}

#[tokio::test]
async fn test_pool_config_update_coordinator_max_effective_stake() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator max effective stake with the correct authority (payer)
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

#[tokio::test]
async fn test_pool_config_update_coordinator_fund_pct() {
    let mut ctx = setup_pool_config_test().await;

    // Update coordinator fund pct with the correct authority (payer)
    // 30% = 0.3 * 1_000_000_000 = 300_000_000
    let coordinator_fund_pct = 300_000_000;
    let result =
        update_coordinator_fund_pct(&mut ctx.banks_client, &ctx.payer, coordinator_fund_pct).await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(pool_config.coordinator_fund_pct, coordinator_fund_pct);
}

#[tokio::test]
async fn test_pool_config_update_staker_fund_pct() {
    let mut ctx = setup_pool_config_test().await;

    // Update staker fund pct with the correct authority (payer)
    // 40% = 0.4 * 1_000_000_000 = 400_000_000
    let staker_fund_pct = 400_000_000;
    let result = update_staker_fund_pct(&mut ctx.banks_client, &ctx.payer, staker_fund_pct).await;
    assert!(result.is_ok());

    // Fetch and verify the pool config was updated
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;
    assert_eq!(pool_config.staker_fund_pct, staker_fund_pct);
}
