///! Full lifecycle integration test for cruncher flow with map_address_to_index
///!
///! This test executes the COMPLETE cruncher lifecycle:
///! 1. Create mock crunch and checkpoint claim record
///! 2. Call map_address_to_index instruction (creates EpochClaimRecord)
///! 3. Inject rewards into pool
///! 4. Call claim_crunch_emissions instruction
///! 5. Verify successful claim
///!
///! Expected: This test should PASS because PR #367 fixed the PDA derivation
///! to use coordinator_wallet consistently in both instructions.
use {
    anchor_lang::{AccountSerialize, AnchorSerialize},
    coordinator_pool::{
        constants::{
            ADDRESS_INDEX_MAP_ITEM_SEED, EPOCH_CLAIM_RECORD, EPOCH_CLAIM_RECORD_PROVIDER,
            MAX_EVENTS,
        },
        state::{
            coordinator_pool::CoordinatorPoolData,
            event::{CoordinatorEventData, CruncherRewardClaim, Event},
        },
        utils::clock::EPOCH_DURATION,
    },
    integration_tests::{
        coordinator_helpers::instructions::{approve_coordinator, crunch_pda},
        coordinator_pool::{
            crunch_helper::started_crunch_account_data,
            instructions::{
                add_coordinator_to_pool, claim_cruncher_emissions, map_address_to_index,
            },
        },
        setup::{setup, SetupProps, TestContext},
        utils::{
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, get_token_balance, mint_to},
        },
    },
    shared::{
        checkpoint::CheckpointClaimRecord,
        constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT},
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
const CRUNCHER_INDEX: u32 = 0;
const REWARD_AMOUNT: u64 = 5_000_000;
const TOTAL_REWARD_AMOUNT: u64 = REWARD_AMOUNT * 2;

#[tokio::test]
async fn test_cruncher_full_lifecycle_with_map_address_to_index() {
    println!("\n=== CRUNCHER FULL LIFECYCLE TEST ===\n");
    println!("This test executes map_address_to_index then claims emissions");
    println!("Expected: PASS (PDA derivation is consistent after PR #367)\n");

    // Setup
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let cruncher = Keypair::new();
    let cruncher_wallet = cruncher.pubkey();
    let coordinator_wallet = ctx.coordinator.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    println!("[Step 1] Test Setup");
    println!("  Coordinator: {}", coordinator_wallet);
    println!("  Cruncher: {}", cruncher_wallet);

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
    println!("\n[Step 2.5] Approving coordinator");
    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &coordinator_wallet)
        .await
        .unwrap();

    // Fund cruncher for transaction fees
    fund_signer(&mut ctx, &cruncher_wallet, 10_000_000);

    // Create crunch account
    println!("\n[Step 3] Creating crunch and checkpoint claim record");

    // Derive coordinator PDA (crunch stores PDA, not wallet!)
    let (coordinator_pda, _) = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator_wallet.as_ref(),
        ],
        &shared::ID,
    );

    // Derive crunch PDA from name (not a random keypair!)
    let crunch_name = "test_crunch";
    let crunch_pubkey = crunch_pda(crunch_name);
    create_crunch_account(&mut ctx, &coordinator_pda, &crunch_pubkey).await;
    println!("  Crunch created: {}", crunch_pubkey);

    // Create checkpoint claim record
    let claim_record_pda =
        create_checkpoint_claim_record(&mut ctx, &crunch_pubkey, &cruncher_wallet, CRUNCHER_INDEX)
            .await;
    println!("  CheckpointClaimRecord created: {}", claim_record_pda);

    // Call map_address_to_index
    println!("\n[Step 4] Calling map_address_to_index instruction");
    let (epoch_claim_record_pda, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD.as_bytes(),
            coordinator_wallet.as_ref(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );
    println!(
        "  Will create EpochClaimRecord at: {}",
        epoch_claim_record_pda
    );
    println!("  Seeds: [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]");

    map_address_to_index(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &cruncher_wallet,
        &crunch_pubkey,
        &claim_record_pda,
        &ctx.pool_config_pubkey,
        &ctx.address_index_map.pubkey(),
    )
    .await
    .expect("map_address_to_index should succeed");

    println!("  SUCCESS: EpochClaimRecord and AddressIndexMapItem created");

    // Verify the record was created
    let _record_account = ctx
        .banks_client
        .get_account(epoch_claim_record_pda)
        .await
        .unwrap()
        .expect("EpochClaimRecord should exist");
    println!("  Verified: EpochClaimRecord account exists");

    // Get coordinator index
    let coordinator_index = find_coordinator_index(&mut ctx, &coordinator_wallet).await;

    // Inject rewards
    println!("\n[Step 5] Injecting cruncher rewards into pool");
    inject_cruncher_reward(
        &mut ctx,
        coordinator_index,
        REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        CRUNCHER_INDEX,
        REWARD_AMOUNT,
    )
    .await;
    inject_cruncher_reward(
        &mut ctx,
        coordinator_index,
        SECOND_REWARD_EPOCH,
        LAST_UPDATED_EPOCH,
        NUM_EVENTS,
        CRUNCHER_INDEX,
        REWARD_AMOUNT,
    )
    .await;
    println!(
        "  Injected {} CRNCH rewards for epoch {}",
        REWARD_AMOUNT, REWARD_EPOCH
    );
    println!(
        "  Injected {} CRNCH rewards for epoch {}",
        REWARD_AMOUNT, SECOND_REWARD_EPOCH
    );

    // Mint tokens to pool reward custody
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        TOTAL_REWARD_AMOUNT,
    )
    .await;

    // Create cruncher's token account
    let cruncher_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &cruncher_wallet,
        &mint_pubkey,
    )
    .await;

    let balance_before = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    println!("  Cruncher balance before: {}", balance_before);

    // Force epoch forward
    force_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;

    // Claim emissions
    println!("\n[Step 6] Claiming emissions");
    println!("  Coordinator passed to claim: {}", coordinator_wallet);
    println!("  claim_crunch_emissions will derive:");
    println!("    [EPOCH_CLAIM_RECORD, coordinator.key(), payer.key()]");
    println!(
        "    = [EPOCH_CLAIM_RECORD, {}, {}]",
        coordinator_wallet, cruncher_wallet
    );
    println!("  This MATCHES the PDA created in Step 4!");

    let (provider_claim_record, _) = Pubkey::find_program_address(
        &[
            EPOCH_CLAIM_RECORD_PROVIDER.as_bytes(),
            coordinator_wallet.as_ref(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    let (address_index_map_item, _) = Pubkey::find_program_address(
        &[
            ADDRESS_INDEX_MAP_ITEM_SEED.as_bytes(),
            cruncher_wallet.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    claim_cruncher_emissions(
        &mut ctx.banks_client,
        &cruncher,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &cruncher_ata,
        &coordinator_wallet,
        &epoch_claim_record_pda,
        &provider_claim_record,
        Some(address_index_map_item),
    )
    .await
    .expect("Claim should succeed!");

    println!("  SUCCESS: Emissions claimed");

    // Verify balances
    println!("\n[Step 7] Verifying claim results");
    let balance_after = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    let pool_balance = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;

    println!("  Cruncher balance after: {}", balance_after);
    println!("  Pool balance after: {}", pool_balance);
    println!("  Tokens transferred: {}", balance_after - balance_before);

    assert_eq!(
        balance_after - balance_before,
        TOTAL_REWARD_AMOUNT,
        "Cruncher should receive all rewards"
    );
    assert_eq!(pool_balance, 0, "Pool should be empty after claim");

    println!("\n=== TEST PASSED ===");
    println!("Cruncher lifecycle works correctly!");
    println!("Reason: Both map_address_to_index and claim_crunch_emissions");
    println!("        use coordinator_wallet for PDA derivation");
}

//
// Helper functions (reused from claim_cruncher_emissions.rs)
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

async fn create_checkpoint_claim_record(
    ctx: &mut TestContext,
    crunch: &Pubkey,
    cruncher_wallet: &Pubkey,
    cruncher_index: u32,
) -> Pubkey {
    use anchor_lang::Discriminator;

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

    let record = CheckpointClaimRecord {
        cruncher_index: cruncher_index as u16,
        crunch: *crunch,
        checkpoint_index: 0,
        bump,
    };

    // Serialize using Anchor serialization (discriminator + data)
    let mut data = Vec::new();
    data.extend_from_slice(&CheckpointClaimRecord::DISCRIMINATOR); // 8 bytes discriminator
    record.serialize(&mut data).unwrap(); // Serialize the data WITHOUT discriminator

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&claim_record_pda, &AccountSharedData::from(account));

    claim_record_pda
}

async fn inject_cruncher_reward(
    ctx: &mut TestContext,
    coordinator_index: usize,
    reward_epoch: u64,
    last_updated_epoch: u64,
    num_events: u64,
    cruncher_index: u32,
    reward_amount: u64,
) {
    mutate_pool_data(ctx, |pool_data| {
        pool_data.last_updated_epoch = last_updated_epoch;
        let current_num_events = pool_data.num_events.max(num_events);
        pool_data.num_events = current_num_events;

        let event_slot = reward_event_index(current_num_events, reward_epoch, last_updated_epoch);
        pool_data.num_events = pool_data.num_events.max(event_slot as u64 + 1);
        pool_data.events[event_slot] = Event::default();
        let event = &mut pool_data.events[event_slot];
        event.epoch = reward_epoch;

        let event_data = &mut event.event_data[coordinator_index];
        *event_data = CoordinatorEventData::default();
        event_data.crunch_rewards.crunchers[0] = CruncherRewardClaim {
            amount: reward_amount,
            cruncher: cruncher_index,
            claimed: 0,
            _padding2: [0; 3],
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
    ctx.program_context.set_sysvar(&clock);
}
