use coordinator_pool::{
    constants::COORDINATOR_POOL_CONFIG,
    state::{
        config::CoordinatorPoolConfig,
        emission_checkpoint::MAX_CHECKPOINTS_PER_COORDINATOR,
    },
};
use integration_tests::{
    coordinator_pool::instructions::add_coordinator_to_pool,
    setup::{setup, SetupProps, TestContext},
    utils::helpers::fetch_account_data,
};
use solana_program_test::BanksClient;
use solana_sdk::{pubkey::Pubkey, signature::{Keypair, Signer}};

/// Helper to setup test context for emission checkpoint tests
async fn setup_emission_checkpoint_test() -> TestContext {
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

/// Helper to create and fund a coordinator, then add them to the pool
async fn create_and_add_coordinator(
    ctx: &mut TestContext,
) -> (Keypair, Pubkey) {
    let coordinator_keypair = Keypair::new();
    let coordinator_pubkey = coordinator_keypair.pubkey();

    // Fund the coordinator account
    let transfer_ix = solana_sdk::system_instruction::transfer(
        &ctx.payer.pubkey(),
        &coordinator_pubkey,
        1_000_000_000, // 1 SOL
    );
    integration_tests::utils::helpers::submit_transaction(
        &mut ctx.banks_client,
        &[transfer_ix],
        &ctx.payer.pubkey(),
        &[&ctx.payer],
        "Fund coordinator",
    )
    .await
    .expect("Failed to fund coordinator");

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data.pubkey(),
        &coordinator_pubkey,
    )
    .await
    .expect("Failed to add coordinator to pool");

    (coordinator_keypair, coordinator_pubkey)
}

#[tokio::test]
async fn test_emission_checkpoints_buffer_initialized() {
    let mut ctx = setup_emission_checkpoint_test().await;

    // Fetch the pool config to verify emission_checkpoints_buffer is set
    let pool_config = fetch_pool_config(&mut ctx.banks_client).await;

    // Verify emission_checkpoints_buffer is set to the expected pubkey
    assert_eq!(
        pool_config.emission_checkpoints_buffer,
        ctx.emission_checkpoints_buffer.pubkey()
    );

    // Verify the emission_checkpoints_buffer account exists and has the correct size
    let account = ctx
        .banks_client
        .get_account(ctx.emission_checkpoints_buffer.pubkey())
        .await
        .unwrap()
        .expect("Emission checkpoints buffer account should exist");

    // The account data length is the size we specified when creating the account
    assert_eq!(
        account.data.len(),
        coordinator_pool::state::emission_checkpoint::EMISSION_CHECKPOINTS_SIZE
    );
    assert_eq!(account.owner, coordinator_pool::ID);
}

#[tokio::test]
async fn test_add_emission_checkpoint_success() {
    let mut ctx = setup_emission_checkpoint_test().await;

    // Create and add a coordinator to the pool
    let (coordinator_keypair, coordinator_pubkey) = create_and_add_coordinator(&mut ctx).await;

    // Prepare checkpoint data
    let crunch = coordinator_pubkey; // Use the coordinator as the crunch
    let cruncher_pubkeys = vec![Pubkey::new_unique(), Pubkey::new_unique()];
    let cruncher_rewards = vec![1000u64, 2000u64];
    let compute_provider_pubkeys = vec![Pubkey::new_unique()];
    let compute_provider_rewards = vec![500u64];
    let data_provider_pubkeys = vec![Pubkey::new_unique(), Pubkey::new_unique()];
    let data_provider_rewards = vec![300u64, 400u64];

    // Add emission checkpoint (coordinator must sign)
    let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
        &mut ctx.banks_client,
        &coordinator_keypair,
        &ctx.pool_data.pubkey(),
        &ctx.emission_checkpoints_buffer.pubkey(),
        crunch,
        cruncher_pubkeys.clone(),
        cruncher_rewards.clone(),
        compute_provider_pubkeys.clone(),
        compute_provider_rewards.clone(),
        data_provider_pubkeys.clone(),
        data_provider_rewards.clone(),
    )
    .await;

    // Verify the transaction succeeded
    assert!(result.is_ok(), "Failed to add emission checkpoint: {:?}", result.err());
}

#[tokio::test]
async fn test_add_multiple_emission_checkpoints_ring_buffer() {
    let mut ctx = setup_emission_checkpoint_test().await;

    // Create and add a coordinator to the pool
    let (coordinator_keypair, coordinator_pubkey) = create_and_add_coordinator(&mut ctx).await;

    // Add MAX_CHECKPOINTS_PER_COORDINATOR + 2 checkpoints to test ring buffer behavior
    let num_checkpoints = MAX_CHECKPOINTS_PER_COORDINATOR + 2;

    for i in 0..num_checkpoints {
        let cruncher_pubkeys = vec![Pubkey::new_unique()];
        let cruncher_rewards = vec![1000u64 * (i + 1) as u64];

        let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
            &mut ctx.banks_client,
            &coordinator_keypair,
            &ctx.pool_data.pubkey(),
            &ctx.emission_checkpoints_buffer.pubkey(),
            coordinator_pubkey,
            cruncher_pubkeys,
            cruncher_rewards,
            vec![],
            vec![],
            vec![],
            vec![],
        )
        .await;

        assert!(
            result.is_ok(),
            "Failed to add emission checkpoint {}: {:?}",
            i,
            result.err()
        );
    }

    // All checkpoints were added successfully, demonstrating ring buffer behavior
}

#[tokio::test]
async fn test_add_emission_checkpoint_invalid_crunch() {
    let mut ctx = setup_emission_checkpoint_test().await;

    // Create and add a coordinator to the pool
    let (coordinator_keypair, _coordinator_pubkey) = create_and_add_coordinator(&mut ctx).await;

    // Try to add checkpoint with default (invalid) crunch pubkey
    let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
        &mut ctx.banks_client,
        &coordinator_keypair,
        &ctx.pool_data.pubkey(),
        &ctx.emission_checkpoints_buffer.pubkey(),
        Pubkey::default(),
        vec![],
        vec![],
        vec![],
        vec![],
        vec![],
        vec![],
    )
    .await;

    // Should fail with InvalidCrunch error
    integration_tests::assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::InvalidCrunch
    );
}

#[tokio::test]
async fn test_add_emission_checkpoint_mismatched_arrays() {
    let mut ctx = setup_emission_checkpoint_test().await;

    // Create and add a coordinator to the pool
    let (coordinator_keypair, coordinator_pubkey) = create_and_add_coordinator(&mut ctx).await;

    // Try to add checkpoint with mismatched cruncher arrays
    let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
        &mut ctx.banks_client,
        &coordinator_keypair,
        &ctx.pool_data.pubkey(),
        &ctx.emission_checkpoints_buffer.pubkey(),
        coordinator_pubkey,
        vec![Pubkey::new_unique(), Pubkey::new_unique()],
        vec![1000u64], // Mismatched length
        vec![],
        vec![],
        vec![],
        vec![],
    )
    .await;

    // Should fail with MismatchedCruncherArrayLengths error
    integration_tests::assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::MismatchedCruncherArrayLengths
    );
}
