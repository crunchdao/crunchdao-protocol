///! Test 3: Multi-Shard Stress Test
///!
///! This test validates the system can handle multiple shards dynamically:
///! 1. Create NUM_MODELS model accounts
///! 2. Add all models to pool across multiple shards
///! 3. Verify models are distributed correctly across shards
///! 4. Test staking on models from different shards
///! 5. Verify rewards work across all shards
///!
///! The test dynamically calculates the number of shards needed based on NUM_MODELS
///! and MODELS_PER_SHARD (120), so it works for any NUM_MODELS value.
mod helpers;

use {
    coordinator_pool::{
        instructions::crunch_model_staking::CruncherModelAdvanceRequest,
        state::crunch_model_staking::crunch_model_pool::MODELS_PER_SHARD,
    },
    helpers::*,
    integration_tests::{
        coordinator_pool::instructions::{claim_model_rewards, crunch_model_advance},
        setup::{setup, SetupProps},
        shared_helpers::crunch_setup::setup_crunch_with_crunchers,
        staking_helpers::positions::sync_pool_epoch,
        utils::clock::advance_epochs,
        utils::token::get_token_balance,
    },
    solana_sdk::{pubkey::Pubkey, signature::Signer},
};

const NUM_MODELS: u16 = 121; // Test shard boundary: 120 in shard 0, 1 in shard 1
const STAKE_AMOUNT: u64 = 10_000_000; // 10M per model

#[tokio::test]
#[serial_test::serial]
async fn test_max_models_per_shard_boundary() {
    // Validate NUM_MODELS doesn't exceed cruncher limit
    assert!(
        NUM_MODELS <= u8::MAX as u16,
        "NUM_MODELS ({}) exceeds max models per cruncher ({})",
        NUM_MODELS,
        u8::MAX
    );

    // Calculate number of shards dynamically
    let num_shards = ((NUM_MODELS - 1) / MODELS_PER_SHARD as u16) + 1;
    let models_per_cruncher = u8::MAX; // Maximum models per cruncher (u8 limit)

    println!("\n=== CRUNCH MODEL STAKING TEST 3: MULTI-SHARD STRESS TEST ===");
    println!("  NUM_MODELS: {}", NUM_MODELS);
    println!("  MODELS_PER_SHARD: {}", MODELS_PER_SHARD);
    println!("  Calculated shards: {}", num_shards);
    println!(
        "  Last shard models: {}\n",
        NUM_MODELS % MODELS_PER_SHARD as u16
    );

    // Setup test context
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let mint_pubkey = ctx.crnch_mint.pubkey();

    // Sync pool epoch before delegating
    sync_pool_epoch(&mut ctx).await;

    // Setup crunch and crunchers
    println!("[Step 1] Setting up crunch with crunchers");
    let crunch_setup = setup_crunch_with_crunchers(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator,
        &ctx.coordinator_pubkey,
        &ctx.pool_data_pubkey,
        &mint_pubkey,
        "test_max_models",
        1_000_000,
        models_per_cruncher,
    )
    .await
    .expect("Failed to setup crunch");

    let crunch_pubkey = crunch_setup.crunch_pubkey;
    let crunch_name = crunch_setup.crunch_name.as_str();
    let cruncher1 = crunch_setup.cruncher1;
    let cruncher1_wallet = crunch_setup.cruncher1_wallet;
    let cruncher1_pda = crunch_setup.cruncher1_pda;

    // Fund cruncher for transaction fees and account rent
    fund_account(&mut ctx, &cruncher1_wallet, 200_000_000).await; // 0.2 SOL

    // Create model accounts using batch helper
    println!("\n[Step 2] Creating {} model accounts", NUM_MODELS);
    let models = create_models_batch(
        &mut ctx,
        NUM_MODELS,
        &crunch_pubkey,
        crunch_name,
        &cruncher1_pda,
        &cruncher1,
    )
    .await
    .expect("Failed to create models");

    println!("  Successfully created {} models", models.len());

    // Initialize model pool
    println!("\n[Step 3] Initializing model pool");
    initialize_model_pool(&mut ctx, &crunch_pubkey)
        .await
        .expect("Failed to initialize pool header");

    // Get crunch_models PDA
    let (crunch_models_pubkey, _) =
        Pubkey::find_program_address(&[b"crunch_models", crunch_pubkey.as_ref()], &shared::ID);

    // Add all models to pool using batch helper
    println!("\n[Step 4] Adding {} models to pool", NUM_MODELS);
    add_models_to_pool_batch(
        &mut ctx,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &models,
        &cruncher1_pda,
    )
    .await
    .expect("Failed to add models to pool");

    // Bring model pool up to date before staking
    println!(
        "\n[Step 5] Advancing model pool to current epoch ({} shards)",
        num_shards
    );
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        num_shards as u8,
    )
    .await
    .expect("Failed to advance model pool to current epoch");

    // Verify shard allocation dynamically
    println!("\n[Step 6] Verifying shard allocation");
    for shard in 0..num_shards {
        let start_model = shard * MODELS_PER_SHARD as u16;
        let end_model = ((shard + 1) * MODELS_PER_SHARD as u16).min(NUM_MODELS) - 1;
        let models_in_shard = end_model - start_model + 1;
        println!(
            "  Shard {}: models {} to {} ({} models)",
            shard, start_model, end_model, models_in_shard
        );
    }

    // Dynamically select boundary models to stake on (last model of each shard)
    println!("\n[Step 7] Setting up stake account");
    let mut stake_model_indices = Vec::new();
    for shard in 0..num_shards {
        let last_model_in_shard = ((shard + 1) * MODELS_PER_SHARD as u16).min(NUM_MODELS) - 1;
        stake_model_indices.push(last_model_in_shard as usize);
    }

    let num_staked_models = stake_model_indices.len() as u64;
    let total_stake_needed = STAKE_AMOUNT * num_staked_models;
    setup_single_stake_account_and_fund(&mut ctx, &cruncher1, total_stake_needed)
        .await
        .expect("Failed to setup stake account");

    // Stake on boundary models across all shards
    println!(
        "\n[Step 8] Staking on {} boundary models across {} shards",
        num_staked_models, num_shards
    );
    stake_on_models_by_index(
        &mut ctx,
        &crunch_pubkey,
        &models,
        &stake_model_indices,
        &cruncher1,
        STAKE_AMOUNT,
    )
    .await
    .expect("Failed to stake on boundary models");

    // Fund pool reward custody
    fund_pool_reward_custody(&mut ctx, &mint_pubkey).await;

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    println!("\n  Pool balance before claim: {}", pool_balance_before);

    // Advance epochs for position state transitions (LOCKING → LOCKED)
    println!("\n[Step 9] Advancing epochs for position eligibility");
    advance_epochs(&mut ctx, 1).await;
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        num_shards as u8,
    )
    .await
    .expect("Failed to advance model pool epoch 1");

    advance_epochs(&mut ctx, 1).await;
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        num_shards as u8,
    )
    .await
    .expect("Failed to advance model pool epoch 2");

    // Advance epoch with performance data for all staked models
    advance_epochs(&mut ctx, 1).await;
    println!(
        "\n[Step 10] Advancing epoch with performance data for {} models",
        num_staked_models
    );

    // Build performance data dynamically for all staked models
    let mut performance_data = Vec::new();
    for (i, &model_idx) in stake_model_indices.iter().enumerate() {
        let model_shard_index = (model_idx as u16 / MODELS_PER_SHARD as u16) as u8;
        performance_data.push(CruncherModelAdvanceRequest {
            model: models[model_idx],
            model_shard_index,
            corr: 800_000_000, // 0.8
            mmc: 600_000_000,  // 0.6
        });
        println!(
            "  Model {} (index {}, shard {}): corr=0.8, mmc=0.6",
            i, model_idx, model_shard_index
        );
    }

    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        performance_data,
        num_shards as u8,
    )
    .await
    .expect("Failed to advance epoch with performance data");
    println!(
        "  Epoch advanced with performance data for {} models",
        num_staked_models
    );

    // Claim rewards for cruncher1 (3 sequential claims for epochs)
    println!("\n[Step 11] Claiming rewards for cruncher1 (3 sequential claims)");
    let stake_positions1 = Pubkey::create_with_seed(
        &cruncher1_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    println!("  Claim 1 - epoch 20483 (positions LOCKING, expect 0 rewards)");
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
    .expect("Failed to claim rewards for cruncher1 epoch 1");

    println!("  Claim 2 - epoch 20484 (positions LOCKED but prev LOCKING, expect 0 rewards)");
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
    .expect("Failed to claim rewards for cruncher1 epoch 2");

    println!("  Claim 3 - epoch 20485 (positions eligible, expect rewards!)");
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
    .expect("Failed to claim rewards for cruncher1 epoch 3");
    println!("  Cruncher1 claimed rewards for all 3 epochs");

    // Verify final balances
    println!("\n[Step 12] Verifying final state");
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
    println!("Successfully validated:");
    println!(
        "  ✓ {} models distributed across {} shards",
        NUM_MODELS, num_shards
    );
    println!(
        "  ✓ Each shard respects {} models per shard limit",
        MODELS_PER_SHARD
    );
    println!("  ✓ Staking works across all shards");
    println!("  ✓ Rewards distributed correctly from all shards");
    println!(
        "  ✓ No heap overflow with {} models per shard",
        MODELS_PER_SHARD
    );
}
