use {
    crate::{
        coordinator_helpers::instructions::approve_coordinator,
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, advance_epoch_until_current,
            initialise_seasons,
        },
        setup::TestContext,
        staking_helpers::instructions::create_stake_account,
        utils::token::mint_to,
    },
    solana_sdk::{
        clock::Clock,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
};

pub struct StakePosition {
    pub deposit: Pubkey,
    pub stake_account: Pubkey,
    pub stake_positions: Pubkey,
}

pub async fn sync_pool_epoch(ctx: &mut TestContext) {
    let _clock: Clock = ctx.banks_client.get_sysvar::<Clock>().await.unwrap();

    let seasons_pda = Pubkey::find_program_address(
        &[coordinator_pool::constants::SEASONS_SEED.as_bytes()],
        &coordinator_pool::ID,
    )
    .0;

    let seasons_exists = ctx
        .banks_client
        .get_account(seasons_pda)
        .await
        .unwrap()
        .is_some();

    if !seasons_exists {
        initialise_seasons(&mut ctx.banks_client, &ctx.payer)
            .await
            .expect("failed to initialise seasons");
    }

    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &ctx.reward_custody,
    )
    .await
    .expect("failed to advance epoch");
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

    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &ctx.coordinator.pubkey())
        .await
        .expect("failed to approve coordinator");

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .expect("failed to add coordinator to pool");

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
