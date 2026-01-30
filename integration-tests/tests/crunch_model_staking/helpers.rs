///! Shared helper functions for Crunch model staking tests
use {
    anchor_lang::{AnchorSerialize, Discriminator},
    integration_tests::{
        coordinator_pool::instructions::{add_model, initialize_pool_header, stake_on_model},
        setup::TestContext,
        shared_helpers::pda as shared_pda,
        staking_helpers::{instructions::create_stake_account, pda as staking_pda},
        utils::token::mint_to,
    },
    shared::{
        crunch_models::{ActiveModel, CrunchModels, DesiredState},
        model::Model,
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

// Common constants
pub const STAKING_THRESHOLD: u64 = 100_000_000; // 100M
pub const C_FAC: u64 = 1_000_000_000; // 1.0 in FRAC_64
pub const MM_FAC: u64 = 500_000_000; // 0.5 in FRAC_64
pub const STAKE_AMOUNT_1: u64 = 30_000_000; // 30M
pub const STAKE_AMOUNT_2: u64 = 20_000_000; // 20M
pub const STAKE_AMOUNT_3: u64 = 40_000_000; // 40M
pub const STAKE_AMOUNT_4: u64 = 25_000_000; // 25M
pub const STAKE_AMOUNT_5: u64 = 15_000_000; // 15M
pub const STAKE_AMOUNT_6: u64 = 35_000_000; // 35M
pub const POOL_FUNDING: u64 = 10_000_000; // 10M CRNCH for rewards

pub struct TestModels {
    pub model1: Keypair,
    pub model2: Keypair,
    pub model3: Keypair,
    pub model4: Keypair,
    pub model5: Keypair,
}

pub struct TestModelsMultiShard {
    pub model1: Keypair,
    pub model2: Keypair,
    pub model3: Keypair,
    pub model4: Keypair,
    pub model5: Keypair,
    pub model6: Keypair,
}

impl TestModelsMultiShard {
    pub fn new() -> Self {
        Self {
            model1: Keypair::new(),
            model2: Keypair::new(),
            model3: Keypair::new(),
            model4: Keypair::new(),
            model5: Keypair::new(),
            model6: Keypair::new(),
        }
    }
}

impl TestModels {
    pub fn new() -> Self {
        Self {
            model1: Keypair::new(),
            model2: Keypair::new(),
            model3: Keypair::new(),
            model4: Keypair::new(),
            model5: Keypair::new(),
        }
    }
}

/// Creates 5 model accounts and adds them to the pool
pub async fn setup_models_and_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    cruncher1_pda: &Pubkey,
    cruncher2_pda: &Pubkey,
) -> (TestModels, Pubkey) {
    println!("\n[Step 5] Creating model accounts");
    let models = TestModels::new();

    // Create Model accounts
    create_model_account(ctx, &models.model1.pubkey(), cruncher1_pda).await;
    create_model_account(ctx, &models.model2.pubkey(), cruncher1_pda).await;
    create_model_account(ctx, &models.model3.pubkey(), cruncher2_pda).await;
    create_model_account(ctx, &models.model4.pubkey(), cruncher2_pda).await;
    create_model_account(ctx, &models.model5.pubkey(), cruncher2_pda).await;

    println!("  Model1 (cruncher1): {}", models.model1.pubkey());
    println!("  Model2 (cruncher1): {}", models.model2.pubkey());
    println!("  Model3 (cruncher2): {}", models.model3.pubkey());
    println!("  Model4 (cruncher2): {}", models.model4.pubkey());
    println!("  Model5 (cruncher2): {}", models.model5.pubkey());

    // Create CrunchModels account with all 5 models
    let crunch_models_pubkey = create_crunch_models_account(
        ctx,
        crunch_pubkey,
        &[
            (models.model1.pubkey(), *cruncher1_pda),
            (models.model2.pubkey(), *cruncher1_pda),
            (models.model3.pubkey(), *cruncher2_pda),
            (models.model4.pubkey(), *cruncher2_pda),
            (models.model5.pubkey(), *cruncher2_pda),
        ],
    )
    .await;
    println!("  CrunchModels created: {}", crunch_models_pubkey);

    (models, crunch_models_pubkey)
}

/// Initialize CrunchModelPool with standard parameters
pub async fn initialize_model_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("\n[Step 6] Initializing CrunchModelPool");
    initialize_pool_header(
        &mut ctx.banks_client,
        &ctx.payer,
        crunch_pubkey,
        STAKING_THRESHOLD,
        C_FAC,
        MM_FAC,
    )
    .await?;
    println!("  Pool initialized with:");
    println!("    staking_threshold: {}", STAKING_THRESHOLD);
    println!("    c_fac: {}", C_FAC);
    println!("    mm_fac: {}", MM_FAC);
    Ok(())
}

/// Add all 5 models to the pool
pub async fn add_models_to_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    crunch_models_pubkey: &Pubkey,
    models: &TestModels,
    cruncher1_pda: &Pubkey,
    cruncher2_pda: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("\n[Step 7] Adding models to pool");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model1.pubkey(),
        cruncher1_pda,
        0,
    )
    .await?;
    println!("  Added model1 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model2.pubkey(),
        cruncher1_pda,
        0,
    )
    .await?;
    println!("  Added model2 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model3.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("  Added model3 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model4.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("  Added model4 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model5.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("  Added model5 to shard 0");

    Ok(())
}

/// Create stake accounts for crunchers and fund them with CRNCH
pub async fn setup_stake_accounts_and_fund(
    ctx: &mut TestContext,
    cruncher1: &Keypair,
    cruncher2: &Keypair,
) -> Result<(Pubkey, Pubkey), Box<dyn std::error::Error>> {
    println!("\n[Step 7.5] Creating stake accounts for crunchers");
    create_stake_account(&mut ctx.banks_client, cruncher1, ctx.crnch_mint.pubkey()).await?;
    println!("  Created stake account for cruncher1");

    create_stake_account(&mut ctx.banks_client, cruncher2, ctx.crnch_mint.pubkey()).await?;
    println!("  Created stake account for cruncher2");

    // Fund crunchers with CRNCH
    let (cruncher1_deposit_pda, _) = staking_pda::deposit_pda(&cruncher1.pubkey());
    let (cruncher2_deposit_pda, _) = staking_pda::deposit_pda(&cruncher2.pubkey());

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &cruncher1_deposit_pda,
        STAKE_AMOUNT_1 + STAKE_AMOUNT_2,
    )
    .await;
    println!(
        "  Minted {} CRNCH to cruncher1",
        STAKE_AMOUNT_1 + STAKE_AMOUNT_2
    );

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &cruncher2_deposit_pda,
        STAKE_AMOUNT_3 + STAKE_AMOUNT_4 + STAKE_AMOUNT_5,
    )
    .await;
    println!(
        "  Minted {} CRNCH to cruncher2",
        STAKE_AMOUNT_3 + STAKE_AMOUNT_4 + STAKE_AMOUNT_5
    );

    Ok((cruncher1_deposit_pda, cruncher2_deposit_pda))
}

/// Stake on all 5 models
pub async fn stake_on_all_models(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    models: &TestModels,
    cruncher1: &Keypair,
    cruncher2: &Keypair,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("\n[Step 8] Staking on models");

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model1.pubkey(),
        0,
        STAKE_AMOUNT_1,
    )
    .await?;
    println!("  Cruncher1 staked {} on model1", STAKE_AMOUNT_1);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model2.pubkey(),
        0,
        STAKE_AMOUNT_2,
    )
    .await?;
    println!("  Cruncher1 staked {} on model2", STAKE_AMOUNT_2);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model3.pubkey(),
        0,
        STAKE_AMOUNT_3,
    )
    .await?;
    println!("  Cruncher2 staked {} on model3", STAKE_AMOUNT_3);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model4.pubkey(),
        0,
        STAKE_AMOUNT_4,
    )
    .await?;
    println!("  Cruncher2 staked {} on model4", STAKE_AMOUNT_4);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model5.pubkey(),
        0,
        STAKE_AMOUNT_5,
    )
    .await?;
    println!("  Cruncher2 staked {} on model5", STAKE_AMOUNT_5);

    Ok(())
}

/// Fund pool reward custody with CRNCH
pub async fn fund_pool_reward_custody(ctx: &mut TestContext, mint_pubkey: &Pubkey) {
    println!("\n[Step 9] Funding pool reward custody");
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        mint_pubkey,
        &ctx.reward_custody,
        POOL_FUNDING,
    )
    .await;
    println!("  Minted {} CRNCH to pool reward custody", POOL_FUNDING);
}

//
// Low-level helper functions
//

pub async fn create_crunch_models_account(
    ctx: &mut TestContext,
    crunch: &Pubkey,
    models: &[(Pubkey, Pubkey)],
) -> Pubkey {
    let (crunch_models_pda, bump) =
        Pubkey::find_program_address(&[b"crunch_models", crunch.as_ref()], &shared::ID);

    let mut active_models = Vec::new();
    for (model_key, owner) in models {
        let (_, _) = shared_pda::cruncher_pda(owner);
        let (claim_record, _) = shared_pda::checkpoint_claim_record_pda(crunch, owner);

        let claim_record_account = ctx
            .banks_client
            .get_account(claim_record)
            .await
            .unwrap()
            .expect("Checkpoint claim record should exist");

        let cruncher_index =
            u16::from_le_bytes([claim_record_account.data[8], claim_record_account.data[9]]);

        active_models.push(ActiveModel {
            model_key: *model_key,
            desired_state: DesiredState::START,
            cruncher_index,
        });
    }

    let crunch_models = CrunchModels {
        initialized: true,
        bump,
        crunch_id: *crunch,
        models: active_models,
    };

    let mut data = Vec::new();
    data.extend_from_slice(&CrunchModels::DISCRIMINATOR);
    crunch_models.serialize(&mut data).unwrap();

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&crunch_models_pda, &AccountSharedData::from(account));

    crunch_models_pda
}

pub async fn create_model_account(ctx: &mut TestContext, model_pubkey: &Pubkey, owner: &Pubkey) {
    use shared::model::{HardwareType, ModelHost};

    let model = Model {
        bump: 0,
        initialized: true,
        owner: *owner,
        model_host: ModelHost::PHALA,
        hardware_type: HardwareType::CPU,
        submission_id: "test_submission".to_string(),
        resource_id: "test_resource".to_string(),
        id: "test_model".to_string(),
        signature: "test_sig".to_string(),
        metadata: vec![],
    };

    let mut data = Vec::new();
    data.extend_from_slice(&Model::DISCRIMINATOR);
    model.serialize(&mut data).unwrap();

    let rent = ctx.banks_client.get_rent().await.unwrap();
    let account = Account {
        lamports: rent.minimum_balance(data.len()),
        data,
        owner: shared::ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(model_pubkey, &AccountSharedData::from(account));
}

pub fn fund_account(ctx: &mut TestContext, account: &Pubkey, lamports: u64) {
    let account_data = Account {
        lamports,
        data: vec![],
        owner: system_program::ID,
        executable: false,
        rent_epoch: 0,
    };
    ctx.program_context
        .set_account(account, &AccountSharedData::from(account_data));
}

/// Setup 6 models for multi-shard testing (shard 0: models 1-3, shard 1: models 4-6)
pub async fn setup_multi_shard_models_and_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    cruncher1_pda: &Pubkey,
    cruncher2_pda: &Pubkey,
) -> (TestModelsMultiShard, Pubkey) {
    let models = TestModelsMultiShard::new();

    create_model_account(ctx, &models.model1.pubkey(), cruncher1_pda).await;
    create_model_account(ctx, &models.model2.pubkey(), cruncher1_pda).await;
    create_model_account(ctx, &models.model3.pubkey(), cruncher2_pda).await;
    create_model_account(ctx, &models.model4.pubkey(), cruncher1_pda).await;
    create_model_account(ctx, &models.model5.pubkey(), cruncher2_pda).await;
    create_model_account(ctx, &models.model6.pubkey(), cruncher2_pda).await;

    let crunch_models_pda = create_crunch_models_account(
        ctx,
        crunch_pubkey,
        &[
            (models.model1.pubkey(), *cruncher1_pda),
            (models.model2.pubkey(), *cruncher1_pda),
            (models.model3.pubkey(), *cruncher2_pda),
            (models.model4.pubkey(), *cruncher1_pda),
            (models.model5.pubkey(), *cruncher2_pda),
            (models.model6.pubkey(), *cruncher2_pda),
        ],
    )
    .await;

    (models, crunch_models_pda)
}

/// Add 6 models to pool (all on shard 0)
pub async fn add_models_to_multi_shard_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    crunch_models_pubkey: &Pubkey,
    models: &TestModelsMultiShard,
    cruncher1_pda: &Pubkey,
    cruncher2_pda: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("  Adding 6 models to pool (all on shard 0):");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model1.pubkey(),
        cruncher1_pda,
        0,
    )
    .await?;
    println!("    Model 1 added (cruncher 1)");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model2.pubkey(),
        cruncher1_pda,
        0,
    )
    .await?;
    println!("    Model 2 added (cruncher 1)");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model3.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("    Model 3 added (cruncher 2)");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model4.pubkey(),
        cruncher1_pda,
        0,
    )
    .await?;
    println!("    Model 4 added (cruncher 1)");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model5.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("    Model 5 added (cruncher 2)");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_pubkey,
        crunch_models_pubkey,
        &models.model6.pubkey(),
        cruncher2_pda,
        0,
    )
    .await?;
    println!("    Model 6 added (cruncher 2)");

    Ok(())
}

/// Stake on all 6 models
pub async fn stake_on_multi_shard_models(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    models: &TestModelsMultiShard,
    cruncher1: &Keypair,
    cruncher2: &Keypair,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("  Staking on all 6 models:");

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model1.pubkey(),
        0,
        STAKE_AMOUNT_1,
    )
    .await?;
    println!("    Staked {} on model 1", STAKE_AMOUNT_1);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model2.pubkey(),
        0,
        STAKE_AMOUNT_2,
    )
    .await?;
    println!("    Staked {} on model 2", STAKE_AMOUNT_2);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model3.pubkey(),
        0,
        STAKE_AMOUNT_3,
    )
    .await?;
    println!("    Staked {} on model 3", STAKE_AMOUNT_3);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model4.pubkey(),
        0,
        STAKE_AMOUNT_4,
    )
    .await?;
    println!("    Staked {} on model 4", STAKE_AMOUNT_4);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model5.pubkey(),
        0,
        STAKE_AMOUNT_5,
    )
    .await?;
    println!("    Staked {} on model 5", STAKE_AMOUNT_5);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model6.pubkey(),
        0,
        STAKE_AMOUNT_6,
    )
    .await?;
    println!("    Staked {} on model 6", STAKE_AMOUNT_6);

    println!(
        "  Total stake across all models: {}",
        STAKE_AMOUNT_1
            + STAKE_AMOUNT_2
            + STAKE_AMOUNT_3
            + STAKE_AMOUNT_4
            + STAKE_AMOUNT_5
            + STAKE_AMOUNT_6
    );

    Ok(())
}
