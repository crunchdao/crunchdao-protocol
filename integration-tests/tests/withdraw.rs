use {
    anchor_lang::{AccountSerialize, InstructionData, Space, ToAccountMetas},
    anchor_spl::token::spl_token,
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::{
            instructions::{
                add_coordinator_to_pool, add_delegation, advance_epoch, initialise_seasons,
                remove_delegation,
            },
            merge_delegation_positions_instruction::merge_delegation_positions,
        },
        setup::{setup, SetupProps, TestContext},
        staking_helpers::instructions::{create_stake_account, withdraw},
        utils::{
            clock::advance_epochs,
            helpers::{fetch_account_data, submit_transaction},
            token::{create_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        clock::Clock,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::Keypair,
        signer::Signer,
        system_program,
    },
    staking::{
        constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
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

    let delegation_amount = 1_000_000;

    create_stake_account(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    let stake_positions =
        Pubkey::create_with_seed(&ctx.payer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)
            .unwrap();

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

    // Initialize seasons if needed (required for advance_epoch)
    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .ok(); // Ignore error if already initialized

    // Advance coordinator pool epoch to match current epoch
    advance_epoch(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.slash_custody,
    )
    .await
    .unwrap();

    // Use coordinator owner for delegation_record derivation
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
        stake_account_custody: user_deposit,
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
