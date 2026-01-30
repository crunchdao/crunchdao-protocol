///! Test 1: Single Shard Positive Rewards
///!
///! This test executes the full lifecycle for Crunch model staking with positive rewards:
///! 1. Initialize CrunchModelPool
///! 2. Add models to the pool
///! 3. Stake tokens on models
///! 4. Advance epoch with positive performance data
///! 5. Claim rewards
///! 6. Verify token transfers and state updates
mod helpers;

use {
    coordinator_pool::instructions::crunch_model_staking::CruncherModelAdvanceRequest,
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

    let mint_pubkey = ctx.crnch_mint.pubkey();

    // Sync pool epoch before delegating
    sync_pool_epoch(&mut ctx).await;

    // Setup crunch and crunchers using helper
    println!("[Step 1-4] Setting up crunch with crunchers");
    let crunch_setup = setup_crunch_with_crunchers(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator,
        &ctx.coordinator_pubkey,
        &ctx.pool_data_pubkey,
        &mint_pubkey,
        "test_model_crunch",
        1_000_000, // payout_amount
        10,        // max_models_per_cruncher
    )
    .await
    .expect("Failed to setup crunch");

    let crunch_pubkey = crunch_setup.crunch_pubkey;
    let _crunch_name = crunch_setup.crunch_name.as_str();
    let cruncher1 = crunch_setup.cruncher1;
    let cruncher2 = crunch_setup.cruncher2;
    let cruncher1_wallet = crunch_setup.cruncher1_wallet;
    let cruncher2_wallet = crunch_setup.cruncher2_wallet;
    let cruncher1_pda = crunch_setup.cruncher1_pda;
    let cruncher2_pda = crunch_setup.cruncher2_pda;

    // Fund crunchers for transaction fees and account rent
    fund_account(&mut ctx, &cruncher1_wallet, 50_000_000).await; // 0.05 SOL
    fund_account(&mut ctx, &cruncher2_wallet, 50_000_000).await; // 0.05 SOL

    let (models, crunch_models_pubkey) = setup_models_and_pool(
        &mut ctx,
        &crunch_pubkey,
        &cruncher1_pda,
        &cruncher2_pda,
        &cruncher1,
        &cruncher2,
        _crunch_name,
    )
    .await
    .expect("Failed to setup models and pool");

    initialize_model_pool(&mut ctx, &crunch_pubkey)
        .await
        .expect("Failed to initialize pool header");

    add_models_to_pool(
        &mut ctx,
        &crunch_pubkey,
        &crunch_models_pubkey,
        &models,
        &cruncher1_pda,
        &cruncher2_pda,
    )
    .await
    .expect("Failed to add models to pool");

    // Bring model pool up to date before staking
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        1,
    )
    .await
    .expect("Failed to advance model pool to current epoch");

    setup_stake_accounts_and_fund(&mut ctx, &cruncher1, &cruncher2)
        .await
        .expect("Failed to setup stake accounts");

    stake_on_all_models(&mut ctx, &crunch_pubkey, &models, &cruncher1, &cruncher2)
        .await
        .expect("Failed to stake on models");

    fund_pool_reward_custody(&mut ctx, &mint_pubkey).await;

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    println!("  Pool balance before claim: {}", pool_balance_before);

    // NOTE: crunch_model_advance is gated on current epoch, so advance the clock
    advance_epochs(&mut ctx, 1).await;
    println!("\n[Step 10] Advancing epoch with performance data");
    let performance_data = vec![
        CruncherModelAdvanceRequest {
            model: models.model1,
            model_shard_index: 0,
            corr: 800_000_000, // 0.8
            mmc: 600_000_000,  // 0.6
        },
        CruncherModelAdvanceRequest {
            model: models.model2,
            model_shard_index: 0,
            corr: 500_000_000, // 0.5
            mmc: 400_000_000,  // 0.4
        },
        CruncherModelAdvanceRequest {
            model: models.model3,
            model_shard_index: 0,
            corr: 900_000_000, // 0.9
            mmc: 700_000_000,  // 0.7
        },
        CruncherModelAdvanceRequest {
            model: models.model4,
            model_shard_index: 0,
            corr: 300_000_000, // 0.3
            mmc: 200_000_000,  // 0.2
        },
        CruncherModelAdvanceRequest {
            model: models.model5,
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
