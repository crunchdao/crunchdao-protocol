use {
    anchor_lang::AccountSerialize,
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::{
            instructions::{add_coordinator_to_pool, add_delegation, remove_delegation},
            merge_delegation_positions_instruction::merge_delegation_positions,
        },
        setup::{setup, SetupProps, TestContext},
        staking_helpers::instructions::{create_stake_account, withdraw},
        utils::{
            clock::advance_epochs,
            helpers::fetch_account_data,
            token::{create_token_account, get_token_balance, mint_to},
        },
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        clock::Clock,
        pubkey::Pubkey,
        signature::Keypair,
        signer::Signer,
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

    let coordinator_owner = ctx.coordinator.pubkey();
    ensure_delegation_record(&mut ctx, &stake_positions, &coordinator_owner).await;

    merge_delegation_positions(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_owner,
    )
    .await
    .unwrap();

    let staking_account: StakingAccount =
        fetch_account_data(&mut ctx.banks_client, &stake_account_pubkey).await;
    assert_eq!(staking_account.next_index, 0);
}

async fn ensure_delegation_record(
    ctx: &mut TestContext,
    stake_positions: &Pubkey,
    coordinator: &Pubkey,
) {
    use coordinator_pool::state::delegation_record::DelegationRecord;

    let clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let current_epoch = (clock.unix_timestamp as u64) / staking::utils::clock::EPOCH_DURATION;

    let mut data = Vec::new();
    DelegationRecord {
        last_epoch: current_epoch,
        next_slash_event_index: 0,
    }
    .try_serialize(&mut data)
    .unwrap();
    if data.len() < DelegationRecord::LEN {
        data.resize(DelegationRecord::LEN, 0);
    }

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let lamports = rent.minimum_balance(DelegationRecord::LEN);

    let delegation_record_pubkey = Pubkey::find_program_address(
        &[
            coordinator_pool::constants::DELEGATION_RECORD.as_bytes(),
            coordinator.as_ref(),
            stake_positions.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let mut account = Account::new(lamports, DelegationRecord::LEN, &coordinator_pool::ID);
    account.data = data;
    ctx.program_context
        .set_account(&delegation_record_pubkey, &AccountSharedData::from(account));
}
