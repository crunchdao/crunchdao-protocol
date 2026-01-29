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
///! Expected: This test should FAIL ❌ with "Account not found" error
///!
///! The bug: register_provider uses Coordinator PDA in seeds, but claim expects wallet.
use {
    coordinator_pool::{
        constants::MAX_EVENTS,
        state::{
            coordinator_pool::CoordinatorPoolData,
            event::{Event, ProviderRewardClaim},
        },
        utils::clock::EPOCH_DURATION,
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
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        clock::Clock,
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
async fn test_provider_epoch_emissions_claim_fails_due_to_pda_mismatch() {
    println!("\n=== PROVIDER EPOCH EMISSIONS TEST (AUDIT-31 BUG) ===\n");
    println!("Testing: Provider claiming epoch-based emissions via EpochClaimRecord");
    println!("Expected: FAIL ❌ (PDA derivation is inconsistent - this is the bug!)\n");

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

    // Call register_provider - creates EpochClaimRecord with BUGGY derivation
    println!("\n[Step 4] Calling register_provider (creates buggy PDA)");
    println!("  ⚠️  BUG: register_provider uses coordinator.key() where coordinator is the Coordinator PDA");

    // This is what register_provider will create (buggy derivation)
    let (buggy_epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_pda.as_ref(), // BUG: Uses coordinator PDA!
            provider_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    println!(
        "  Will create EpochClaimRecord at: {}",
        buggy_epoch_claim_record_pda
    );
    println!("  Seeds: [\"epoch_claim_record_provider\", coordinator_PDA, provider_wallet]");
    println!(
        "       = [\"epoch_claim_record_provider\", {}, {}]",
        coordinator_pda, provider_wallet
    );

    register_provider(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &provider_wallet,
        &crunch_pubkey,
    )
    .await
    .expect("register_provider should succeed");

    println!("  ✓ EpochClaimRecord created at buggy PDA");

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
    force_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;

    // Attempt to claim emissions
    println!("\n[Step 6] Attempting to claim epoch emissions (will FAIL)");
    println!("  ❌ Passing coordinator_wallet as coordinator UncheckedAccount");
    println!("  claim_crunch_emissions will derive:");
    println!("    [\"epoch_claim_record_provider\", coordinator.key(), payer.key()]");
    println!(
        "  = [\"epoch_claim_record_provider\", {}, {}]",
        coordinator_wallet, provider_wallet
    );
    println!("  ❌ This DOES NOT MATCH the PDA created in Step 4!");
    println!("     Created with: coordinator_PDA = {}", coordinator_pda);
    println!(
        "     Claiming with: coordinator_wallet = {}",
        coordinator_wallet
    );

    // This is what claim expects (correct derivation)
    let (expected_epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_provider_pda(&coordinator_wallet, &provider_wallet);

    println!("\n  Expected PDA: {}", expected_epoch_claim_record_pda);
    println!("  Actual PDA:   {}", buggy_epoch_claim_record_pda);
    println!(
        "  Match: {}",
        expected_epoch_claim_record_pda == buggy_epoch_claim_record_pda
    );

    let (cruncher_claim_record, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &provider_wallet);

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

    // Verify the claim behavior
    println!("\n[Step 7] Verifying claim result");
    match result {
        Err(e) => {
            let error_str = format!("{:?}", e);
            println!("  ✓ Claim FAILED as expected!");
            println!("  Error: {}", error_str);

            // The error should be "Account not found" or similar
            assert!(
                error_str.contains("AccountNotFound")
                    || error_str.contains("not found")
                    || error_str.contains("NotFound"),
                "Expected account not found error, got: {}",
                error_str
            );
        }
        Ok(_) => {
            println!(
                "  ⚠️  Claim succeeded but let's check if tokens were actually transferred..."
            );
            // The claim may succeed because the epoch_claim_record_provider is optional,
            // but it should not have transferred any tokens because the PDA doesn't match
        }
    }

    // Verify no tokens were transferred
    let balance_after = get_token_balance(&mut ctx.banks_client, &provider_ata).await;
    let pool_balance = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;

    println!("\n[Step 8] Token balance verification");
    println!("  Provider balance before: {}", balance_before);
    println!("  Provider balance after:  {}", balance_after);
    println!(
        "  Tokens transferred:      {}",
        balance_after - balance_before
    );
    println!("  Pool balance after:      {}", pool_balance);

    assert_eq!(
        balance_after, balance_before,
        "No tokens should have been transferred since claim failed or PDA mismatch prevented provider rewards"
    );

    assert_eq!(
        pool_balance, TOTAL_REWARD_AMOUNT,
        "Pool should still have all tokens since provider couldn't claim"
    );

    println!("\n=== TEST PASSED ✅ (Bug Demonstrated) ===");
    println!("Conclusion: Provider epoch emissions flow HAS THE AUDIT-31 BUG");
    println!("  - register_provider creates EpochClaimRecord with coordinator_PDA");
    println!("  - claim_crunch_emissions looks for EpochClaimRecord with coordinator_wallet");
    println!(
        "  - PDAs DON'T match: {} != {}",
        buggy_epoch_claim_record_pda, expected_epoch_claim_record_pda
    );
    println!("  - Result: Provider rewards are not claimable!");
    println!("\nBug Impact:");
    println!("  Providers registered via register_provider CANNOT claim their epoch emissions");
    println!("  The EpochClaimRecord exists but at the wrong PDA address");
    println!("\nFix Required:");
    println!("  Change register_provider.rs line 34 from:");
    println!("    seeds = [..., coordinator.key(), ...]  // Uses Coordinator PDA");
    println!("  To:");
    println!("    seeds = [..., payer.key(), ...]  // Uses coordinator wallet");
    println!("  This makes it consistent with claim_crunch_emissions expectations\n");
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

async fn force_epoch(ctx: &mut TestContext, target_epoch: u64) {
    let mut clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let seconds = (target_epoch * EPOCH_DURATION) as i64;
    clock.epoch = target_epoch;
    clock.slot = target_epoch;
    clock.unix_timestamp = seconds;
    clock.epoch_start_timestamp = seconds;
    ctx.program_context.set_sysvar(&clock);
}
