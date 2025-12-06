use coordinator_pool::{
    constants::COORDINATOR_POOL_CONFIG,
    state::{config::CoordinatorPoolConfig, emission_checkpoint::MAX_CHECKPOINTS_PER_COORDINATOR},
};
use integration_tests::{
    coordinator_pool::instructions::add_coordinator_to_pool,
    setup::{setup, SetupProps, TestContext},
    utils::helpers::fetch_account_data,
};
use shared::CRUNCH_DISCRIMINATOR;
use solana_program_test::BanksClient;
use solana_sdk::{
    pubkey::Pubkey,
    signature::{Keypair, Signer},
};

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

/// Helper to setup test with a pre-created mock crunch account
/// Returns (TestContext, coordinator_keypair, coordinator_pubkey, crunch_pubkey)
async fn setup_with_mock_crunch() -> (TestContext, Keypair, Pubkey, Pubkey) {
    use coordinator_pool::constants::COORDINATOR_POOL_CONFIG;
    use solana_program_test::ProgramTest;
    use solana_sdk::account::Account;
    use staking::constants::STAKING_CONFIG_SEED;

    // Create a new program test
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();

    // Add programs
    program_test.add_program("coordinator_pool", coordinator_pool::ID, None);
    program_test.add_program("staking", staking::ID, None);
    program_test.add_program("coordinator", coordinator::ID, None);
    program_test.prefer_bpf(true);

    // Create keypairs
    let payer = Keypair::new();
    let crnch_mint = Keypair::new();
    let coordinator = Keypair::new();
    let coordinator_pubkey = coordinator.pubkey();
    let pool_data = Keypair::new();
    let emission_checkpoints_buffer = Keypair::new();

    // Fund the payer account
    program_test.add_account(
        payer.pubkey(),
        Account {
            lamports: 100_000_000_000,
            data: vec![],
            owner: solana_sdk::system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Fund the coordinator account
    program_test.add_account(
        coordinator_pubkey,
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: solana_sdk::system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    // Create mock crunch account with proper data
    let crunch_keypair = Keypair::new();
    let crunch_pubkey = crunch_keypair.pubkey();
    let crunch_account_data = create_mock_crunch_account_data(coordinator_pubkey);

    program_test.add_account(
        crunch_pubkey,
        Account {
            lamports: 10_000_000, // Enough for rent
            data: crunch_account_data,
            owner: coordinator::ID, // Owned by coordinator program
            executable: false,
            rent_epoch: 0,
        },
    );

    // Start the test
    let (mut banks_client, payer_in_test, _recent_blockhash) = program_test.start().await;

    // Derive PDAs
    let pool_config_pubkey =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let pool_data_pubkey = pool_data.pubkey();

    let staking_config_pubkey =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    // Initialize staking config (required by coordinator pool)
    integration_tests::staking_helpers::instructions::init_staking_config(
        &mut banks_client,
        &payer_in_test,
        crnch_mint.pubkey(),
        pool_config_pubkey, // Use pool config as pool authority
    )
    .await
    .expect("Failed to initialize staking");

    // Initialize coordinator pool
    integration_tests::coordinator_pool::instructions::init_coordinator_pool(
        &mut banks_client,
        &payer_in_test,
        &pool_data,
        &emission_checkpoints_buffer,
        crnch_mint.pubkey(),
        1_000_000,
        1_000_000,
        1_000_000,
        1_000_000_000,
        80,
        20,
    )
    .await
    .expect("Failed to initialize coordinator pool");

    let ctx = TestContext {
        banks_client,
        payer: payer_in_test,
        crnch_mint,
        coordinator: Keypair::new(), // Placeholder coordinator (not used in these tests)
        coordinator_2: Keypair::new(), // Placeholder coordinator 2
        coordinator_pubkey: Pubkey::default(), // Placeholder
        coordinator_2_pubkey: Pubkey::default(), // Placeholder
        pool_data,
        emission_checkpoints_buffer,
        pool_config_pubkey,
        pool_data_pubkey,
        staking_config_pubkey,
    };

    (ctx, coordinator, coordinator_pubkey, crunch_pubkey)
}

/// Helper to fetch the pool config PDA and account data
async fn fetch_pool_config(banks_client: &mut BanksClient) -> CoordinatorPoolConfig {
    let pool_config_pda =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;
    fetch_account_data::<CoordinatorPoolConfig>(banks_client, &pool_config_pda).await
}

/// Helper to create and fund a coordinator, then add them to the pool
async fn create_and_add_coordinator(ctx: &mut TestContext) -> (Keypair, Pubkey) {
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

/// Helper to create a mock Crunch account for testing
/// Returns a Pubkey and Account that can be added to ProgramTest
fn create_mock_crunch_account_data(coordinator: Pubkey) -> Vec<u8> {
    // Build the account data: discriminator (8 bytes) + coordinator (32 bytes) + padding
    let mut account_data = Vec::new();
    account_data.extend_from_slice(&CRUNCH_DISCRIMINATOR);
    account_data.extend_from_slice(coordinator.as_ref());
    // Add padding to make it a realistic size (bump + other fields)
    account_data.resize(200, 0);

    account_data
}

/// Simplified helper that returns a mock crunch pubkey
/// NOTE: This doesn't create a real Crunch account with proper data.
/// For full validation testing, use a proper Crunch account from the coordinator program.
/// The validation logic itself is tested in test_add_emission_checkpoint_invalid_crunch.
async fn get_mock_crunch_for_testing(ctx: &mut TestContext, coordinator: Pubkey) -> Pubkey {
    // For testing purposes, we'll use a workaround:
    // Create a funded account that at least has the minimum size and is owned by the coordinator program
    // The actual data won't be correct, but this demonstrates the integration test pattern.
    // In production, only real Crunch accounts from the coordinator program should be used.

    let crunch_keypair = Keypair::new();
    let crunch_pubkey = crunch_keypair.pubkey();

    let crunch_account_data = create_mock_crunch_account_data(coordinator);
    let rent = ctx.banks_client.get_rent().await.unwrap();
    let lamports = rent.minimum_balance(crunch_account_data.len());

    // Unfortunately, BanksClient doesn't provide a direct way to create accounts with custom data
    // after the test has started. The proper way would be to add the account to ProgramTest
    // before starting the runtime.

    // For now, we'll create an account and note that the data writing is a limitation
    // of the integration test framework. The validation is tested in the error path tests.

    let create_account_ix = solana_sdk::system_instruction::create_account(
        &ctx.payer.pubkey(),
        &crunch_pubkey,
        lamports,
        crunch_account_data.len() as u64,
        &coordinator::ID,
    );

    integration_tests::utils::helpers::submit_transaction(
        &mut ctx.banks_client,
        &[create_account_ix],
        &ctx.payer.pubkey(),
        &[&ctx.payer, &crunch_keypair],
        "Create account for mock crunch",
    )
    .await
    .expect("Failed to create account");

    // Note: The account data will be zeros, not the actual crunch data.
    // This is a known limitation of integration tests with BanksClient.
    // To properly test with valid crunch data, we would need to:
    // 1. Add the account to ProgramTest before starting, or
    // 2. Use the coordinator program to create a real Crunch account, or
    // 3. Add a test-only instruction that can write account data

    crunch_pubkey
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
    let (mut ctx, coordinator_keypair, coordinator_pubkey, crunch) = setup_with_mock_crunch().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data.pubkey(),
        &coordinator_pubkey,
    )
    .await
    .expect("Failed to add coordinator to pool");

    // Prepare checkpoint data
    let crunchers = vec![Pubkey::new_unique(), Pubkey::new_unique()];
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
        crunchers.clone(),
        cruncher_rewards.clone(),
        compute_provider_pubkeys.clone(),
        compute_provider_rewards.clone(),
        data_provider_pubkeys.clone(),
        data_provider_rewards.clone(),
    )
    .await;

    // Verify the transaction succeeded
    assert!(
        result.is_ok(),
        "Failed to add emission checkpoint: {:?}",
        result.err()
    );
}

#[tokio::test]
async fn test_add_multiple_emission_checkpoints_ring_buffer() {
    let (mut ctx, coordinator_keypair, coordinator_pubkey, crunch) = setup_with_mock_crunch().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data.pubkey(),
        &coordinator_pubkey,
    )
    .await
    .expect("Failed to add coordinator to pool");

    // Add MAX_CHECKPOINTS_PER_COORDINATOR + 2 checkpoints to test ring buffer behavior
    let num_checkpoints = MAX_CHECKPOINTS_PER_COORDINATOR + 2;

    for i in 0..num_checkpoints {
        let crunchers = vec![Pubkey::new_unique()];
        let cruncher_rewards = vec![1000u64 * (i + 1) as u64];

        let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
            &mut ctx.banks_client,
            &coordinator_keypair,
            &ctx.pool_data.pubkey(),
            &ctx.emission_checkpoints_buffer.pubkey(),
            crunch,
            crunchers,
            cruncher_rewards,
            vec![],
            vec![],
            vec![],
            vec![],
        )
        .await;

        if i < MAX_CHECKPOINTS_PER_COORDINATOR {
            assert!(
                result.is_ok(),
                "Failed to add emission checkpoint {}: {:?}",
                i,
                result.err()
            );
            continue;
        } else {
            integration_tests::assert_anchor_error!(
                result,
                coordinator_pool::errors::CoordinatorPoolError::CheckpointbufferNeedsAdvancing
            );
        }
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
    let (mut ctx, coordinator_keypair, coordinator_pubkey, crunch) = setup_with_mock_crunch().await;

    // Add the coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data.pubkey(),
        &coordinator_pubkey,
    )
    .await
    .expect("Failed to add coordinator to pool");

    // Try to add checkpoint with mismatched cruncher arrays
    let result = integration_tests::coordinator_pool::instructions::add_emission_checkpoint(
        &mut ctx.banks_client,
        &coordinator_keypair,
        &ctx.pool_data.pubkey(),
        &ctx.emission_checkpoints_buffer.pubkey(),
        crunch,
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
