///! Provider Epoch Emissions Test - Tests EpochClaimRecord created by register_provider
///!
///! This test demonstrates the AUDIT-31 BUG in the PROVIDER flow:
///! 1. register_provider creates EpochClaimRecord with seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator_PDA, provider_wallet]
///!    - Line 34 in programs/coordinator-pool/src/instructions/register_provider.rs uses `coordinator.key()`
///!    - The `coordinator` account is a validated Coordinator PDA (lines 21-28)
///! 2. claim_crunch_emissions expects seeds: [EPOCH_CLAIM_RECORD_PROVIDER, coordinator.key(), payer.key()]
///!    - Line 54-57 in programs/coordinator-pool/src/instructions/claim_crunch_emissions.rs
///!    - The `coordinator` is an UncheckedAccount that could be wallet or PDA
///! 3. When we pass coordinator_wallet (not PDA), the PDAs DON'T match!
///!
///! Expected Behavior:
///!   BEFORE FIX: Test FAILS ❌ - Provider receives 0 tokens (bug present)
///!   AFTER FIX:  Test PASSES ✅ - Provider receives full rewards
///!
///! The bug: register_provider uses Coordinator PDA in seeds, but claim expects wallet.
use {
    coordinator_pool::{
        constants::MAX_EVENTS,
        state::{
            coordinator_pool::CoordinatorPoolData,
            event::{Event, ProviderRewardClaim},
        },
    },
    integration_tests::{
        coordinator_helpers::instructions::{approve_coordinator, crunch_pda},
        coordinator_pool::{
            crunch_helper::started_crunch_account_data,
            instructions::{add_coordinator_to_pool, claim_cruncher_emissions, register_provider},
            pda as pool_pda,
        },
        setup::{setup, SetupProps, TestContext},
        shared_helpers::pda as shared_pda,
        utils::{
            clock::set_epoch,
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

const REWARD_EPOCH: u64 = 1;
const SECOND_REWARD_EPOCH: u64 = 2;
const LAST_UPDATED_EPOCH: u64 = 2;
const NUM_EVENTS: u64 = 5;
const REWARD_AMOUNT: u64 = 5_000_000;
const TOTAL_REWARD_AMOUNT: u64 = REWARD_AMOUNT * 2;

#[tokio::test]
async fn test_provider_epoch_emissions_claim() {
    println!("\n=== PROVIDER EPOCH EMISSIONS TEST ===\n");
    println!("Testing: Provider claiming epoch-based emissions via EpochClaimRecord");
    println!(
        "Expected: Provider should receive {} CRNCH in total\n",
        TOTAL_REWARD_AMOUNT
    );

    // Setup
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let provider = Keypair::new();
    let provider_wallet = provider.pubkey();
    let coordinator_wallet = ctx.coordinator.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    println!("[Step 1] Test Setup");
    println!("  Coordinator wallet: {}", coordinator_wallet);
    println!("  Provider wallet: {}", provider_wallet);

    // Ensure the claim record starts from a low epoch so it can claim the injected rewards.
    // register_provider sets last_epoch = get_current_epoch(), so we need to control the clock.
    set_epoch(&mut ctx, 0).await;

    // Derive coordinator PDA for reference
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);
    println!("  Coordinator PDA: {}", coordinator_pda);

    // Add coordinator to pool
    println!("\n[Step 2] Adding coordinator to pool");
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_wallet,
    )
    .await
    .unwrap();

    // Approve coordinator
    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &coordinator_wallet)
        .await
        .unwrap();

    // Fund provider for transaction fees
    fund_signer(&mut ctx, &provider_wallet, 10_000_000);

    // Create crunch account (needed for register_provider validation)
    println!("\n[Step 3] Creating mock crunch");
    let crunch_name = "test_crunch";
    let crunch_pubkey = crunch_pda(crunch_name);
    create_crunch_account(&mut ctx, &coordinator_pda, &crunch_pubkey).await;
    println!("  Crunch PDA: {}", crunch_pubkey);

    // Call register_provider - creates EpochClaimRecord
    println!("\n[Step 4] Calling register_provider");

    // This is what register_provider will create (FIXED)
    // NOTE: register_provider uses payer.key() where payer is the coordinator wallet (Signer)
    let (created_epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_wallet.as_ref(), // FIXED: Uses coordinator wallet (payer), not PDA
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    println!(
        "  Will create EpochClaimRecord at: {}",
        created_epoch_claim_record_pda
    );
    println!("  Seeds: [\"epoch_claim_record_provider\", coordinator_wallet, provider_wallet]");
    println!(
        "       = [\"epoch_claim_record_provider\", {}, {}]",
        coordinator_wallet, provider_wallet
    );

    register_provider(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &provider_wallet,
        &crunch_pubkey,
    )
    .await
    .expect("register_provider should succeed");

    // Verify the account was actually created
    let account_check = ctx
        .banks_client
        .get_account(created_epoch_claim_record_pda)
        .await
        .unwrap();
    if account_check.is_none() {
        panic!(
            "ERROR: EpochClaimRecord was not created at {}",
            created_epoch_claim_record_pda
        );
    }
    println!("  ✓ EpochClaimRecord created and verified");

    // Get coordinator index
    let coordinator_index = find_coordinator_index(&mut ctx, &coordinator_wallet).await;

    // Inject epoch-based rewards for provider
    println!("\n[Step 5] Injecting provider epoch rewards into pool");
    inject_provider_reward(
        &mut ctx,
        coordinator_index,
        REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        provider_wallet,
        REWARD_AMOUNT,
    )
    .await;
    inject_provider_reward(
        &mut ctx,
        coordinator_index,
        SECOND_REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        provider_wallet,
        REWARD_AMOUNT,
    )
    .await;
    println!(
        "  Injected {} CRNCH for epoch {}",
        REWARD_AMOUNT, REWARD_EPOCH
    );
    println!(
        "  Injected {} CRNCH for epoch {}",
        REWARD_AMOUNT, SECOND_REWARD_EPOCH
    );

    // Mint tokens to pool
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        TOTAL_REWARD_AMOUNT,
    )
    .await;

    // Create provider's token account
    let provider_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &provider_wallet,
        &mint_pubkey,
    )
    .await;

    let balance_before = get_token_balance(&mut ctx.banks_client, &provider_ata).await;

    // Force epoch forward
    set_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;

    // Claim emissions
    println!("\n[Step 6] Claiming epoch emissions");
    println!("  Passing coordinator_wallet as coordinator UncheckedAccount");
    println!("  claim_crunch_emissions will derive:");
    println!("    [\"epoch_claim_record_provider\", coordinator.key(), payer.key()]");
    println!(
        "  = [\"epoch_claim_record_provider\", {}, {}]",
        coordinator_wallet, provider_wallet
    );

    // This is what claim expects (correct derivation)
    let (expected_epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);

    println!(
        "\n  Expected PDA by claim: {}",
        expected_epoch_claim_record_pda
    );
    println!(
        "  Actual PDA created:    {}",
        created_epoch_claim_record_pda
    );

    if expected_epoch_claim_record_pda != created_epoch_claim_record_pda {
        println!("  ⚠️  ERROR: PDAs DON'T MATCH!");
        println!("     Created: {}", created_epoch_claim_record_pda);
        println!("     Expected: {}", expected_epoch_claim_record_pda);
        println!("     This means the fix didn't work - provider won't receive rewards!");
        panic!("PDA mismatch indicates bug is still present");
    } else {
        println!("  ✓ PDAs match - provider should receive rewards");
        println!("  Created: {}", created_epoch_claim_record_pda);
        println!("  Expected: {}", expected_epoch_claim_record_pda);
    }

    let (cruncher_claim_record, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &provider_wallet);

    // Double-check the provider account still exists right before claim
    let account_recheck = ctx
        .banks_client
        .get_account(expected_epoch_claim_record_pda)
        .await
        .unwrap();
    println!("\\n  Provider claim record before claim:");
    println!("    Address: {}", expected_epoch_claim_record_pda);
    println!("    Exists: {}", account_recheck.is_some());
    if let Some(acc) = account_recheck {
        println!("    Data length: {}", acc.data.len());
        println!("    Owner: {}", acc.owner);
    }

    let result = claim_cruncher_emissions(
        &mut ctx.banks_client,
        &provider,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &provider_ata,
        &coordinator_wallet, // ← Passing wallet (not PDA) - this causes mismatch!
        &cruncher_claim_record,
        &expected_epoch_claim_record_pda, // Passing what we expect, but account doesn't exist!
        None,
    )
    .await;

    // The claim should succeed
    println!("\n[Step 7] Verifying claim succeeded");
    result.expect("Claim should succeed");

    // Verify tokens were transferred correctly
    let balance_after = get_token_balance(&mut ctx.banks_client, &provider_ata).await;
    let pool_balance = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;

    println!("\n[Step 8] Token balance verification");
    println!("  Provider balance before: {}", balance_before);
    println!("  Provider balance after:  {}", balance_after);
    println!(
        "  Tokens transferred:      {}",
        balance_after - balance_before
    );
    println!("  Expected transfer:       {}", TOTAL_REWARD_AMOUNT);
    println!("  Pool balance after:      {}", pool_balance);

    // THIS WILL FAIL WITH THE BUG - provider should receive TOTAL_REWARD_AMOUNT
    assert_eq!(
        balance_after - balance_before,
        TOTAL_REWARD_AMOUNT,
        "Provider should have received {} CRNCH but got {}",
        TOTAL_REWARD_AMOUNT,
        balance_after - balance_before
    );

    assert_eq!(
        pool_balance, 0,
        "Pool should be empty after provider claimed all rewards"
    );

    println!("\n=== TEST PASSED ✅ ===");
    println!("Conclusion: Provider successfully claimed epoch emissions");
    println!("  - register_provider created EpochClaimRecord with correct PDA");
    println!("  - claim_crunch_emissions found the EpochClaimRecord");
    println!(
        "  - Provider received full rewards: {} CRNCH",
        TOTAL_REWARD_AMOUNT
    );
}

//
// Helper functions
//

async fn find_coordinator_index(ctx: &mut TestContext, coordinator: &Pubkey) -> usize {
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    pool_data
        .coordinators
        .iter()
        .position(|pk| pk == coordinator)
        .expect("coordinator should exist in pool")
}

async fn create_crunch_account(ctx: &mut TestContext, coordinator: &Pubkey, crunch: &Pubkey) {
    let account = started_crunch_account_data(coordinator);
    ctx.program_context
        .set_account(crunch, &AccountSharedData::from(account));
}

async fn inject_provider_reward(
    ctx: &mut TestContext,
    coordinator_index: usize,
    reward_epoch: u64,
    last_updated_epoch: u64,
    num_events: u64,
    provider_wallet: Pubkey,
    reward_amount: u64,
) {
    mutate_pool_data(ctx, |pool_data| {
        pool_data.last_updated_epoch = last_updated_epoch;
        let current_num_events = pool_data.num_events.max(num_events);
        pool_data.num_events = current_num_events;

        let event_slot = reward_event_index(current_num_events, reward_epoch, last_updated_epoch);
        pool_data.num_events = pool_data.num_events.max(event_slot as u64 + 1);

        if pool_data.events[event_slot].epoch == 0 {
            pool_data.events[event_slot] = Event::default();
        }

        let event = &mut pool_data.events[event_slot];
        event.epoch = reward_epoch;

        let event_data = &mut event.event_data[coordinator_index];

        // Add provider reward (assuming first slot in data_providers array)
        event_data.crunch_rewards.data_providers[0] = ProviderRewardClaim {
            amount: reward_amount,
            wallet: provider_wallet,
            claimed: 0,
            _padding: [0; 7],
        };
    })
    .await;
}

fn reward_event_index(num_events: u64, epoch: u64, last_updated_epoch: u64) -> usize {
    assert!(
        num_events + epoch >= last_updated_epoch,
        "invalid reward index inputs"
    );
    let index = (num_events + epoch - last_updated_epoch) as usize;
    assert!(index < MAX_EVENTS, "event index out of bounds");
    index
}

async fn mutate_pool_data<F>(ctx: &mut TestContext, mutator: F)
where
    F: FnOnce(&mut CoordinatorPoolData),
{
    let mut account = ctx
        .banks_client
        .get_account(ctx.pool_data_pubkey)
        .await
        .unwrap()
        .expect("pool data account");

    let offset = 8;
    let size = std::mem::size_of::<CoordinatorPoolData>();
    assert!(
        account.data.len() >= offset + size,
        "unexpected pool data size"
    );
    let slice = &mut account.data[offset..offset + size];
    let pool_data: &mut CoordinatorPoolData =
        unsafe { &mut *(slice.as_mut_ptr() as *mut CoordinatorPoolData) };

    mutator(pool_data);

    ctx.program_context
        .set_account(&ctx.pool_data_pubkey, &AccountSharedData::from(account));
}

fn fund_signer(ctx: &mut TestContext, signer: &Pubkey, lamports: u64) {
    let account = Account {
        lamports,
        data: vec![],
        owner: system_program::ID,
        executable: false,
        rent_epoch: 0,
    };
    ctx.program_context
        .set_account(signer, &AccountSharedData::from(account));
}
