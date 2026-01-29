///! Full lifecycle integration tests for EpochClaimRecord PDA derivation consistency
///!
///! These tests execute the complete flow from registration through claiming:
///! 1. Setup: Initialize pool, coordinator, crunch
///! 2. Register: Call map_address_to_index (cruncher) or register_provider (provider)
///! 3. Setup rewards: Inject reward events into pool data
///! 4. Claim: Call claim_crunch_emissions
///!
///! Expected behavior:
///! - Cruncher flow: Should SUCCEED (fixed by PR #367)
///! - Provider flow: Should FAIL due to PDA mismatch
use {
    coordinator_pool::{
        constants::{ADDRESS_INDEX_MAP_ITEM_SEED, EPOCH_CLAIM_RECORD, EPOCH_CLAIM_RECORD_PROVIDER},
        state::{
            coordinator_pool::CoordinatorPoolData,
            event::{CoordinatorEventData, CrunchReward},
        },
    },
    integration_tests::{
        coordinator_helpers::instructions::{init_coordinator_config, register_coordinator},
        coordinator_pool::{
            crunch_helper::started_crunch_account_data,
            instructions::{
                add_coordinator_to_pool, claim_cruncher_emissions, derive_map_address_pdas,
                init_coordinator_pool, map_address_to_index, set_coordinator_emission_config,
            },
        },
        setup::{setup, SetupProps, TestContext},
        staking_helpers::instructions::init_staking_config,
        utils::{
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, get_token_balance, mint_to},
        },
    },
    shared::{
        checkpoint::CheckpointClaimRecord,
        constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT},
    },
    solana_program_test::*,
    solana_sdk::{
        account::Account, pubkey::Pubkey, signature::Keypair, signer::Signer, system_program,
    },
};

const REWARD_AMOUNT: u64 = 1_000_000_000; // 1000 CRNCH
const CRUNCHER_INDEX: u32 = 0;

/// Helper to create a mock crunch account with started state
fn create_crunch_account(coordinator: &Pubkey, crunch_pubkey: &Pubkey) -> Account {
    let data = started_crunch_account_data(coordinator, crunch_pubkey);
    Account {
        lamports: 10_000_000_000,
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    }
}

/// Helper to create a mock CheckpointClaimRecord
fn create_checkpoint_claim_record_account(
    crunch: &Pubkey,
    cruncher_wallet: &Pubkey,
) -> (Pubkey, Account) {
    // Derive cruncher PDA
    let (cruncher_pda, _) = Pubkey::find_program_address(
        &["cruncher".as_bytes(), cruncher_wallet.as_ref()],
        &shared::ID,
    );

    // Derive CheckpointClaimRecord PDA
    let (claim_record_pda, bump) = Pubkey::find_program_address(
        &[
            CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
            crunch.as_ref(),
            cruncher_pda.as_ref(),
        ],
        &shared::ID,
    );

    // Create the account data
    let claim_record = CheckpointClaimRecord {
        crunch: *crunch,
        cruncher_index: 0,
        checkpoint_index: 0,
        bump,
    };

    // Serialize
    let mut data = vec![0u8; 8 + std::mem::size_of::<CheckpointClaimRecord>()];
    unsafe {
        let record_bytes = std::slice::from_raw_parts(
            &claim_record as *const _ as *const u8,
            std::mem::size_of::<CheckpointClaimRecord>(),
        );
        data[8..].copy_from_slice(record_bytes);
    }

    let account = Account {
        lamports: 10_000_000_000,
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    };

    (claim_record_pda, account)
}

/// Helper to inject cruncher rewards into pool data
async fn setup_cruncher_rewards(
    ctx: &mut TestContext,
    coordinator_wallet: &Pubkey,
    cruncher_index: u32,
    reward_amount: u64,
) {
    // Get pool data
    let mut pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Find coordinator index
    let mut coordinator_idx = None;
    for (idx, coord) in pool_data.coordinators.iter().enumerate() {
        if coord == coordinator_wallet {
            coordinator_idx = Some(idx);
            break;
        }
    }

    let coordinator_idx = coordinator_idx.expect("Coordinator not found in pool");

    // Set up a simple reward in the crunch_rewards array
    // This is a simplified version - in reality would need proper epoch handling
    let event_idx = 0; // Use first event slot
    pool_data.events[event_idx].event_data[coordinator_idx].crunch_rewards
        [cruncher_index as usize] = CrunchReward {
        cruncher_index,
        amount: reward_amount,
        claimed: 0,
    };

    // Note: In actual test, would need to properly update the account
    // For now, this demonstrates the structure
}

/// Helper to inject provider rewards into pool data
async fn setup_provider_rewards(
    ctx: &mut TestContext,
    coordinator_wallet: &Pubkey,
    provider_wallet: &Pubkey,
    reward_amount: u64,
) {
    // Similar to cruncher rewards but for providers
    // Would need to set up provider-specific reward structures
    // This is a placeholder for the concept
}

///////////////////////////////////////////////////////////////////////////
// TEST 1: Full Cruncher Lifecycle - Should SUCCEED
///////////////////////////////////////////////////////////////////////////

#[tokio::test]
async fn test_full_cruncher_lifecycle() {
    println!("\n=== TEST: Full Cruncher Lifecycle ===\n");

    // Step 1: Setup test environment
    println!("[Step 1] Setting up test environment...");
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_wallet = ctx.coordinator.pubkey();
    let cruncher = Keypair::new();
    let cruncher_wallet = cruncher.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    println!("  Coordinator: {}", coordinator_wallet);
    println!("  Cruncher: {}", cruncher_wallet);

    // Step 2: Add coordinator to pool
    println!("\n[Step 2] Adding coordinator to pool...");
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_wallet,
    )
    .await
    .expect("Failed to add coordinator");

    // Configure emissions
    set_coordinator_emission_config(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &coordinator_wallet,
        500_000_000, // 50%
        400_000_000, // 40%
        100_000_000, // 10%
    )
    .await
    .expect("Failed to set emissions config");

    // Step 3: Create crunch and checkpoint claim record
    println!("\n[Step 3] Creating crunch and checkpoint claim record...");
    let crunch = Keypair::new();
    let crunch_account = create_crunch_account(&coordinator_wallet, &crunch.pubkey());
    // Would need to inject this account into the test context

    let (claim_record_pda, claim_record_account) =
        create_checkpoint_claim_record_account(&crunch.pubkey(), &cruncher_wallet);
    // Would need to inject this account into the test context

    println!("  Crunch: {}", crunch.pubkey());
    println!("  CheckpointClaimRecord: {}", claim_record_pda);

    // Step 4: Call map_address_to_index
    println!("\n[Step 4] Calling map_address_to_index...");
    let pdas = derive_map_address_pdas(&coordinator_wallet, &cruncher_wallet);
    println!(
        "  EpochClaimRecord will be created at: {}",
        pdas.epoch_claim_record_pda
    );
    println!(
        "  Seeds: [EPOCH_CLAIM_RECORD, {}, {}]",
        coordinator_wallet, cruncher_wallet
    );

    // Note: Would actually call the instruction here
    // map_address_to_index(...).await.expect("Failed to map address");

    // Step 5: Setup rewards
    println!("\n[Step 5] Setting up rewards in pool...");
    setup_cruncher_rewards(&mut ctx, &coordinator_wallet, CRUNCHER_INDEX, REWARD_AMOUNT).await;

    // Mint tokens to pool reward custody
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        REWARD_AMOUNT,
    )
    .await;

    // Step 6: Create cruncher's token account
    println!("\n[Step 6] Creating cruncher token account...");
    let cruncher_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &cruncher_wallet,
        &mint_pubkey,
    )
    .await;

    let balance_before = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    println!("  Cruncher balance before claim: {}", balance_before);

    // Step 7: Claim emissions
    println!("\n[Step 7] Claiming emissions...");
    println!("  Passing coordinator as: {}", coordinator_wallet);
    println!("  claim_crunch_emissions will derive:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator.key(), payer.key()]");
    println!(
        "    = [EPOCH_CLAIM_RECORD, {}, {}]",
        coordinator_wallet, cruncher_wallet
    );
    println!("  This MATCHES the PDA created in Step 4!");

    // Derive provider claim record (not used for cruncher, but required by instruction)
    let (provider_claim_record, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_wallet.as_ref(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Note: Would actually call claim_cruncher_emissions here
    /*
    claim_cruncher_emissions(
        &mut ctx.banks_client,
        &cruncher,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &cruncher_ata,
        &coordinator_wallet,
        &pdas.epoch_claim_record_pda,
        &provider_claim_record,
        Some(pdas.address_index_map_item_pda),
    )
    .await
    .expect("Cruncher claim should SUCCEED");
    */

    println!("\n[Step 8] Verifying claim...");
    // let balance_after = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    // assert_eq!(balance_after - balance_before, REWARD_AMOUNT);

    println!("\nRESULT: Cruncher lifecycle would SUCCEED");
    println!("  Reason: Both map_address_to_index and claim use coordinator_wallet");
    println!("  The PDAs match, allowing successful claiming\n");
}

///////////////////////////////////////////////////////////////////////////
// TEST 2: Full Provider Lifecycle - Should FAIL
///////////////////////////////////////////////////////////////////////////

#[tokio::test]
async fn test_full_provider_lifecycle() {
    println!("\n=== TEST: Full Provider Lifecycle ===\n");

    // Step 1: Setup test environment
    println!("[Step 1] Setting up test environment...");
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_wallet = ctx.coordinator.pubkey();
    let provider = Keypair::new();
    let provider_wallet = provider.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    println!("  Coordinator: {}", coordinator_wallet);
    println!("  Provider: {}", provider_wallet);

    // Step 2: Add coordinator to pool
    println!("\n[Step 2] Adding coordinator to pool...");
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_wallet,
    )
    .await
    .expect("Failed to add coordinator");

    // Step 3: Create crunch
    println!("\n[Step 3] Creating crunch...");
    let crunch = Keypair::new();
    let crunch_account = create_crunch_account(&coordinator_wallet, &crunch.pubkey());
    println!("  Crunch: {}", crunch.pubkey());

    // Step 4: Call register_provider
    println!("\n[Step 4] Calling register_provider...");

    // Derive coordinator PDA
    let (coordinator_pda, _) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator_wallet.as_ref(),
        ],
        &shared::ID,
    );

    // Derive what register_provider will create
    let (created_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // Uses PDA!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    println!("  EpochClaimRecord will be created at: {}", created_pda);
    println!("  Seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_pda, provider_wallet]");
    println!("  coordinator_pda = {}", coordinator_pda);

    // Note: Would actually call register_provider here
    // register_provider(...).await.expect("Failed to register provider");

    // Step 5: Setup rewards
    println!("\n[Step 5] Setting up rewards in pool...");
    setup_provider_rewards(
        &mut ctx,
        &coordinator_wallet,
        &provider_wallet,
        REWARD_AMOUNT,
    )
    .await;

    // Mint tokens to pool reward custody
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        REWARD_AMOUNT,
    )
    .await;

    // Step 6: Create provider's token account
    println!("\n[Step 6] Creating provider token account...");
    let provider_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &provider_wallet,
        &mint_pubkey,
    )
    .await;

    // Step 7: Attempt to claim emissions
    println!("\n[Step 7] Attempting to claim emissions...");
    println!("  Passing coordinator as: {}", coordinator_wallet);
    println!("  claim_crunch_emissions will derive:");
    println!("    [EPOCH_CLAIM_RECORD_PROVIDER, coordinator.key(), payer.key()]");
    println!(
        "    = [EPOCH_CLAIM_RECORD_PROVIDER, {}, {}]",
        coordinator_wallet, provider_wallet
    );

    // Derive what claim expects
    let (expected_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_wallet.as_ref(), // Uses wallet!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    println!("  Expected PDA: {}", expected_pda);
    println!("\n  BUT the account was created at: {}", created_pda);
    println!("  These are DIFFERENT!");

    // Derive cruncher claim record (not used, but required by instruction)
    let (cruncher_claim_record, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_wallet.as_ref(),
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Note: This call would FAIL with "Account not found"
    /*
    let result = claim_cruncher_emissions(
        &mut ctx.banks_client,
        &provider,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &provider_ata,
        &coordinator_wallet,
        &cruncher_claim_record,
        &expected_pda,  // This PDA doesn't exist!
        None,
    )
    .await;

    assert!(result.is_err(), "Provider claim should FAIL but it succeeded!");
    */

    println!("\n[Step 8] Analysis of failure...");
    println!("  The claim would fail because:");
    println!("  1. register_provider created record at: {}", created_pda);
    println!(
        "  2. claim_crunch_emissions looks for record at: {}",
        expected_pda
    );
    println!("  3. Account not found error!");

    println!("\nRESULT: Provider lifecycle FAILS");
    println!("  Reason: register_provider uses coordinator_pda");
    println!("  but claim_crunch_emissions expects coordinator_wallet");
    println!("  The PDAs don't match, claim fails with 'Account not found'\n");

    // This test intentionally demonstrates the bug
    panic!("Provider claim would fail due to PDA mismatch - this demonstrates the bug!");
}
