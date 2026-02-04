///! Test 2: Single Shard Negative Rewards
///!
///! This test executes the full lifecycle for Crunch model staking with negative rewards:
///! 1. Initialize CrunchModelPool
///! 2. Add models to the pool
///! 3. Stake tokens on models
///! 4. Advance epoch with negative performance data (negative correlations)
///! 5. Claim rewards (should be 0 or minimal since models performed poorly)
///! 6. Verify no significant token transfers occurred
mod helpers;

use {
    coordinator_pool::instructions::crunch_model_staking::CruncherModelAdvanceRequest,
    helpers::*,
    integration_tests::{
        coordinator_pool::instructions::{claim_model_rewards, crunch_model_advance},
        setup::STARTING_EPOCH,
        setup::{setup, SetupProps},
        shared_helpers::crunch_setup::setup_crunch_with_crunchers,
        staking_helpers::positions::sync_pool_epoch,
        utils::clock::{advance_epochs, set_epoch},
        utils::token::get_token_balance,
    },
    solana_sdk::{pubkey::Pubkey, signature::Signer},
};

#[tokio::test]
#[serial_test::serial]
async fn test_single_shard_negative_rewards() {
    println!("\n=== CRUNCH MODEL STAKING TEST 2: NEGATIVE REWARDS ===\n");

    // Setup test context
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let mint_pubkey = ctx.crnch_mint.pubkey();

    // Freeze clock to keep epoch sync deterministic.
    set_epoch(&mut ctx, STARTING_EPOCH).await;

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

    // Get cruncher1's deposit custody PDA
    let (cruncher1_deposit_custody, _) =
        Pubkey::find_program_address(&[b"deposit", cruncher1_wallet.as_ref()], &staking::ID);

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    let slash_custody_balance_before =
        get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;
    let cruncher1_deposit_balance_before =
        get_token_balance(&mut ctx.banks_client, &cruncher1_deposit_custody).await;

    println!("  Pool balance before claim: {}", pool_balance_before);
    println!(
        "  Slash custody balance before claim: {}",
        slash_custody_balance_before
    );
    println!(
        "  Cruncher1 deposit balance before claim: {}",
        cruncher1_deposit_balance_before
    );

    // NOTE: Positions need to be LOCKED for at least one epoch to be eligible for slashing
    // Position state timeline:
    // - Epoch 20483 (staking epoch): Positions are LOCKING (activation_epoch = 20484)
    // - Epoch 20484: Positions become LOCKED (but prev state was LOCKING - not eligible yet)
    // - Epoch 20485: Positions are LOCKED (prev state was LOCKED - now eligible!)

    println!("\n[Step 9.5] Advancing epoch to transition positions LOCKING → LOCKED");
    advance_epochs(&mut ctx, 1).await;
    // Advance the pool to keep last_updated_epoch in sync
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        1,
    )
    .await
    .expect("Failed to advance model pool epoch 1");

    println!("\n[Step 9.6] Advancing epoch again so positions are LOCKED with prev LOCKED");
    advance_epochs(&mut ctx, 1).await;
    // Advance the pool to keep last_updated_epoch in sync
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        1,
    )
    .await
    .expect("Failed to advance model pool epoch 2");

    // NOTE: crunch_model_advance is gated on current epoch, so advance the clock
    advance_epochs(&mut ctx, 1).await;
    println!("\n[Step 10] Advancing epoch with NEGATIVE performance data");
    // NEGATIVE PERFORMANCE: All models have negative correlations
    let performance_data = vec![
        CruncherModelAdvanceRequest {
            model: models.model1,
            model_shard_index: 0,
            corr: -900_000_000, // -0.9 (negative correlation)
            mmc: -700_000_000,  // -0.7
        },
        CruncherModelAdvanceRequest {
            model: models.model2,
            model_shard_index: 0,
            corr: -800_000_000, // -0.8
            mmc: -600_000_000,  // -0.6
        },
        CruncherModelAdvanceRequest {
            model: models.model3,
            model_shard_index: 0,
            corr: -500_000_000, // -0.5
            mmc: -300_000_000,  // -0.3
        },
        CruncherModelAdvanceRequest {
            model: models.model4,
            model_shard_index: 0,
            corr: -600_000_000, // -0.6
            mmc: -400_000_000,  // -0.4
        },
        CruncherModelAdvanceRequest {
            model: models.model5,
            model_shard_index: 0,
            corr: -700_000_000, // -0.7
            mmc: -500_000_000,  // -0.5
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

    // Claim rewards for cruncher1 - need to claim sequentially through epochs
    // Epoch 20483: LOCKING - active_stake = 0, no slashing
    // Epoch 20484: LOCKED but prev LOCKING - active_stake = 0, no slashing
    // Epoch 20485: LOCKED with prev LOCKED - active_stake > 0, slashing occurs!
    println!("\n[Step 11] Claiming rewards for cruncher1 (3 sequential claims)");
    let stake_positions1 = Pubkey::create_with_seed(
        &cruncher1_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    println!("  Claim 1 - epoch 20483 (positions LOCKING, expect no slashing)");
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

    println!("  Claim 2 - epoch 20484 (positions LOCKED but prev LOCKING, expect no slashing)");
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

    println!("  Claim 3 - epoch 20485 (positions eligible, expect slashing!)");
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
    println!("  Cruncher1 claimed for all 3 epochs");

    // Claim rewards for cruncher2
    println!("\n[Step 12] Claiming rewards for cruncher2 (3 sequential claims)");
    let stake_positions2 = Pubkey::create_with_seed(
        &cruncher2_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    println!("  Claim 1 - epoch 20483 (positions LOCKING, expect no slashing)");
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
    .expect("Failed to claim rewards for cruncher2 epoch 1");

    println!("  Claim 2 - epoch 20484 (positions LOCKED but prev LOCKING, expect no slashing)");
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
    .expect("Failed to claim rewards for cruncher2 epoch 2");

    println!("  Claim 3 - epoch 20485 (positions eligible, expect slashing!)");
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
    .expect("Failed to claim rewards for cruncher2 epoch 3");
    println!("  Cruncher2 claimed for all 3 epochs");

    // Verify final state - with negative correlations, stakes are slashed
    println!("\n[Step 13] Verifying final state");
    let pool_balance_after = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    let slash_custody_balance_after =
        get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;
    let cruncher1_deposit_balance_after =
        get_token_balance(&mut ctx.banks_client, &cruncher1_deposit_custody).await;

    println!("  Pool balance after: {}", pool_balance_after);
    println!(
        "  Slash custody balance after: {}",
        slash_custody_balance_after
    );
    println!(
        "  Cruncher1 deposit balance after: {}",
        cruncher1_deposit_balance_after
    );

    let tokens_distributed = if pool_balance_before >= pool_balance_after {
        pool_balance_before - pool_balance_after
    } else {
        0
    };
    println!("  Tokens distributed from pool: {}", tokens_distributed);

    // With negative correlations, no rewards are distributed from the pool
    assert_eq!(
        tokens_distributed, 0,
        "With negative performance, no rewards should be distributed from pool. Got: {}",
        tokens_distributed
    );

    // Calculate expected slash amounts
    // NOTE: Reward fractions are clipped to [-0.05, +0.05] (±50_000_000 in FRAC_64)
    // Even though we submitted -0.9, -0.8, etc., they're all clipped to -0.05
    // Slashing only occurs in epoch 20485 (3rd claim) when positions are LOCKED with prev LOCKED
    // Formula: slash_amount = (active_stake * abs(reward_fraction) / 1000) / 1_000_000
    // With clipping: slash_amount = active_stake * 0.05 (5% of stake)
    //
    // Cruncher1:
    //   Model1: 30M * 0.05 = 1.5M slashed
    //   Model2: 20M * 0.05 = 1.0M slashed
    //   Total: 2.5M
    // Cruncher2:
    //   Model3: 40M * 0.05 = 2.0M slashed
    //   Model4: 25M * 0.05 = 1.25M slashed
    //   Model5: 15M * 0.05 = 0.75M slashed
    //   Total: 4.0M
    // Grand total: 6.5M tokens slashed
    let expected_slash_cruncher1 = 2_500_000u64;
    let expected_slash_total = 6_500_000u64;

    let tokens_slashed = if slash_custody_balance_after > slash_custody_balance_before {
        slash_custody_balance_after - slash_custody_balance_before
    } else {
        0
    };
    println!("\n[Slash Verification]");
    println!("  Expected slash amount: {}", expected_slash_cruncher1);
    println!("  Actual slash amount: {}", tokens_slashed);
    println!(
        "  Cruncher1 deposit decrease: {}",
        cruncher1_deposit_balance_before.saturating_sub(cruncher1_deposit_balance_after)
    );

    // Verify exact total slash amount (all crunchers)
    assert_eq!(
        tokens_slashed, expected_slash_total,
        "Expected {} tokens slashed total (5% of all stakes due to clipping), got: {}",
        expected_slash_total, tokens_slashed
    );

    // Verify tokens were deducted from cruncher1's deposit
    let deposit_decrease =
        cruncher1_deposit_balance_before.saturating_sub(cruncher1_deposit_balance_after);
    assert_eq!(
        deposit_decrease, expected_slash_cruncher1,
        "Expected {} tokens deducted from cruncher1 deposit (5% of 50M), got: {}",
        expected_slash_cruncher1, deposit_decrease
    );

    // Verify cruncher1's slash was part of total
    assert!(
        tokens_slashed >= deposit_decrease,
        "Total slash {} should include cruncher1's slash {}",
        tokens_slashed,
        deposit_decrease
    );

    println!("\n=== TEST PASSED ===");
    println!("Successfully completed full lifecycle test with negative rewards!");
    println!("Verified:");
    println!("  ✓ No rewards distributed from pool");
    println!(
        "  ✓ Total slash: {} tokens (5% of all stakes)",
        tokens_slashed
    );
    println!(
        "  ✓ Cruncher1 slash: {} tokens (5% of 50M)",
        deposit_decrease
    );
    println!("  ✓ Reward fractions clipped to -0.05 (from -0.9, -0.8, etc.)");
    println!("  ✓ Tokens transferred from deposits to slash custody");
}
