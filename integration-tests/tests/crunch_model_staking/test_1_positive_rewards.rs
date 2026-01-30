///! Test 1: Single Shard Positive Rewards
///!
///! This test executes the full lifecycle for Crunch model staking with positive rewards:
///! 1. Initialize CrunchModelPool
///! 2. Add models to the pool
///! 3. Stake tokens on models
///! 4. Advance epoch with positive performance data
///! 5. Claim rewards
///! 6. Verify token transfers and state updates
use {
    anchor_lang::{AnchorSerialize, Discriminator},
    coordinator_pool::instructions::crunch_model_staking::CruncherModelAdvanceRequest,
    integration_tests::{
        coordinator_helpers::instructions::{
            approve_coordinator, create_crunch, register_cruncher, start_crunch,
        },
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, add_model, claim_model_rewards,
            crunch_model_advance, initialize_pool_header, stake_on_model,
        },
        setup::{setup, SetupProps, TestContext},
        shared_helpers::pda as shared_pda,
        staking_helpers::{
            instructions::create_stake_account, pda as staking_pda, positions::sync_pool_epoch,
        },
        utils::token::{create_associated_token_account, get_token_balance, mint_to},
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

const STAKING_THRESHOLD: u64 = 100_000_000; // 100M
const C_FAC: u64 = 1_000_000_000; // 1.0 in FRAC_64
const MM_FAC: u64 = 500_000_000; // 0.5 in FRAC_64
const STAKE_AMOUNT_1: u64 = 30_000_000; // 30M
const STAKE_AMOUNT_2: u64 = 20_000_000; // 20M
const STAKE_AMOUNT_3: u64 = 40_000_000; // 40M
const STAKE_AMOUNT_4: u64 = 25_000_000; // 25M
const STAKE_AMOUNT_5: u64 = 15_000_000; // 15M
const POOL_FUNDING: u64 = 10_000_000; // 10M CRNCH for rewards

#[tokio::test]
async fn test_single_shard_positive_rewards() {
    println!("\n=== CRUNCH MODEL STAKING TEST 1: POSITIVE REWARDS ===\n");

    // Setup test context
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_wallet = ctx.coordinator.pubkey();
    let mint_pubkey = ctx.crnch_mint.pubkey();

    // Create two crunchers
    let cruncher1 = Keypair::new();
    let cruncher2 = Keypair::new();
    let cruncher1_wallet = cruncher1.pubkey();
    let cruncher2_wallet = cruncher2.pubkey();

    println!("[Step 1] Test Setup");
    println!("  Coordinator: {}", coordinator_wallet);
    println!("  Cruncher1: {}", cruncher1_wallet);
    println!("  Cruncher2: {}", cruncher2_wallet);

    // Fund crunchers for transaction fees and account rent
    fund_account(&mut ctx, &cruncher1_wallet, 50_000_000); // 0.05 SOL
    fund_account(&mut ctx, &cruncher2_wallet, 50_000_000); // 0.05 SOL

    // Add coordinator to pool and approve
    println!("\n[Step 2] Approving coordinator and adding self-stake");
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_wallet,
    )
    .await
    .expect("Failed to add coordinator to pool");

    approve_coordinator(&mut ctx.banks_client, &ctx.payer, &coordinator_wallet)
        .await
        .expect("Failed to approve coordinator");
    println!("  Coordinator approved: {}", coordinator_wallet);

    // Create stake account for coordinator and add self-stake
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .expect("Failed to create stake account");

    let (coordinator_deposit, _) = staking_pda::deposit_pda(&coordinator_wallet);
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &coordinator_deposit,
        150_000_000, // 150M tokens (more than 100M minimum)
    )
    .await;
    println!("  Minted 150M CRNCH to coordinator deposit");

    // Sync pool epoch before delegating
    sync_pool_epoch(&mut ctx).await;

    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        150_000_000,
    )
    .await
    .expect("Failed to add coordinator self-stake");
    println!("  Coordinator self-staked 150M CRNCH");

    // Create and start crunch
    println!("\n[Step 3] Creating and starting crunch");
    let crunch_name = "test_model_crunch";

    let crunch_pubkey = create_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        mint_pubkey,
        crunch_name.to_string(),
        1_000_000, // payout_amount
        10,        // max_models_per_cruncher
    )
    .await
    .expect("Failed to create crunch");
    println!("  Crunch created: {}", crunch_pubkey);

    // Fund the crunch reward vault (PDA created by create_crunch)
    let crunch_reward_vault = Pubkey::find_program_address(
        &[
            coordinator::constants::CRUNCH_VAULT_SEED.as_bytes(),
            crunch_pubkey.as_ref(),
        ],
        &coordinator::ID,
    )
    .0;
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &crunch_reward_vault,
        200_000, // Fund with at least total_margins (10% of 1M = 100K, use 200K to be safe)
    )
    .await;
    println!("  Funded crunch reward vault with 200K CRNCH");

    start_crunch(
        &mut ctx.banks_client,
        &ctx.coordinator,
        crunch_name,
        mint_pubkey,
    )
    .await
    .expect("Failed to start crunch");
    println!("  Crunch started");

    // Register crunchers (this creates Cruncher + CheckpointClaimRecord)
    println!("\n[Step 4] Registering crunchers");
    register_cruncher(
        &mut ctx.banks_client,
        &cruncher1,
        &ctx.payer,
        crunch_name,
        "cruncher1".to_string(),
        cruncher1_wallet,
    )
    .await
    .expect("Failed to register cruncher1");
    println!("  Cruncher1 registered");

    register_cruncher(
        &mut ctx.banks_client,
        &cruncher2,
        &ctx.payer,
        crunch_name,
        "cruncher2".to_string(),
        cruncher2_wallet,
    )
    .await
    .expect("Failed to register cruncher2");
    println!("  Cruncher2 registered");

    let (cruncher1_pda, _) = shared_pda::cruncher_pda(&cruncher1_wallet);
    let (cruncher2_pda, _) = shared_pda::cruncher_pda(&cruncher2_wallet);

    // Create 5 models (2 for cruncher1, 3 for cruncher2)
    println!("\n[Step 5] Creating model accounts");
    let model1 = Keypair::new();
    let model2 = Keypair::new();
    let model3 = Keypair::new();
    let model4 = Keypair::new();
    let model5 = Keypair::new();

    // Create Model accounts
    create_model_account(&mut ctx, &model1.pubkey(), &cruncher1_pda).await;
    create_model_account(&mut ctx, &model2.pubkey(), &cruncher1_pda).await;
    create_model_account(&mut ctx, &model3.pubkey(), &cruncher2_pda).await;
    create_model_account(&mut ctx, &model4.pubkey(), &cruncher2_pda).await;
    create_model_account(&mut ctx, &model5.pubkey(), &cruncher2_pda).await;

    println!("  Model1 (cruncher1): {}", model1.pubkey());
    println!("  Model2 (cruncher1): {}", model2.pubkey());
    println!("  Model3 (cruncher2): {}", model3.pubkey());
    println!("  Model4 (cruncher2): {}", model4.pubkey());
    println!("  Model5 (cruncher2): {}", model5.pubkey());

    // Create CrunchModels account with all 5 models
    let crunch_models_pubkey = create_crunch_models_account(
        &mut ctx,
        &crunch_pubkey,
        &[
            (model1.pubkey(), cruncher1_pda),
            (model2.pubkey(), cruncher1_pda),
            (model3.pubkey(), cruncher2_pda),
            (model4.pubkey(), cruncher2_pda),
            (model5.pubkey(), cruncher2_pda),
        ],
    )
    .await;
    println!("  CrunchModels created: {}", crunch_models_pubkey);

    // Initialize CrunchModelPool
    println!("\n[Step 6] Initializing CrunchModelPool");
    initialize_pool_header(
        &mut ctx.banks_client,
        &ctx.payer,
        &crunch_pubkey,
        STAKING_THRESHOLD,
        C_FAC,
        MM_FAC,
    )
    .await
    .expect("Failed to initialize pool header");
    println!("  Pool initialized with:");
    println!("    staking_threshold: {}", STAKING_THRESHOLD);
    println!("    c_fac: {}", C_FAC);
    println!("    mm_fac: {}", MM_FAC);

    // Add models to pool
    println!("\n[Step 7] Adding models to pool");
    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &model1.pubkey(),
        &cruncher1_pda,
        0,
    )
    .await
    .expect("Failed to add model1");
    println!("  Added model1 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &model2.pubkey(),
        &cruncher1_pda,
        0,
    )
    .await
    .expect("Failed to add model2");
    println!("  Added model2 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &model3.pubkey(),
        &cruncher2_pda,
        0,
    )
    .await
    .expect("Failed to add model3");
    println!("  Added model3 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &model4.pubkey(),
        &cruncher2_pda,
        0,
    )
    .await
    .expect("Failed to add model4");
    println!("  Added model4 to shard 0");

    add_model(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &model5.pubkey(),
        &cruncher2_pda,
        0,
    )
    .await
    .expect("Failed to add model5");
    println!("  Added model5 to shard 0");

    // Create stake accounts for crunchers and fund them
    println!("\n[Step 7.5] Creating stake accounts for crunchers");
    create_stake_account(&mut ctx.banks_client, &cruncher1, ctx.crnch_mint.pubkey())
        .await
        .expect("Failed to create stake account for cruncher1");
    println!("  Created stake account for cruncher1");

    create_stake_account(&mut ctx.banks_client, &cruncher2, ctx.crnch_mint.pubkey())
        .await
        .expect("Failed to create stake account for cruncher2");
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

    // Stake on models
    println!("\n[Step 8] Staking on models");
    stake_on_model(
        &mut ctx.banks_client,
        &cruncher1,
        &crunch_pubkey,
        &model1.pubkey(),
        0,
        STAKE_AMOUNT_1,
    )
    .await
    .expect("Failed to stake on model1");
    println!("  Cruncher1 staked {} on model1", STAKE_AMOUNT_1);

    stake_on_model(
        &mut ctx.banks_client,
        &cruncher1,
        &crunch_pubkey,
        &model2.pubkey(),
        0,
        STAKE_AMOUNT_2,
    )
    .await
    .expect("Failed to stake on model2");
    println!("  Cruncher1 staked {} on model2", STAKE_AMOUNT_2);

    stake_on_model(
        &mut ctx.banks_client,
        &cruncher2,
        &crunch_pubkey,
        &model3.pubkey(),
        0,
        STAKE_AMOUNT_3,
    )
    .await
    .expect("Failed to stake on model3");
    println!("  Cruncher2 staked {} on model3", STAKE_AMOUNT_3);

    stake_on_model(
        &mut ctx.banks_client,
        &cruncher2,
        &crunch_pubkey,
        &model4.pubkey(),
        0,
        STAKE_AMOUNT_4,
    )
    .await
    .expect("Failed to stake on model4");
    println!("  Cruncher2 staked {} on model4", STAKE_AMOUNT_4);

    stake_on_model(
        &mut ctx.banks_client,
        &cruncher2,
        &crunch_pubkey,
        &model5.pubkey(),
        0,
        STAKE_AMOUNT_5,
    )
    .await
    .expect("Failed to stake on model5");
    println!("  Cruncher2 staked {} on model5", STAKE_AMOUNT_5);

    // Fund pool reward custody
    println!("\n[Step 9] Funding pool reward custody");
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &mint_pubkey,
        &ctx.reward_custody,
        POOL_FUNDING,
    )
    .await;
    println!("  Minted {} CRNCH to pool reward custody", POOL_FUNDING);

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    println!("  Pool balance before claim: {}", pool_balance_before);

    // Advance epoch with positive performance data
    println!("\n[Step 10] Advancing epoch with performance data");
    let performance_data = vec![
        CruncherModelAdvanceRequest {
            model: model1.pubkey(),
            model_shard_index: 0,
            corr: 800_000_000, // 0.8
            mmc: 600_000_000,  // 0.6
        },
        CruncherModelAdvanceRequest {
            model: model2.pubkey(),
            model_shard_index: 0,
            corr: 500_000_000, // 0.5
            mmc: 400_000_000,  // 0.4
        },
        CruncherModelAdvanceRequest {
            model: model3.pubkey(),
            model_shard_index: 0,
            corr: 900_000_000, // 0.9
            mmc: 700_000_000,  // 0.7
        },
        CruncherModelAdvanceRequest {
            model: model4.pubkey(),
            model_shard_index: 0,
            corr: 300_000_000, // 0.3
            mmc: 200_000_000,  // 0.2
        },
        CruncherModelAdvanceRequest {
            model: model5.pubkey(),
            model_shard_index: 0,
            corr: 600_000_000, // 0.6
            mmc: 500_000_000,  // 0.5
        },
    ];

    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        performance_data,
        1, // 1 shard
    )
    .await
    .expect("Failed to advance epoch");
    println!("  Epoch advanced with 5 model performance entries");

    // Model Rewards Claim Records are now created automatically during stake_on_model

    // Claim rewards for cruncher1
    println!("\n[Step 11] Claiming rewards for cruncher1");
    let stake_positions1 = Pubkey::create_with_seed(
        &cruncher1_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    claim_model_rewards(
        &mut ctx.banks_client,
        &cruncher1,
        &crunch_pubkey,
        &cruncher1_wallet,
        &mint_pubkey,
        &ctx.slash_custody,
        &stake_positions1,
    )
    .await
    .expect("Failed to claim rewards for cruncher1");
    println!("  Cruncher1 claimed rewards");

    // Claim rewards for cruncher2
    println!("\n[Step 12] Claiming rewards for cruncher2");
    let stake_positions2 = Pubkey::create_with_seed(
        &cruncher2_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    claim_model_rewards(
        &mut ctx.banks_client,
        &cruncher2,
        &crunch_pubkey,
        &cruncher2_wallet,
        &mint_pubkey,
        &ctx.slash_custody,
        &stake_positions2,
    )
    .await
    .expect("Failed to claim rewards for cruncher2");
    println!("  Cruncher2 claimed rewards");

    // Verify final balances
    println!("\n[Step 13] Verifying final state");
    let pool_balance_after = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    println!("  Pool balance after: {}", pool_balance_after);
    println!(
        "  Tokens distributed: {}",
        pool_balance_before - pool_balance_after
    );

    assert!(
        pool_balance_after < pool_balance_before,
        "Pool balance should decrease after rewards"
    );

    println!("\n=== TEST PASSED ===");
    println!("Successfully completed full lifecycle test with positive rewards!");
}

//
// Helper functions
//

async fn create_crunch_models_account(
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

async fn create_model_account(ctx: &mut TestContext, model_pubkey: &Pubkey, owner: &Pubkey) {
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

// Note: create_model_rewards_claim_record function removed - claim records are now
// automatically created during stake_on_model instruction

fn fund_account(ctx: &mut TestContext, account: &Pubkey, lamports: u64) {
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
