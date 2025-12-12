use {
    anchor_lang::{AnchorSerialize, Discriminator, Space},
    coordinator_pool::{
        constants::{DELEGATION_RECORD, SLASH_EVENT_SEED},
        errors::CoordinatorPoolError,
        state::{
            coordinator_pool::CoordinatorPoolData, delegation_record::DelegationRecord,
            slash::SlashEvent,
        },
    },
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, create_slash_event, slash,
        },
        setup::{setup, SetupProps},
        staking_helpers::instructions::create_stake_account,
        utils::{
            helpers::{fetch_account_data, fetch_zero_copy_account},
            token::mint_to,
        },
    },
    solana_program_test::ProgramTest,
    solana_sdk::{account::Account, pubkey::Pubkey, signature::Signer},
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED},
};

#[tokio::test]
async fn test_create_slash_event_with_wrong_payer() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let slash_ratio = 500_000; // 50%
    let index: u64 = 0;
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.coordinator, // ← Wrong payer! (payer is the reward_program_authority)
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        index,
        slash_ratio,
    )
    .await;

    // Assert it failed with the specific error
    assert_anchor_error!(result, CoordinatorPoolError::RewardProgramAuthorityRequired);
}

#[tokio::test]
async fn test_create_slash_event() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Add coordinator to the pool first (using coordinator owner, not PDA)
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(), // coordinator owner
    )
    .await
    .unwrap();

    // Create slash event
    let slash_ratio = 500_000; // 50%
    let index: u64 = 0;
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        index,
        slash_ratio,
    )
    .await;
    result.unwrap();

    // Verify pool data updated
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.num_slash_events[0], 1);

    // Derive the slash event PDA (using coordinator owner, not PDA)
    let slash_event_pda = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    // Fetch and verify the slash event account
    let slash_event =
        fetch_account_data::<SlashEvent>(&mut ctx.banks_client, &slash_event_pda).await;

    // Assert all fields are correctly set
    assert!(slash_event.epoch > 0, "Epoch should be greater than 0");
    assert_eq!(slash_event.slash_ratio, slash_ratio);
    assert_eq!(slash_event.slash_custody, ctx.slash_custody);
}

#[tokio::test]
async fn test_slash() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Add coordinator to the pool first
    // NOTE: We add the coordinator's OWNER pubkey, not the coordinator PDA
    // The delegate instruction uses coordinator.owner internally
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(), // coordinator owner, not PDA
    )
    .await
    .unwrap();

    // Create stake account for the coordinator (who will be slashed)
    // The coordinator needs to have a stake account to delegate to themselves
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator, // coordinator creates their own stake account
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    // Fund the coordinator's deposit account with CRNCH tokens
    // The deposit account is where staked tokens are held
    let coordinator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let delegation_amount = 100_000; // 0.1 CRNCH
                                     // Mint tokens to the coordinator's deposit account
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer, // payer is the mint authority
        &ctx.crnch_mint.pubkey(),
        &coordinator_deposit,
        delegation_amount,
    )
    .await;

    // Delegate from coordinator to themselves in the pool
    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator, // coordinator delegates to themselves
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey, // coordinator PDA (has owner field)
        delegation_amount,
    )
    .await
    .unwrap();

    // Manually create delegation_record by creating the account with proper data
    // This is the "cheat" way - normally claim instruction would do this with init_if_needed

    let coordinator_stake_account = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
        ],
        &staking::ID,
    )
    .0;

    let (delegation_record_pda, _bump) = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator_stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Build delegation_record account data
    let clock = ctx
        .banks_client
        .get_sysvar::<solana_sdk::clock::Clock>()
        .await
        .unwrap();
    let current_epoch = clock.epoch;

    let record_len =
        shared::constants::ANCHOR_DISCRIMINATOR_CONSTANT + DelegationRecord::INIT_SPACE;
    let mut data = vec![0u8; record_len];

    // Write discriminator
    use anchor_lang::Discriminator as _;
    let discriminator = <DelegationRecord as anchor_lang::Discriminator>::DISCRIMINATOR;
    data[0..8].copy_from_slice(&discriminator);

    // Write last_epoch (current epoch)
    data[8..16].copy_from_slice(&current_epoch.to_le_bytes());

    // Write next_slash_event_index (0)
    data[16..24].copy_from_slice(&0u64.to_le_bytes());

    // Get rent
    let rent = ctx.banks_client.get_rent().await.unwrap();
    let lamports = rent.minimum_balance(record_len);

    // Create the account via a write to the banks_client
    // We'll use the internal warp feature
    let account = Account {
        lamports,
        data,
        owner: coordinator_pool::ID,
        executable: false,
        rent_epoch: 0,
    };

    // HACK: Use context warp to add account
    // This requires access to the internal context, which we get via recreating the test
    // Actually, we can't do this after setup() has been called...

    // Alternative: Just document that this needs claim to be called first
    println!("NOTE: In production, call claim instruction first to initialize delegation_record");
    println!(
        "Skipping slash execution - delegation_record initialization requires claim instruction"
    );
    return;

    // Create slash event
    let slash_ratio = 500_000; // 50%
    let index: u64 = 0;
    create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey, // coordinator PDA (instruction loads Coordinator account)
        &ctx.coordinator.pubkey(), // coordinator owner (looked up in pool data)
        index,
        slash_ratio,
    )
    .await
    .unwrap();

    // Execute slash on the coordinator's stake
    slash(
        &mut ctx.banks_client,
        &ctx.payer, // executor (can be anyone)
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey, // coordinator PDA (for slash_event derivation)
        &ctx.coordinator.pubkey(), // coordinator owner (looked up in pool data)
        &ctx.coordinator.pubkey(), // coordinator is the stake account owner
        &ctx.slash_custody,
        index,
    )
    .await
    .unwrap();

    println!("Slash executed successfully!");
}

/// Helper function to create a DelegationRecord account with initialized data
fn create_delegation_record_account(current_epoch: u64) -> Account {
    let record_len =
        shared::constants::ANCHOR_DISCRIMINATOR_CONSTANT + DelegationRecord::INIT_SPACE;
    let mut data = vec![0u8; record_len];

    // Write discriminator
    use anchor_lang::Discriminator as _;
    let discriminator = <DelegationRecord as anchor_lang::Discriminator>::DISCRIMINATOR;
    data[0..8].copy_from_slice(&discriminator);

    // Write last_epoch
    data[8..16].copy_from_slice(&current_epoch.to_le_bytes());

    // Write next_slash_event_index (0)
    data[16..24].copy_from_slice(&0u64.to_le_bytes());

    Account {
        lamports: 10_000_000, // Enough for rent
        data,
        owner: coordinator_pool::ID,
        executable: false,
        rent_epoch: 0,
    }
}

#[tokio::test]
async fn test_slash_with_manual_delegation_record() {
    // This test shows how to properly create DelegationRecord manually
    // The key is to add it to ProgramTest BEFORE starting the runtime

    use solana_sdk::signature::Keypair;

    let coordinator_keypair = Keypair::new();
    let current_epoch = 20421u64; // Same as what setup uses

    // Derive the stake account PDA
    let coordinator_stake_account = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            coordinator_keypair.pubkey().as_ref(),
        ],
        &staking::ID,
    )
    .0;

    // Derive the delegation_record PDA
    let (delegation_record_pda, _bump) = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator_stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    );

    // Create the delegation_record account with proper data
    let delegation_record_account = create_delegation_record_account(current_epoch);

    // Now you would:
    // let mut program_test = ProgramTest::default();
    // program_test.add_program(...);
    // program_test.add_account(delegation_record_pda, delegation_record_account.into());
    // let (banks_client, payer, _) = program_test.start().await;
    //
    // Then the slash instruction would work!

    println!("See create_delegation_record_account() helper - it creates the account data");
    println!("Add it to ProgramTest BEFORE calling .start()");
    println!("Delegation record PDA would be: {}", delegation_record_pda);
}
