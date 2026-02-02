///! Shared helper functions for Crunch model staking tests
use {
    integration_tests::{
        coordinator_pool::instructions::{add_model, initialize_pool_header, stake_on_model},
        setup::TestContext,
        staking_helpers::{instructions::create_stake_account, pda as staking_pda},
        utils::token::mint_to,
    },
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
        transaction::Transaction,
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
    pub model1: Pubkey,
    pub model2: Pubkey,
    pub model3: Pubkey,
    pub model4: Pubkey,
    pub model5: Pubkey,
}

pub struct TestModelsMultiShard {
    pub model1: Pubkey,
    pub model2: Pubkey,
    pub model3: Pubkey,
    pub model4: Pubkey,
    pub model5: Pubkey,
    pub model6: Pubkey,
}

/// Creates 5 model accounts using upsert_model instruction
pub async fn setup_models_and_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    cruncher1_pda: &Pubkey,
    cruncher2_pda: &Pubkey,
    cruncher1: &Keypair,
    cruncher2: &Keypair,
    crunch_name: &str,
) -> Result<(TestModels, Pubkey), Box<dyn std::error::Error>> {
    use integration_tests::coordinator_helpers::instructions::{
        setup_crunch_models_instruction, upsert_model_instruction,
    };
    use integration_tests::shared_helpers::pda as shared_pda;

    println!("\n[Step 5] Setting up crunch_models account");

    // Derive model PDAs (models are seeded by: "model", cruncher_pda, model_id)
    let (model1, _) = Pubkey::find_program_address(
        &[b"model", cruncher1_pda.as_ref(), b"model1"],
        &coordinator::ID,
    );
    let (model2, _) = Pubkey::find_program_address(
        &[b"model", cruncher1_pda.as_ref(), b"model2"],
        &coordinator::ID,
    );
    let (model3, _) = Pubkey::find_program_address(
        &[b"model", cruncher2_pda.as_ref(), b"model3"],
        &coordinator::ID,
    );
    let (model4, _) = Pubkey::find_program_address(
        &[b"model", cruncher2_pda.as_ref(), b"model4"],
        &coordinator::ID,
    );
    let (model5, _) = Pubkey::find_program_address(
        &[b"model", cruncher2_pda.as_ref(), b"model5"],
        &coordinator::ID,
    );

    let models = TestModels {
        model1,
        model2,
        model3,
        model4,
        model5,
    };

    // Derive necessary accounts
    let (crunch_models_pubkey, _) =
        Pubkey::find_program_address(&[b"crunch_models", crunch_pubkey.as_ref()], &shared::ID);

    let (crunch_models_config_pubkey, _) = Pubkey::find_program_address(
        &[b"crunch_models_config", crunch_pubkey.as_ref()],
        &shared::ID,
    );

    // Initialize crunch_models account first
    setup_crunch_models_instruction(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_name,
        *crunch_pubkey,
        crunch_models_config_pubkey,
        crunch_models_pubkey,
    )
    .await?;
    println!("  CrunchModels account initialized");

    // Use the centralized PDA derivation function for checkpoint_claim_record
    let (cruncher1_claim_record, _) =
        shared_pda::checkpoint_claim_record_pda(crunch_pubkey, cruncher1_pda);
    let (cruncher2_claim_record, _) =
        shared_pda::checkpoint_claim_record_pda(crunch_pubkey, cruncher2_pda);

    println!("\n[Step 6] Creating model accounts via upsert_model");

    // Create models using upsert_model instruction
    upsert_model_instruction(
        &mut ctx.banks_client,
        &ctx.payer,
        cruncher1,
        *crunch_pubkey,
        *cruncher1_pda,
        cruncher1_claim_record,
        models.model1,
        Some(crunch_models_pubkey),
        None,
        crunch_models_config_pubkey,
        crunch_name.to_string(),
        "model1".to_string(),
        "sig1".to_string(),
        Some("submission1".to_string()),
        Some("resource1".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await?;
    println!("  Model1 (cruncher1): {}", models.model1);

    upsert_model_instruction(
        &mut ctx.banks_client,
        &ctx.payer,
        cruncher1,
        *crunch_pubkey,
        *cruncher1_pda,
        cruncher1_claim_record,
        models.model2,
        Some(crunch_models_pubkey),
        None,
        crunch_models_config_pubkey,
        crunch_name.to_string(),
        "model2".to_string(),
        "sig2".to_string(),
        Some("submission2".to_string()),
        Some("resource2".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await?;
    println!("  Model2 (cruncher1): {}", models.model2);

    upsert_model_instruction(
        &mut ctx.banks_client,
        &ctx.payer,
        cruncher2,
        *crunch_pubkey,
        *cruncher2_pda,
        cruncher2_claim_record,
        models.model3,
        Some(crunch_models_pubkey),
        None,
        crunch_models_config_pubkey,
        crunch_name.to_string(),
        "model3".to_string(),
        "sig3".to_string(),
        Some("submission3".to_string()),
        Some("resource3".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await?;
    println!("  Model3 (cruncher2): {}", models.model3);

    upsert_model_instruction(
        &mut ctx.banks_client,
        &ctx.payer,
        cruncher2,
        *crunch_pubkey,
        *cruncher2_pda,
        cruncher2_claim_record,
        models.model4,
        Some(crunch_models_pubkey),
        None,
        crunch_models_config_pubkey,
        crunch_name.to_string(),
        "model4".to_string(),
        "sig4".to_string(),
        Some("submission4".to_string()),
        Some("resource4".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await?;
    println!("  Model4 (cruncher2): {}", models.model4);

    upsert_model_instruction(
        &mut ctx.banks_client,
        &ctx.payer,
        cruncher2,
        *crunch_pubkey,
        *cruncher2_pda,
        cruncher2_claim_record,
        models.model5,
        Some(crunch_models_pubkey),
        None,
        crunch_models_config_pubkey,
        crunch_name.to_string(),
        "model5".to_string(),
        "sig5".to_string(),
        Some("submission5".to_string()),
        Some("resource5".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await?;
    println!("  Model5 (cruncher2): {}", models.model5);

    println!("  CrunchModels: {}", crunch_models_pubkey);

    Ok((models, crunch_models_pubkey))
}

/// Initialize CrunchModelPool with standard parameters
pub async fn initialize_model_pool(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    println!("\n[Step 6] Initializing CrunchModelPool");
    initialize_pool_header(
        &mut ctx.banks_client,
        &ctx.coordinator,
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
        &models.model1,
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
        &models.model2,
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
        &models.model3,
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
        &models.model4,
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
        &models.model5,
        cruncher2_pda,
        0,
    )
    .await?;
    println!("  Added model5 to shard 0");

    Ok(())
}

/// Create stake account for a single cruncher and fund with CRNCH
pub async fn setup_single_stake_account_and_fund(
    ctx: &mut TestContext,
    cruncher: &Keypair,
    amount: u64,
) -> Result<Pubkey, Box<dyn std::error::Error>> {
    println!("\n[Step 7.5] Creating stake account for cruncher");
    create_stake_account(&mut ctx.banks_client, cruncher, ctx.crnch_mint.pubkey()).await?;
    println!("  Created stake account");

    // Fund cruncher with CRNCH
    let (cruncher_deposit_pda, _) = staking_pda::deposit_pda(&cruncher.pubkey());

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &cruncher_deposit_pda,
        amount,
    )
    .await;
    println!("  Minted {} CRNCH to cruncher", amount);

    Ok(cruncher_deposit_pda)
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
        &models.model1,
        0,
        STAKE_AMOUNT_1,
    )
    .await?;
    println!("  Cruncher1 staked {} on model1", STAKE_AMOUNT_1);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model2,
        0,
        STAKE_AMOUNT_2,
    )
    .await?;
    println!("  Cruncher1 staked {} on model2", STAKE_AMOUNT_2);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model3,
        0,
        STAKE_AMOUNT_3,
    )
    .await?;
    println!("  Cruncher2 staked {} on model3", STAKE_AMOUNT_3);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model4,
        0,
        STAKE_AMOUNT_4,
    )
    .await?;
    println!("  Cruncher2 staked {} on model4", STAKE_AMOUNT_4);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model5,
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

pub async fn fund_account(ctx: &mut TestContext, account: &Pubkey, lamports: u64) {
    use solana_sdk::system_instruction;

    let transfer_ix = system_instruction::transfer(&ctx.payer.pubkey(), account, lamports);

    let mut transaction = Transaction::new_with_payer(&[transfer_ix], Some(&ctx.payer.pubkey()));
    transaction.sign(
        &[&ctx.payer],
        ctx.banks_client.get_latest_blockhash().await.unwrap(),
    );

    ctx.banks_client
        .process_transaction(transaction)
        .await
        .expect("Failed to fund account");
}

// NOTE: Multi-shard functions not yet updated to use upsert_model instruction
// pub async fn setup_multi_shard_models_and_pool(...) { ... }

// NOTE: Multi-shard functions not yet updated to use upsert_model instruction
/*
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
        &models.model1,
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
        &models.model2,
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
        &models.model3,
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
        &models.model4,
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
        &models.model5,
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
        &models.model6,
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
        &models.model1,
        0,
        STAKE_AMOUNT_1,
    )
    .await?;
    println!("    Staked {} on model 1", STAKE_AMOUNT_1);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model2,
        0,
        STAKE_AMOUNT_2,
    )
    .await?;
    println!("    Staked {} on model 2", STAKE_AMOUNT_2);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model3,
        0,
        STAKE_AMOUNT_3,
    )
    .await?;
    println!("    Staked {} on model 3", STAKE_AMOUNT_3);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher1,
        crunch_pubkey,
        &models.model4,
        0,
        STAKE_AMOUNT_4,
    )
    .await?;
    println!("    Staked {} on model 4", STAKE_AMOUNT_4);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model5,
        0,
        STAKE_AMOUNT_5,
    )
    .await?;
    println!("    Staked {} on model 5", STAKE_AMOUNT_5);

    stake_on_model(
        &mut ctx.banks_client,
        cruncher2,
        crunch_pubkey,
        &models.model6,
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
*/

/// Create N model accounts with sequential IDs
/// Returns a Vec of model Pubkeys
pub async fn create_models_batch(
    ctx: &mut TestContext,
    num_models: u16,
    crunch_pubkey: &Pubkey,
    crunch_name: &str,
    cruncher_pda: &Pubkey,
    cruncher: &Keypair,
) -> Result<Vec<Pubkey>, Box<dyn std::error::Error>> {
    use integration_tests::coordinator_helpers::instructions::{
        setup_crunch_models_instruction, upsert_model_instruction,
    };
    use integration_tests::shared_helpers::pda as shared_pda;

    println!("\n[Batch Model Creation] Creating {} models", num_models);

    let mut models = Vec::new();

    // Get checkpoint claim record
    let (cruncher_claim_record, _) =
        shared_pda::checkpoint_claim_record_pda(crunch_pubkey, cruncher_pda);

    // Derive necessary accounts
    let (crunch_models_pubkey, _) =
        Pubkey::find_program_address(&[b"crunch_models", crunch_pubkey.as_ref()], &shared::ID);

    let (crunch_models_config_pubkey, _) = Pubkey::find_program_address(
        &[b"crunch_models_config", crunch_pubkey.as_ref()],
        &shared::ID,
    );

    // Initialize crunch_models account first (required before upserting models)
    setup_crunch_models_instruction(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_name,
        *crunch_pubkey,
        crunch_models_config_pubkey,
        crunch_models_pubkey,
    )
    .await?;
    println!("  CrunchModels account initialized");

    for i in 0..num_models {
        let model_id = format!("model{}", i);

        // Derive model PDA
        let (model_pda, _) = Pubkey::find_program_address(
            &[b"model", cruncher_pda.as_ref(), model_id.as_bytes()],
            &coordinator::ID,
        );

        // Create model using upsert_model instruction
        upsert_model_instruction(
            &mut ctx.banks_client,
            &ctx.payer,
            cruncher,
            *crunch_pubkey,
            *cruncher_pda,
            cruncher_claim_record,
            model_pda,
            Some(crunch_models_pubkey), // Pass initialized crunch_models
            None,
            crunch_models_config_pubkey,
            crunch_name.to_string(),
            model_id.clone(),
            format!("sig{}", i),
            Some(format!("submission{}", i)),
            Some(format!("resource{}", i)),
            Some("CPU".to_string()),
            Some("START".to_string()),
            None,
        )
        .await?;

        models.push(model_pda);

        // Log progress every 20 models
        if (i + 1) % 20 == 0 {
            println!("  Created {} / {} models", i + 1, num_models);
        }
    }

    println!("  All {} models created successfully", num_models);
    Ok(models)
}

/// Add multiple models to pool in a loop
pub async fn add_models_to_pool_batch(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    crunch_models_pubkey: &Pubkey,
    models: &[Pubkey],
    cruncher_pda: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    use integration_tests::coordinator_pool::instructions::add_model;

    println!(
        "\n[Batch Add to Pool] Adding {} models to pool",
        models.len()
    );

    for (i, model) in models.iter().enumerate() {
        // Calculate expected shard index based on current model count
        let model_shard_index = (i as u16) / 120; // MODELS_PER_SHARD = 120

        add_model(
            &mut ctx.banks_client,
            &ctx.coordinator,
            crunch_pubkey,
            crunch_models_pubkey,
            model,
            cruncher_pda,
            model_shard_index as u8,
        )
        .await?;

        // Log progress every 20 models
        if (i + 1) % 20 == 0 {
            println!("  Added {} / {} models to pool", i + 1, models.len());
        }
    }

    println!("  All {} models added to pool successfully", models.len());
    Ok(())
}

/// Stake on specific models by index
pub async fn stake_on_models_by_index(
    ctx: &mut TestContext,
    crunch_pubkey: &Pubkey,
    all_models: &[Pubkey],
    indices: &[usize],
    cruncher: &Keypair,
    stake_amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    use integration_tests::coordinator_pool::instructions::stake_on_model;

    println!(
        "\n[Stake on Models] Staking on {} specific models",
        indices.len()
    );

    let mint_pubkey = ctx.crnch_mint.pubkey();

    for &index in indices {
        if index >= all_models.len() {
            return Err(format!(
                "Model index {} out of range (max {})",
                index,
                all_models.len() - 1
            )
            .into());
        }

        let model = all_models[index];
        let model_shard_index = (index as u16) / 120; // MODELS_PER_SHARD = 120

        stake_on_model(
            &mut ctx.banks_client,
            cruncher,
            crunch_pubkey,
            &model,
            model_shard_index as u8,
            stake_amount,
        )
        .await?;

        println!(
            "  Staked {} on model {} (index {}, shard {})",
            stake_amount, model, index, model_shard_index
        );
    }

    Ok(())
}
