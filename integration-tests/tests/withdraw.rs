use {
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::{
            claim_instruction::claim,
            instructions::{
                add_coordinator_to_pool, add_delegation, advance_epoch_until_current,
                initialise_seasons, remove_delegation,
            },
            merge_delegation_positions_instruction::merge_delegation_positions,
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
