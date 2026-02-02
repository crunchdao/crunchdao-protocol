///! Cruncher Epoch Emissions Test - Tests EpochClaimRecord created by map_address_to_index
///!
///! This test demonstrates that the CRUNCHER flow is CORRECT:
///! 1. map_address_to_index creates EpochClaimRecord with seeds: [EPOCH_CLAIM_RECORD, coordinator_wallet, cruncher_wallet]
///! 2. claim_crunch_emissions expects seeds: [EPOCH_CLAIM_RECORD, coordinator.key(), payer.key()]
///! 3. When we pass coordinator_wallet as the coordinator UncheckedAccount, PDAs match!
///!
///! Expected: This test should PASS ✅
///!
///! Note: This is different from claim_record_cruncher_full_lifecycle_test.rs which tests
///! CheckpointClaimRecord (checkpoint-based rewards). This tests EpochClaimRecord (epoch-based emissions).
use {
    coordinator_pool::{
        constants::MAX_EVENTS,
        state::{
            coordinator_pool::CoordinatorPoolData,
            event::{CruncherRewardClaim, Event},
        },
    },
    integration_tests::{
        coordinator_helpers::{instructions::approve_coordinator, pda::crunch_pda},
        coordinator_pool::{
            crunch_helper::started_crunch_account_data,
            instructions::{
                add_coordinator_to_pool, claim_cruncher_emissions, map_address_to_index,
            },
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
    shared::checkpoint::CheckpointClaimRecord,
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
const CRUNCHER_INDEX: u32 = 0;
const REWARD_AMOUNT: u64 = 5_000_000;
const TOTAL_REWARD_AMOUNT: u64 = REWARD_AMOUNT * 2;

#[tokio::test]
async fn test_cruncher_epoch_emissions_claim_succeeds() {
    println!("\n=== CRUNCHER EPOCH EMISSIONS TEST ===\n");
    println!("Testing: Cruncher claiming epoch-based emissions via EpochClaimRecord");
    println!("Expected: PASS ✅ (PDA derivation is consistent)\n");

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
    println!("  Coordinator wallet: {}", coordinator_wallet);
    println!("  Cruncher wallet: {}", cruncher_wallet);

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

    // Inject stake for coordinator to make them "active"
    // (required by the CoordinatorNotActive check in map_address_to_index)
    inject_coordinator_stake(&mut ctx, &coordinator_wallet, 200_000_000, 200_000_000).await;

    // Fund cruncher for transaction fees
    fund_signer(&mut ctx, &cruncher_wallet, 10_000_000);

    // Create crunch account (needed for map_address_to_index validation)
    println!("\n[Step 3] Creating mock crunch and checkpoint claim record");
    let (coordinator_pda, _) = shared_pda::coordinator_pda(&coordinator_wallet);
    let crunch_name = "test_crunch";
    let crunch_pubkey = crunch_pda(crunch_name);
    create_crunch_account(&mut ctx, &coordinator_pda, &crunch_pubkey).await;

    let claim_record_pda =
        create_checkpoint_claim_record(&mut ctx, &crunch_pubkey, &cruncher_wallet, CRUNCHER_INDEX)
            .await;
    println!("  Crunch PDA: {}", crunch_pubkey);
    println!("  CheckpointClaimRecord PDA: {}", claim_record_pda);

    // Call map_address_to_index - creates EpochClaimRecord
    println!("\n[Step 4] Calling map_address_to_index");
    let (epoch_claim_record_pda, _) =
        pool_pda::epoch_claim_record_cruncher_pda(&coordinator_wallet, &cruncher_wallet);
    println!(
        "  Will create EpochClaimRecord at: {}",
        epoch_claim_record_pda
    );
    println!("  Seeds: [\"epoch_claim_record\", coordinator_wallet, cruncher_wallet]");
    println!(
        "       = [\"epoch_claim_record\", {}, {}]",
        coordinator_wallet, cruncher_wallet
    );

    map_address_to_index(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &cruncher_wallet,
        &crunch_pubkey,
        &claim_record_pda,
        &ctx.pool_config_pubkey,
        &ctx.pool_data.pubkey(),
        &ctx.address_index_map.pubkey(),
    )
    .await
    .expect("map_address_to_index should succeed");

    println!("  ✓ EpochClaimRecord created successfully");

    // Get coordinator index
    let coordinator_index = find_coordinator_index(&mut ctx, &coordinator_wallet).await;

    // Inject epoch-based rewards into CoordinatorPoolData
    println!("\n[Step 5] Injecting epoch rewards into pool");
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

    // Create cruncher's token account
    let cruncher_ata = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &cruncher_wallet,
        &mint_pubkey,
    )
    .await;

    let balance_before = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;

    // Force epoch forward
    set_epoch(&mut ctx, LAST_UPDATED_EPOCH).await;

    // Claim emissions
    println!("\n[Step 6] Claiming epoch emissions");
    println!("  Passing coordinator_wallet as coordinator UncheckedAccount");
    println!("  claim_crunch_emissions will derive:");
    println!("    [\"epoch_claim_record\", coordinator.key(), payer.key()]");
    println!(
        "  = [\"epoch_claim_record\", {}, {}]",
        coordinator_wallet, cruncher_wallet
    );
    println!("  ✓ This MATCHES the PDA created in Step 4!");

    let (provider_claim_record, _) =
        pool_pda::epoch_claim_record_provider_pda(&coordinator_wallet, &cruncher_wallet);
    let (address_index_map_item, _) = pool_pda::address_index_map_item_pda(&cruncher_wallet);

    claim_cruncher_emissions(
        &mut ctx.banks_client,
        &cruncher,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &cruncher_ata,
        &coordinator_wallet, // ← Passing wallet (not PDA)
        &epoch_claim_record_pda,
        &provider_claim_record,
        Some(address_index_map_item),
    )
    .await
    .expect("Claim should succeed!");

    println!("  ✓ SUCCESS: Emissions claimed");

    // Verify balances
    println!("\n[Step 7] Verifying results");
    let balance_after = get_token_balance(&mut ctx.banks_client, &cruncher_ata).await;
    let pool_balance = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;

    println!("  Cruncher balance before: {}", balance_before);
    println!("  Cruncher balance after:  {}", balance_after);
    println!(
        "  Tokens transferred:      {}",
        balance_after - balance_before
    );
    println!("  Pool balance after:      {}", pool_balance);

    assert_eq!(
        balance_after - balance_before,
        TOTAL_REWARD_AMOUNT,
        "Cruncher should receive all rewards"
    );
    assert_eq!(pool_balance, 0, "Pool should be empty after claim");

    println!("\n=== TEST PASSED ✅ ===");
    println!("Conclusion: Cruncher epoch emissions flow is CORRECT");
    println!("  - map_address_to_index creates with coordinator_wallet");
    println!("  - claim_crunch_emissions expects coordinator_wallet");
    println!("  - PDAs match when wallet is passed consistently\n");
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

async fn create_checkpoint_claim_record(
    ctx: &mut TestContext,
    crunch: &Pubkey,
    cruncher_wallet: &Pubkey,
    cruncher_index: u32,
) -> Pubkey {
    use anchor_lang::{AnchorSerialize, Discriminator};

    let (cruncher_pda, _) = shared_pda::cruncher_pda(cruncher_wallet);

    let (claim_record_pda, bump) = shared_pda::checkpoint_claim_record_pda(crunch, &cruncher_pda);

    let record = CheckpointClaimRecord {
        crunch: *crunch,
        cruncher_index: cruncher_index
            .try_into()
            .expect("cruncher_index should fit in u16"),
        checkpoint_index: 0,
        bump,
    };

    let mut data = Vec::new();
    data.extend_from_slice(&shared::checkpoint::CheckpointClaimRecord::DISCRIMINATOR);
    record.serialize(&mut data).unwrap();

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

        if pool_data.events[event_slot].epoch == 0 {
            pool_data.events[event_slot] = Event::default();
        }

        let event = &mut pool_data.events[event_slot];
        event.epoch = reward_epoch;

        let event_data = &mut event.event_data[coordinator_index];

        event_data.crunch_rewards.crunchers[cruncher_index as usize] = CruncherRewardClaim {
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

async fn inject_coordinator_stake(
    ctx: &mut TestContext,
    coordinator: &Pubkey,
    delegated_stake: u64,
    self_stake: u64,
) {
    let coordinator_index = find_coordinator_index(ctx, coordinator).await;
    mutate_pool_data(ctx, |pool_data| {
        pool_data.del_state[coordinator_index].total_delegation = delegated_stake;
        pool_data.self_del_state[coordinator_index].total_delegation = self_stake;
    })
    .await;
}
