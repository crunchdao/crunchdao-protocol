use {
    integration_tests::{
        assert_anchor_error,
        coordinator_helpers::instructions::approve_coordinator,
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, advance_epoch_until_current, claim,
            initialise_seasons, merge_delegation_positions, remove_delegation,
        },
        setup::{setup, SetupProps},
        staking_helpers::{
            instructions::{create_stake_account, withdraw},
            positions::sync_pool_epoch,
        },
        utils::{
            clock::advance_epochs,
            helpers::fetch_account_data,
            token::{create_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{pubkey::Pubkey, signature::Keypair, signer::Signer},
    staking::{
        constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED},
        errors::ErrorCode,
        state::StakingAccount,
    },
};

#[tokio::test]
async fn test_delegate_withdraw_cooldown_and_merge() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .ok();

    let delegation_amount = 1_000_000;

    create_stake_account(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &user_deposit,
        delegation_amount,
    )
    .await;

    let user_wallet = Keypair::new();
    create_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &user_wallet,
        &ctx.crnch_mint.pubkey(),
        &ctx.payer.pubkey(),
    )
    .await;

    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .unwrap();
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        delegation_amount,
    )
    .await
    .unwrap();

    let stake_account_pubkey = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    let staking_account: StakingAccount =
        fetch_account_data(&mut ctx.banks_client, &stake_account_pubkey).await;
    assert_eq!(staking_account.next_index, 1);

    // Move past the activation epoch so the delegation becomes fully locked.
    advance_epochs(&mut ctx, 1).await;
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        0,
        delegation_amount,
    )
    .await
    .unwrap();

    let result = withdraw(
        &mut ctx.banks_client,
        &ctx.payer,
        ctx.crnch_mint.pubkey(),
        &user_wallet.pubkey(),
        delegation_amount,
    )
    .await;
    assert_anchor_error!(result, ErrorCode::InsufficientWithdrawableBalance);

    advance_epochs(&mut ctx, 1).await;
    let result = withdraw(
        &mut ctx.banks_client,
        &ctx.payer,
        ctx.crnch_mint.pubkey(),
        &user_wallet.pubkey(),
        delegation_amount,
    )
    .await;
    assert_anchor_error!(result, ErrorCode::InsufficientWithdrawableBalance);

    advance_epochs(&mut ctx, 1).await;
    withdraw(
        &mut ctx.banks_client,
        &ctx.payer,
        ctx.crnch_mint.pubkey(),
        &user_wallet.pubkey(),
        delegation_amount,
    )
    .await
    .unwrap();

    let deposit_balance = get_token_balance(&mut ctx.banks_client, &user_deposit).await;
    assert_eq!(deposit_balance, 0);

    let wallet_balance = get_token_balance(&mut ctx.banks_client, &user_wallet.pubkey()).await;
    assert_eq!(wallet_balance, delegation_amount);

    // Advance coordinator pool epoch to match current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Call claim to initialize delegation record
    claim(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.pool_config_pubkey,
        &ctx.reward_custody,
        &ctx.coordinator.pubkey(),
        &ctx.payer.pubkey(),
    )
    .await
    .unwrap();

    // Use coordinator owner for merge_delegation_positions
    merge_delegation_positions(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    let staking_account: StakingAccount =
        fetch_account_data(&mut ctx.banks_client, &stake_account_pubkey).await;
    assert_eq!(staking_account.next_index, 0);
}

/// Test that verifies stake_account.next_index is correctly updated
/// when a new position is created during partial position closure.
///
/// This test validates the fix for AUDIT-5 where the mut constraint
/// was missing on stake_account in the ClosePosition instruction.
#[tokio::test]
async fn test_close_position_updates_next_index() {
    use {
        integration_tests::{
            coordinator_pool::instructions::{advance_epoch_until_current, remove_delegation},
            staking_helpers::positions::setup_stake_position,
            utils::clock::advance_epochs,
        },
        staking::constants::STAKING_ACCOUNT_SEED,
    };

    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let amount = 500_000u64;

    // Clone the payer keypair to avoid borrow checker issues
    let staker = Keypair::from_bytes(&ctx.payer.to_bytes()).expect("failed to clone keypair");

    // Setup: Create a stake position (this creates position at index 0)
    let position = setup_stake_position(&mut ctx, &staker, amount).await;

    // Verify initial state: next_index should be 1 after creating first position
    let stake_account_pubkey = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), staker.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    let stake_account: StakingAccount =
        fetch_account_data(&mut ctx.banks_client, &stake_account_pubkey).await;
    assert_eq!(
        stake_account.next_index, 1,
        "next_index should be 1 after creating first position"
    );

    // Advance epoch to make the position LOCKED
    advance_epochs(&mut ctx, 2).await;

    // Sync coordinator pool epoch with current epoch
    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .unwrap();

    // Close position partially using remove_delegation - this should:
    // 1. Reduce the original position amount
    // 2. Create a NEW unlocking position at index 1
    // 3. Update next_index from 1 to 2
    remove_delegation(
        &mut ctx.banks_client,
        &staker,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        0,       // position index
        100_000, // Close 100k out of 500k
    )
    .await
    .expect("remove_delegation should succeed");

    // Verify that next_index was properly updated
    let stake_account_after: StakingAccount =
        fetch_account_data(&mut ctx.banks_client, &stake_account_pubkey).await;

    // With the fix (mut constraint on stake_account), next_index should be updated to 2
    assert_eq!(
        stake_account_after.next_index, 2,
        "next_index should be 2 after creating a new unlocking position"
    );
}
