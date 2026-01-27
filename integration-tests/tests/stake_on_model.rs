use {
    anchor_lang::prelude::*,
    coordinator_pool::{
        constants::{CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED},
        state::{CrunchModelPool, CrunchModelShard},
    },
    integration_tests::{
        coordinator_pool::instructions::stake_on_model,
        setup::{setup, SetupProps, TestContext},
        staking_helpers::instructions::create_stake_account,
        utils::token::mint_to,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::DEPOSIT_SEED,
};

async fn setup_crunch_model_pool(
    ctx: &mut TestContext,
    crunch: &Pubkey,
) -> std::result::Result<(), Box<dyn std::error::Error>> {
    let crunch_model_pool = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let first_shard = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.as_ref(),
            &0u8.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::InitializeCrunchModelPool {
        crunch_model_pool,
        first_shard,
        crunch: *crunch,
        payer: ctx.payer.pubkey(),
        system_program: solana_sdk::system_program::ID,
    };

    let data = coordinator_pool::instruction::InitializePoolHeader {
        staking_threshold: 100_000_000,
        c_fac: 1_000_000_000,
        mm_fuc: 500_000_000,
    };

    let instruction = solana_sdk::instruction::Instruction {
        program_id: coordinator_pool::ID,
        accounts: anchor_lang::ToAccountMetas::to_account_metas(&accounts, None),
        data: anchor_lang::InstructionData::data(&data),
    };

    integration_tests::utils::helpers::submit_transaction(
        &mut ctx.banks_client,
        &[instruction],
        &ctx.payer.pubkey(),
        &[&ctx.payer],
        "InitializeCrunchModelPool",
    )
    .await
}

async fn fetch_crunch_model_pool(
    banks_client: &mut BanksClient,
    crunch: &Pubkey,
) -> CrunchModelPool {
    let pool_address = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let account = banks_client
        .get_account(pool_address)
        .await
        .expect("account request failed")
        .expect("pool not found");

    let mut data_slice: &[u8] = &account.data[8..];
    CrunchModelPool::deserialize(&mut data_slice).expect("failed to deserialize pool")
}

async fn fetch_crunch_model_shard(
    banks_client: &mut BanksClient,
    crunch_model_pool: &Pubkey,
    shard_index: u8,
) -> CrunchModelShard {
    let shard_address = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.as_ref(),
            &shard_index.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let account = banks_client
        .get_account(shard_address)
        .await
        .expect("account request failed")
        .expect("shard not found");

    let mut data_slice: &[u8] = &account.data[8..];
    CrunchModelShard::deserialize(&mut data_slice).expect("failed to deserialize shard")
}

#[tokio::test]
async fn test_stake_on_model_success() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let crunch = Keypair::new();
    let model = Pubkey::new_unique();
    let stake_amount = 1_000_000_000;

    setup_crunch_model_pool(&mut ctx, &crunch.pubkey())
        .await
        .unwrap();

    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        stake_amount * 2,
    )
    .await;

    let pool_before = fetch_crunch_model_pool(&mut ctx.banks_client, &crunch.pubkey()).await;
    assert_eq!(pool_before.total_stake, 0);
    assert_eq!(pool_before.num_models, 0);

    stake_on_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch.pubkey(),
        &model,
        0,
        stake_amount,
    )
    .await
    .unwrap();

    let pool_after = fetch_crunch_model_pool(&mut ctx.banks_client, &crunch.pubkey()).await;
    assert_eq!(pool_after.total_stake, stake_amount);
    assert_eq!(pool_after.num_models, 1);

    let crunch_model_pool_address = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.pubkey().as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let shard =
        fetch_crunch_model_shard(&mut ctx.banks_client, &crunch_model_pool_address, 0).await;
    assert_eq!(shard.models.len(), 1);
    assert_eq!(shard.models[0].model, model);
    assert_eq!(shard.models[0].delta_stake, stake_amount as i64);
    assert_eq!(shard.models[0].total_stake, 0);
}

#[tokio::test]
async fn test_stake_on_model_multiple_stakes_same_model() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let crunch = Keypair::new();
    let model = Pubkey::new_unique();
    let first_stake = 500_000_000;
    let second_stake = 300_000_000;

    setup_crunch_model_pool(&mut ctx, &crunch.pubkey())
        .await
        .unwrap();

    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        first_stake + second_stake,
    )
    .await;

    stake_on_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch.pubkey(),
        &model,
        0,
        first_stake,
    )
    .await
    .unwrap();

    stake_on_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch.pubkey(),
        &model,
        0,
        second_stake,
    )
    .await
    .unwrap();

    let pool = fetch_crunch_model_pool(&mut ctx.banks_client, &crunch.pubkey()).await;
    assert_eq!(pool.total_stake, first_stake + second_stake);
    assert_eq!(pool.num_models, 1);

    let crunch_model_pool_address = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.pubkey().as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let shard =
        fetch_crunch_model_shard(&mut ctx.banks_client, &crunch_model_pool_address, 0).await;
    assert_eq!(shard.models.len(), 1);
    assert_eq!(shard.models[0].model, model);
    assert_eq!(
        shard.models[0].delta_stake,
        (first_stake + second_stake) as i64
    );
}

#[tokio::test]
async fn test_stake_on_model_multiple_different_models() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: false,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let crunch = Keypair::new();
    let model1 = Pubkey::new_unique();
    let model2 = Pubkey::new_unique();
    let stake_amount = 1_000_000_000;

    setup_crunch_model_pool(&mut ctx, &crunch.pubkey())
        .await
        .unwrap();

    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    let deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &deposit,
        stake_amount * 2,
    )
    .await;

    stake_on_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch.pubkey(),
        &model1,
        0,
        stake_amount,
    )
    .await
    .unwrap();

    stake_on_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch.pubkey(),
        &model2,
        0,
        stake_amount,
    )
    .await
    .unwrap();

    let pool = fetch_crunch_model_pool(&mut ctx.banks_client, &crunch.pubkey()).await;
    assert_eq!(pool.total_stake, stake_amount * 2);
    assert_eq!(pool.num_models, 2);

    let crunch_model_pool_address = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.pubkey().as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let shard =
        fetch_crunch_model_shard(&mut ctx.banks_client, &crunch_model_pool_address, 0).await;
    assert_eq!(shard.models.len(), 2);

    let model1_state = shard.models.iter().find(|m| m.model == model1).unwrap();
    assert_eq!(model1_state.delta_stake, stake_amount as i64);

    let model2_state = shard.models.iter().find(|m| m.model == model2).unwrap();
    assert_eq!(model2_state.delta_stake, stake_amount as i64);
}
