use {
    crate::{
        coordinator_pool::instructions::add_delegation, setup::TestContext,
        staking_helpers::instructions::create_stake_account, utils::token::mint_to,
    },
    solana_sdk::{
        account::AccountSharedData,
        clock::Clock,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
    staking::utils::clock::EPOCH_DURATION,
};

pub struct StakePosition {
    pub deposit: Pubkey,
    pub stake_account: Pubkey,
    pub stake_positions: Pubkey,
}

pub async fn sync_pool_epoch(ctx: &mut TestContext) {
    let clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();
    let current_epoch = (clock.unix_timestamp as u64) / EPOCH_DURATION;

    let mut pool_data_account = ctx
        .banks_client
        .get_account(ctx.pool_data_pubkey)
        .await
        .unwrap()
        .expect("pool data account not found");

    let discriminator_len = 8;
    pool_data_account.data[discriminator_len..discriminator_len + 8]
        .copy_from_slice(&current_epoch.to_le_bytes());
    ctx.program_context.set_account(
        &ctx.pool_data_pubkey,
        &AccountSharedData::from(pool_data_account),
    );
}

pub async fn setup_stake_position(
    ctx: &mut TestContext,
    staker: &Keypair,
    amount: u64,
) -> StakePosition {
    create_stake_account(&mut ctx.banks_client, staker, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), staker.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), staker.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(&staker.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)
            .expect("stake positions PDA");

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        amount,
    )
    .await;

    sync_pool_epoch(ctx).await;

    add_delegation(
        &mut ctx.banks_client,
        staker,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        amount,
    )
    .await
    .unwrap();

    StakePosition {
        deposit,
        stake_account,
        stake_positions,
    }
}
