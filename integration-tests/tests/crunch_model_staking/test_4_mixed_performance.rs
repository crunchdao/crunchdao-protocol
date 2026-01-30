///! Test 4: Mixed Performance - Positive and Negative Rewards
///!
///! This test validates that the system correctly handles mixed performance scenarios
///! where some models earn rewards (positive corr/mmc) while others get slashed
///! (negative corr/mmc) within the same epoch. This is a realistic production scenario.
///!
///! Test Flow:
///! 1. Initialize CrunchModelPool with 5 models
///! 2. Stake tokens on all models
///! 3. Advance epoch with mixed performance data:
///!    - Model 1 & 2: Positive performance (earn rewards)
///!    - Model 3: Zero performance (no rewards/slashing)
///!    - Model 4 & 5: Negative performance (get slashed)
///! 4. Claim rewards and verify:
///!    - Cruncher1 receives net positive rewards (models 1 & 2 outweigh any slashing)
///!    - Cruncher2 receives net negative (slashed more than rewarded)
///!    - Pool balance decreases (rewards distributed)
///!    - Slash custody increases (slashed tokens transferred)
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
#[serial_test::serial]
async fn test_mixed_performance_rewards_and_slashing() {
    println!("\n=== CRUNCH MODEL STAKING TEST 4: MIXED PERFORMANCE ===\n");

    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let mint_pubkey = ctx.crnch_mint.pubkey();

    sync_pool_epoch(&mut ctx).await;

    println!("[Step 1-4] Setting up crunch with crunchers");
    let crunch_setup = setup_crunch_with_crunchers(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.coordinator,
        &ctx.coordinator_pubkey,
        &ctx.pool_data_pubkey,
        &mint_pubkey,
        "test_mixed_perf",
        1_000_000,
        10,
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

    fund_account(&mut ctx, &cruncher1_wallet, 50_000_000).await;
    fund_account(&mut ctx, &cruncher2_wallet, 50_000_000).await;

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

    // Get deposit custody PDAs for balance tracking
    let (cruncher1_deposit_custody, _) =
        Pubkey::find_program_address(&[b"deposit", cruncher1_wallet.as_ref()], &staking::ID);
    let (cruncher2_deposit_custody, _) =
        Pubkey::find_program_address(&[b"deposit", cruncher2_wallet.as_ref()], &staking::ID);

    let pool_balance_before = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    let slash_custody_balance_before =
        get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;
    let cruncher1_deposit_balance_before =
        get_token_balance(&mut ctx.banks_client, &cruncher1_deposit_custody).await;
    let cruncher2_deposit_balance_before =
        get_token_balance(&mut ctx.banks_client, &cruncher2_deposit_custody).await;

    println!("\n[Initial Balances]");
    println!("  Pool reward custody: {}", pool_balance_before);
    println!("  Slash custody: {}", slash_custody_balance_before);
    println!("  Cruncher1 deposit: {}", cruncher1_deposit_balance_before);
    println!("  Cruncher2 deposit: {}", cruncher2_deposit_balance_before);

    // Advance epochs for position state transitions
    println!("\n[Step 9.5] Advancing epoch to transition positions LOCKING → LOCKED");
    advance_epochs(&mut ctx, 1).await;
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
    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        Vec::new(),
        1,
    )
    .await
    .expect("Failed to advance model pool epoch 2");

    advance_epochs(&mut ctx, 1).await;
    println!("\n[Step 10] Advancing epoch with MIXED performance data");
    println!("  Stake distribution:");
    println!("    Cruncher1: Model1=30M, Model2=20M (total: 50M)");
    println!("    Cruncher2: Model3=40M, Model4=25M, Model5=15M (total: 80M)");
    println!("\n  Performance data:");
    println!("    Model1: corr=+0.9, mmc=+0.7 (POSITIVE - rewards)");
    println!("    Model2: corr=+0.5, mmc=+0.4 (POSITIVE - rewards)");
    println!("    Model3: corr=0.0,  mmc=0.0  (ZERO - no change)");
    println!("    Model4: corr=-0.8, mmc=-0.6 (NEGATIVE - slashed)");
    println!("    Model5: corr=-0.9, mmc=-0.7 (NEGATIVE - slashed)");

    let performance_data = vec![
        CruncherModelAdvanceRequest {
            model: models.model1,
            model_shard_index: 0,
            corr: 900_000_000, // +0.9 - strong positive
            mmc: 700_000_000,  // +0.7
        },
        CruncherModelAdvanceRequest {
            model: models.model2,
            model_shard_index: 0,
            corr: 500_000_000, // +0.5 - moderate positive
            mmc: 400_000_000,  // +0.4
        },
        CruncherModelAdvanceRequest {
            model: models.model3,
            model_shard_index: 0,
            corr: 0, // 0.0 - neutral
            mmc: 0,  // 0.0
        },
        CruncherModelAdvanceRequest {
            model: models.model4,
            model_shard_index: 0,
            corr: -800_000_000, // -0.8 - strong negative
            mmc: -600_000_000,  // -0.6
        },
        CruncherModelAdvanceRequest {
            model: models.model5,
            model_shard_index: 0,
            corr: -900_000_000, // -0.9 - very strong negative
            mmc: -700_000_000,  // -0.7
        },
    ];

    crunch_model_advance(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &crunch_pubkey,
        performance_data,
        1,
    )
    .await
    .expect("Failed to advance epoch");
    println!("\n  Epoch advanced with mixed performance data");

    // Claim rewards for cruncher1 (3 sequential claims)
    println!("\n[Step 11] Claiming for cruncher1 (models with positive performance)");
    let stake_positions1 = Pubkey::create_with_seed(
        &cruncher1_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    println!("  Claim 1 - epoch 20483 (positions LOCKING, expect 0)");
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

    println!("  Claim 2 - epoch 20484 (positions LOCKED but prev LOCKING, expect 0)");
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
    println!("  Cruncher1 claimed for all 3 epochs");

    // Claim rewards for cruncher2 (mixed: model3=neutral, model4&5=negative)
    println!("\n[Step 12] Claiming for cruncher2 (mixed: 1 neutral, 2 negative)");
    let stake_positions2 = Pubkey::create_with_seed(
        &cruncher2_wallet,
        staking::constants::STAKING_POSITIONS_SEED,
        &staking::ID,
    )
    .expect("Failed to create stake positions pubkey");

    println!("  Claim 1 - epoch 20483 (positions LOCKING, expect 0)");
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

    println!("  Claim 2 - epoch 20484 (positions LOCKED but prev LOCKING, expect 0)");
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

    // Verify final state
    println!("\n[Step 13] Verifying final state and balances");
    let pool_balance_after = get_token_balance(&mut ctx.banks_client, &ctx.reward_custody).await;
    let slash_custody_balance_after =
        get_token_balance(&mut ctx.banks_client, &ctx.slash_custody).await;
    let cruncher1_deposit_balance_after =
        get_token_balance(&mut ctx.banks_client, &cruncher1_deposit_custody).await;
    let cruncher2_deposit_balance_after =
        get_token_balance(&mut ctx.banks_client, &cruncher2_deposit_custody).await;

    println!("\n[Final Balances]");
    println!("  Pool reward custody: {}", pool_balance_after);
    println!("  Slash custody: {}", slash_custody_balance_after);
    println!("  Cruncher1 deposit: {}", cruncher1_deposit_balance_after);
    println!("  Cruncher2 deposit: {}", cruncher2_deposit_balance_after);

    let tokens_distributed = if pool_balance_before >= pool_balance_after {
        pool_balance_before - pool_balance_after
    } else {
        0
    };
    let tokens_slashed = if slash_custody_balance_after > slash_custody_balance_before {
        slash_custody_balance_after - slash_custody_balance_before
    } else {
        0
    };
    let cruncher1_gain =
        cruncher1_deposit_balance_after.saturating_sub(cruncher1_deposit_balance_before);
    let cruncher1_loss =
        cruncher1_deposit_balance_before.saturating_sub(cruncher1_deposit_balance_after);
    let cruncher2_gain =
        cruncher2_deposit_balance_after.saturating_sub(cruncher2_deposit_balance_before);
    let cruncher2_loss =
        cruncher2_deposit_balance_before.saturating_sub(cruncher2_deposit_balance_after);

    println!("\n[Balance Changes]");
    println!("  Tokens distributed from pool: {}", tokens_distributed);
    println!("  Tokens slashed to custody: {}", tokens_slashed);
    if cruncher1_gain > 0 {
        println!("  Cruncher1 gained: {} (net positive)", cruncher1_gain);
    } else {
        println!("  Cruncher1 lost: {} (net negative)", cruncher1_loss);
    }
    if cruncher2_gain > 0 {
        println!("  Cruncher2 gained: {} (net positive)", cruncher2_gain);
    } else {
        println!("  Cruncher2 lost: {} (net negative)", cruncher2_loss);
    }

    // Assertions
    println!("\n[Verification]");

    // Pool should have distributed rewards (balance decreased)
    assert!(
        pool_balance_after < pool_balance_before,
        "Pool balance should decrease due to positive rewards"
    );
    println!("  ✓ Pool distributed rewards");

    // Slash custody should have received slashed tokens (balance increased)
    assert!(
        slash_custody_balance_after > slash_custody_balance_before,
        "Slash custody should increase due to negative performance slashing"
    );
    println!("  ✓ Slash custody received slashed tokens");

    // Cruncher1 should have net positive (gained rewards from model1 & model2)
    assert!(
        cruncher1_deposit_balance_after > cruncher1_deposit_balance_before,
        "Cruncher1 should have net positive from positive performance models"
    );
    println!("  ✓ Cruncher1 has net positive balance (rewards > slashing)");

    // Cruncher2 should have net negative (slashed from model4 & model5, neutral from model3)
    // NOTE: With clipping to ±0.05, expected slash = 5% per model
    // Model3: 0% (zero performance)
    // Model4: 25M * 0.05 = 1.25M slashed
    // Model5: 15M * 0.05 = 0.75M slashed
    // Total expected slash for cruncher2: 2.0M
    let expected_cruncher2_slash = 2_000_000u64;

    assert_eq!(
        cruncher2_loss, expected_cruncher2_slash,
        "Cruncher2 should be slashed exactly {} (5% of model4+model5 stakes)",
        expected_cruncher2_slash
    );
    println!(
        "  ✓ Cruncher2 slashed exactly {} tokens (5% of negative model stakes)",
        cruncher2_loss
    );

    // Total tokens slashed should match cruncher2's loss (cruncher1 had no negative models)
    assert_eq!(
        tokens_slashed, expected_cruncher2_slash,
        "Total slash should equal cruncher2's slash (cruncher1 had no negative models)"
    );
    println!("  ✓ Total slashed tokens match expected amount");

    // Verify rewards were distributed (cruncher1 gained more than just avoiding slashes)
    assert!(cruncher1_gain > 0, "Cruncher1 should have received rewards");
    println!(
        "  ✓ Cruncher1 received {} tokens in rewards",
        cruncher1_gain
    );

    println!("\n=== TEST PASSED ===");
    println!("Successfully validated mixed performance scenario!");
    println!("\nSummary:");
    println!(
        "  • Positive models (1,2): {} tokens rewarded to cruncher1",
        cruncher1_gain
    );
    println!("  • Neutral model (3): 0 tokens (no change)");
    println!(
        "  • Negative models (4,5): {} tokens slashed from cruncher2",
        cruncher2_loss
    );
    println!("  • Pool distributed: {} tokens", tokens_distributed);
    println!("  • Slash custody received: {} tokens", tokens_slashed);
    println!("\n  ✓ Both reward and slash mechanisms work correctly in same epoch");
    println!("  ✓ Zero performance results in no balance change");
    println!("  ✓ Negative scores clipped to -0.05 (5% max slash)");
}
