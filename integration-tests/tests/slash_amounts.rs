use {
    coordinator_pool::state::{
        coordinator_pool::CoordinatorPoolData, delegation_record::DelegationRecord,
    },
    integration_tests::{
        coordinator_pool::{
            claim_instruction::claim,
            instructions::{
                add_coordinator_to_pool, add_delegation, advance_epoch, create_slash_event,
                initialise_seasons, slash,
            },
        },
        setup::{setup, SetupProps},
        staking_helpers::instructions::create_stake_account,
        utils::{
            clock::advance_epochs,
            helpers::{fetch_account_data, fetch_zero_copy_account},
            token::{get_token_balance, mint_to},
        },
    },
    solana_sdk::{pubkey::Pubkey, signer::Signer},
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED},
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
    claim(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.slash_custody,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    println!("Claim executed - delegation record initialized");

    // Derive stake account for later validation
    let stake_account_pubkey = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
        ],
        &staking::ID,
    )
    .0;

    // Get token balances and pool state before slash
    let coordinator_deposit_before =
        get_token_balance(&mut ctx.banks_client, &coordinator_deposit).await;
    let slash_custody_before = get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;

    let pool_data_before = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    let self_del_state_before = pool_data_before.self_del_state[0];

    println!(
        "Coordinator deposit before slash: {}",
        coordinator_deposit_before
    );
    println!("Slash custody balance before: {}", slash_custody_before);
    println!(
        "self_del_state.total_delegation before: {}",
        self_del_state_before.total_delegation
    );
    println!(
        "self_del_state.delta_delegation before: {}",
        self_del_state_before.delta_delegation
    );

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

    // Validate self_del_state was updated correctly
    let self_del_state_after = pool_data_after.self_del_state[0];

    assert_eq!(
        self_del_state_after.total_delegation,
        self_del_state_before.total_delegation - expected_slashed_amount,
        "self_del_state.total_delegation should be reduced by slashed amount"
    );

    // Note: delta_delegation is only reduced for PREUNLOCKING positions
    // This test uses LOCKED positions, so delta_delegation should remain unchanged
    assert_eq!(
        self_del_state_after.delta_delegation, self_del_state_before.delta_delegation,
        "self_del_state.delta_delegation should not change for LOCKED positions"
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
    println!(
        "  - self_del_state.total_delegation reduced by {}",
        expected_slashed_amount
    );
    println!("  - self_del_state.delta_delegation unchanged (LOCKED positions)");
}
