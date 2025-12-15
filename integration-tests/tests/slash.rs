use {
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
        coordinator_pool::{
            claim_instruction::claim,
            instructions::{
                add_coordinator_to_pool, advance_epoch, create_slash_event, initialise_seasons,
                slash,
            },
        },
        setup::{setup, SetupProps},
        staking_helpers::positions::setup_stake_position,
        utils::{
            clock::advance_epochs,
            helpers::{fetch_account_data, fetch_zero_copy_account},
            token::get_token_balance,
        },
    },
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    std::convert::TryFrom,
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
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.coordinator, // ← Wrong payer! (payer is the reward_program_authority)
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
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
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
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

    assert!(
        pool_data.slash_epoch[0] > 0,
        "slash epoch should be recorded once event is created"
    );

    // Derive the slash event PDA (using coordinator owner, not PDA)
    let slash_event_pda = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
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
    assert_eq!(
        slash_event.epoch, pool_data.slash_epoch[0],
        "slash epoch should match event epoch"
    );
}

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

    // Setup coordinator self-stake and external delegator stake
    let coordinator_amount = 1_000_000u64; // 1 CRNCH
    let delegate_amount = 2_000_000u64; // 2 CRNCH

    let coordinator_staker = clone_keypair(&ctx.coordinator);
    let delegate_staker = clone_keypair(&ctx.coordinator_2);

    let coordinator_position =
        setup_stake_position(&mut ctx, &coordinator_staker, coordinator_amount).await;
    let delegate_position = setup_stake_position(&mut ctx, &delegate_staker, delegate_amount).await;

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
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Call claim to initialize DelegationRecords for both coordinator and delegator
    claim(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &ctx.coordinator.pubkey(),
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    claim(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &ctx.coordinator.pubkey(),
        &ctx.coordinator_2.pubkey(),
    )
    .await
    .unwrap();

    // Get token balances and pool state before slash
    let coordinator_deposit_before =
        get_token_balance(&mut ctx.banks_client, &coordinator_position.deposit).await;
    let delegate_deposit_before =
        get_token_balance(&mut ctx.banks_client, &delegate_position.deposit).await;
    let slash_custody_before = get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;

    let pool_data_before = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    let self_del_state_before = pool_data_before.self_del_state[0];
    let del_state_before = pool_data_before.del_state[0];

    // Create slash event with 50% slash ratio
    let slash_ratio = 500_000u64; // 50%

    create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        slash_ratio,
    )
    .await
    .unwrap();

    // Execute slash for coordinator self-delegation
    slash(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
        &ctx.coordinator.pubkey(),
        &ctx.slash_custody,
    )
    .await
    .unwrap();

    // Execute slash for an external delegator
    slash(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
        &ctx.coordinator_2.pubkey(),
        &ctx.slash_custody,
    )
    .await
    .unwrap();

    // Get token balances after slash
    let coordinator_deposit_after =
        get_token_balance(&mut ctx.banks_client, &coordinator_position.deposit).await;
    let delegate_deposit_after =
        get_token_balance(&mut ctx.banks_client, &delegate_position.deposit).await;
    let slash_custody_after = get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;

    // Calculate expected amounts
    let expected_coordinator_slashed = coordinator_deposit_before;
    let expected_delegate_slashed =
        (delegate_deposit_before as u128 * slash_ratio as u128 / 1_000_000) as u64;
    let expected_total_slashed = expected_coordinator_slashed + expected_delegate_slashed;

    assert_eq!(
        coordinator_deposit_after,
        coordinator_deposit_before - expected_coordinator_slashed,
        "Coordinator deposit should be reduced by slash amount"
    );

    assert_eq!(
        delegate_deposit_after,
        delegate_deposit_before - expected_delegate_slashed,
        "Delegate deposit should be reduced by slash amount"
    );

    assert_eq!(
        slash_custody_after,
        slash_custody_before + expected_total_slashed,
        "Slashed tokens should be transferred to slash custody"
    );

    // Validate delegation records were updated
    let coordinator_delegation_record_pda = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            coordinator_position.stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let delegate_delegation_record_pda = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
            delegate_position.stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let coordinator_record: DelegationRecord =
        fetch_account_data(&mut ctx.banks_client, &coordinator_delegation_record_pda).await;
    let delegate_record: DelegationRecord =
        fetch_account_data(&mut ctx.banks_client, &delegate_delegation_record_pda).await;

    // Validate pool and slash event state
    let pool_data_after = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let slash_event_pda = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            ctx.coordinator.pubkey().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;
    let slash_event =
        fetch_account_data::<SlashEvent>(&mut ctx.banks_client, &slash_event_pda).await;

    assert_eq!(
        pool_data_after.slash_epoch[0], slash_event.epoch,
        "slash epoch should match event epoch"
    );
    assert_eq!(
        coordinator_record.last_epoch, pool_data_after.last_updated_epoch,
        "coordinator delegation record should remain up to date"
    );
    assert_eq!(
        delegate_record.last_epoch, pool_data_after.last_updated_epoch,
        "delegator delegation record should remain up to date"
    );

    // Validate self_del_state was updated correctly (coordinator self-stake)
    let self_del_state_after = pool_data_after.self_del_state[0];

    assert!(
        self_del_state_before.total_delegation > 0,
        "sanity check that coordinator had stake before slash"
    );
    assert_eq!(
        self_del_state_after.total_delegation, 0,
        "self_del_state.total_delegation should be wiped after slash"
    );
    assert_eq!(
        self_del_state_after.delta_delegation, 0,
        "self_del_state.delta_delegation should be wiped after slash"
    );

    // Validate del_state was updated correctly (external delegator)
    let del_state_after = pool_data_after.del_state[0];

    assert!(
        del_state_before.total_delegation > 0,
        "sanity check that delegators had stake before slash"
    );
    assert_eq!(
        del_state_after.total_delegation, 0,
        "del_state.total_delegation should be wiped after slash"
    );
    assert_eq!(
        del_state_after.delta_delegation, 0,
        "del_state.delta_delegation should be wiped after slash"
    );
}

fn clone_keypair(keypair: &Keypair) -> Keypair {
    Keypair::try_from(&keypair.to_bytes()[..]).expect("failed to clone keypair")
}
