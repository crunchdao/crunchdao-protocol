use {
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    coordinator_pool::state::{
        coordinator_pool::CoordinatorPoolData, delegation_record::DelegationRecord,
    },
    integration_tests::{
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, advance_epoch, create_slash_event,
            initialise_seasons, slash,
        },
        setup::{setup, SetupProps},
        staking_helpers::instructions::create_stake_account,
        utils::{
            clock::advance_epochs,
            helpers::{fetch_account_data, fetch_zero_copy_account, submit_transaction},
            token::{get_token_balance, mint_to},
        },
    },
    solana_sdk::{instruction::Instruction, pubkey::Pubkey, signer::Signer, system_program},
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
};

#[tokio::test]
async fn test_slash_validates_actual_amounts() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Add coordinator to the pool
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Create stake account for the coordinator
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    // Fund the coordinator's deposit account
    let coordinator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let delegation_amount = 1_000_000u64; // 1 CRNCH
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &coordinator_deposit,
        delegation_amount,
    )
    .await;

    // Delegate to the coordinator pool
    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        delegation_amount,
    )
    .await
    .unwrap();

    // Derive stake account and positions
    let stake_account_pubkey = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
        ],
        &staking::ID,
    )
    .0;

    let stake_positions = Pubkey::create_with_seed(
        &ctx.coordinator.pubkey(),
        STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .unwrap();

    // Advance 2 epochs so position becomes LOCKED (not LOCKING)
    // Epoch 0: Position created (LOCKING)
    // Epoch 1: Position is LOCKED
    // Epoch 2: Position is still LOCKED, and prev_state at epoch 1 was LOCKED
    advance_epochs(&mut ctx, 2).await;

    // Initialize seasons and advance pool epoch to sync
    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .ok();

    advance_epoch(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.slash_custody,
    )
    .await
    .unwrap();

    // Call claim to initialize DelegationRecord
    let delegation_record = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::DELEGATION_RECORD.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            stake_account_pubkey.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let claim_accounts = coordinator_pool::accounts::Claim {
        payer: ctx.payer.pubkey(),
        stake_positions,
        coordinator_pool_data: ctx.pool_data_pubkey,
        pool_config: ctx.pool_config_pubkey,
        pool_reward_custody: ctx.slash_custody,
        stake_account_custody: coordinator_deposit,
        coordinator: ctx.coordinator.pubkey(),
        stake_account: stake_account_pubkey,
        delegation_record,
        token_program: spl_token::ID,
        system_program: system_program::ID,
    };

    let claim_ix = Instruction {
        program_id: coordinator_pool::ID,
        accounts: claim_accounts.to_account_metas(None),
        data: coordinator_pool::instruction::Claim {}.data(),
    };

    submit_transaction(
        &mut ctx.banks_client,
        &[claim_ix],
        &ctx.payer.pubkey(),
        &[&ctx.payer],
        "Init delegation record via claim",
    )
    .await
    .unwrap();

    println!("Claim executed - delegation record initialized");

    // Get token balances before slash
    let coordinator_deposit_before =
        get_token_balance(&mut ctx.banks_client, &coordinator_deposit).await;
    let slash_custody_before = get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;

    println!(
        "Coordinator deposit before slash: {}",
        coordinator_deposit_before
    );
    println!("Slash custody balance before: {}", slash_custody_before);

    // Create slash event with 50% slash ratio
    let slash_ratio = 500_000u64; // 50%
    let index = 0u64;

    create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        index,
        slash_ratio,
    )
    .await
    .unwrap();

    println!("Slash event created with ratio: {}", slash_ratio);

    // Execute slash
    slash(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        &ctx.coordinator.pubkey(),
        &ctx.slash_custody,
        index,
    )
    .await
    .unwrap();

    println!("Slash executed successfully!");

    // Get token balances after slash
    let coordinator_deposit_after =
        get_token_balance(&mut ctx.banks_client, &coordinator_deposit).await;
    let slash_custody_after = get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;

    println!(
        "Coordinator deposit after slash: {}",
        coordinator_deposit_after
    );
    println!("Slash custody balance after: {}", slash_custody_after);

    // Calculate expected amounts
    let expected_slashed_amount =
        (coordinator_deposit_before as u128 * slash_ratio as u128 / 1_000_000) as u64;
    let expected_remaining_deposit = coordinator_deposit_before - expected_slashed_amount;

    println!("Expected slashed: {}", expected_slashed_amount);
    println!("Expected remaining deposit: {}", expected_remaining_deposit);

    // Validate tokens were removed from coordinator deposit
    assert_eq!(
        coordinator_deposit_after, expected_remaining_deposit,
        "Coordinator deposit should be reduced by slash amount"
    );

    // Validate tokens were transferred to slash custody
    assert_eq!(
        slash_custody_after,
        slash_custody_before + expected_slashed_amount,
        "Slashed tokens should be transferred to slash custody"
    );

    // Validate delegation record was updated
    let delegation_record_pda = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::DELEGATION_RECORD.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            stake_account_pubkey.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let delegation_record: DelegationRecord =
        fetch_account_data(&mut ctx.banks_client, &delegation_record_pda).await;

    assert_eq!(
        delegation_record.next_slash_event_index, 1,
        "next_slash_event_index should be incremented"
    );

    // Validate pool data num_slash_events was updated
    let pool_data_after = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Verify slash event was recorded in pool data
    assert_eq!(
        pool_data_after.num_slash_events[0], 1,
        "num_slash_events should be incremented"
    );

    println!("✓ All slash amount validations passed!");
    println!(
        "  - {} tokens slashed from coordinator deposit",
        expected_slashed_amount
    );
    println!(
        "  - {} tokens transferred to slash custody",
        expected_slashed_amount
    );
    println!("  - Delegation record next_slash_event_index incremented to 1");
    println!("  - Pool data num_slash_events incremented to 1");
}
