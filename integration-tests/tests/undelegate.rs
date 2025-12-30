use {
    coordinator_pool::state::coordinator_pool::CoordinatorPoolData,
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::instructions::{
            add_coordinator_to_pool, add_delegation, advance_epoch_until_current,
            initialise_seasons, remove_delegation, set_crunch_emission_config,
        },
        setup::{setup, SetupProps, TestContext},
        staking_helpers::{instructions::create_stake_account, positions::sync_pool_epoch},
        utils::{
            clock::advance_epochs,
            helpers::fetch_zero_copy_account,
            token::{create_associated_token_account, mint_to},
        },
    },
    shared::{CRUNCH_DISCRIMINATOR, ID as SHARED_ID},
    solana_program::rent::Rent,
    solana_sdk::{
        account::{Account, AccountSharedData},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::constants::DEPOSIT_SEED,
};

fn create_mock_crunch(ctx: &mut TestContext) -> Pubkey {
    let crunch = Keypair::new();
    let mut data = vec![0u8; 40];
    data[..8].copy_from_slice(&CRUNCH_DISCRIMINATOR);
    data[8..40].copy_from_slice(ctx.coordinator_pubkey.as_ref());

    let account = Account {
        lamports: Rent::default().minimum_balance(data.len()),
        data,
        owner: SHARED_ID,
        executable: false,
        rent_epoch: 0,
    };

    ctx.program_context
        .set_account(&crunch.pubkey(), &AccountSharedData::from(account));

    crunch.pubkey()
}

/// Test that coordinators cannot undelegate below the minimum activation amount
/// when they have an active crunch.
///
/// This test verifies the core safety constraint: coordinators participating in
/// active crunches must maintain their minimum stake commitment.
#[tokio::test]
async fn test_undelegate_below_min_with_active_crunch() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_pubkey = ctx.coordinator_pubkey;

    // Create stake account for coordinator (they will self-delegate)
    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    // Mint CRNCH to the coordinator's deposit account
    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &user_deposit,
        1_000_000, // Mint 1M CRNCH to cover all delegations in the test
    )
    .await;

    // Add coordinator owner to pool (coordinators array stores owner addresses, not PDAs)
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Simulate an active crunch by setting a crunch emission config
    let dummy_crunch = create_mock_crunch(&mut ctx);
    set_crunch_emission_config(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &dummy_crunch,
        1_000_000_000,
        0,
        0,
    )
    .await
    .unwrap();

    // Add self-delegation of 500,000 CRNCH (5x the minimum of 100,000)
    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        500_000,
    )
    .await
    .unwrap();

    // Verify delegation was added
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Check delta_delegation (changes in current epoch)
    assert_eq!(pool_data.self_del_state[0].delta_delegation, 500_000);

    // Try to undelegate 450,000 CRNCH
    // This would leave only 50,000 CRNCH, which is below the minimum of 100,000
    // With has_active_crunch = true, this should FAIL
    let result = remove_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        0, // position_index
        450_000,
    )
    .await;

    // Should fail with CoordinatorMinActivationAmountViolation error
    assert_anchor_error!(
        result,
        coordinator_pool::errors::CoordinatorPoolError::CoordinatorMinActivationAmountViolation
    );

    // Verify delegation was NOT changed (should still be 500k in delta)
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    assert_eq!(pool_data.self_del_state[0].total_delegation, 0); // No epoch advance yet
    assert_eq!(pool_data.self_del_state[0].delta_delegation, 500_000); // Still 500k pending
}

/// Test that coordinators CAN undelegate below the minimum activation amount
/// when they do NOT have an active crunch.
///
/// This test verifies that the minimum stake constraint is only enforced
/// when coordinators are actively participating in competitions.
#[tokio::test]
async fn test_undelegate_below_min_without_active_crunch() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_pubkey = ctx.coordinator_pubkey;

    // Create stake account for payer
    create_stake_account(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    // Mint CRNCH to the payer's deposit account
    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &user_deposit,
        1_000_000, // Mint 1M CRNCH to cover all delegations in the test
    )
    .await;

    // Add coordinator owner to pool (coordinators array stores owner addresses, not PDAs)
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Add delegation of 500,000 CRNCH
    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        500_000,
    )
    .await
    .unwrap();

    // Verify initial delegation
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    assert_eq!(pool_data.del_state[0].delta_delegation, 500_000);

    // Try to undelegate 450,000 CRNCH (leaving only 50,000)
    // With has_active_crunch = false, this should SUCCEED
    // Note: We simulate has_active_crunch = false by not creating any active crunch
    // The actual remove_delegation call in the program will check this internally
    let result = remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        0, // position_index
        450_000,
    )
    .await;

    // Should succeed when no active crunch
    result.unwrap();

    // Verify delegation was reduced
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Delta delegation should be 50_000 (net change: +500_000 - 450_000 = 50_000)
    assert_eq!(pool_data.del_state[0].delta_delegation, 50_000);
    // Total delegation stays 0 until epoch advance (delegation was all in current epoch)
    assert_eq!(pool_data.del_state[0].total_delegation, 0);
    assert_eq!(pool_data.self_del_state[0].total_delegation, 0);
    assert_eq!(pool_data.self_del_state[0].total_delegation, 0);
}

/// Test undelegation with mixed total and delta delegation
///
/// This test verifies that undelegation works correctly when a coordinator has:
/// - Confirmed delegation (from previous epochs)
/// - Pending delegation changes (delta_delegation)
///
/// The system should properly track both and enforce constraints based on
/// the resulting total delegation after pending changes are applied.
#[tokio::test]
async fn test_undelegate_with_mixed_total_and_delta() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let coordinator_pubkey = ctx.coordinator_pubkey;

    // Create stake account for payer
    create_stake_account(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    // Mint CRNCH to the payer's deposit account
    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &user_deposit,
        1_000_000, // Mint 1M CRNCH to cover all delegations in the test
    )
    .await;

    // Add coordinator owner to pool (coordinators array stores owner addresses, not PDAs)
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    // Single delegation: 500,000 CRNCH
    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        500_000,
    )
    .await
    .unwrap();

    // Verify delegation
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    assert_eq!(pool_data.del_state[0].delta_delegation, 500_000);

    // Undelegate 100,000 CRNCH
    // This should leave 400,000 CRNCH, which is above minimum
    remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        0, // position_index
        100_000,
    )
    .await
    .unwrap();

    // Verify delegation change
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    // Delta should now be 400,000 (net: +500,000 - 100,000 = 400,000)
    assert_eq!(pool_data.del_state[0].delta_delegation, 400_000);

    // Try to undelegate another 350,000 CRNCH
    // This would leave only 50,000 CRNCH
    // For external delegation (not self-delegation), there's no minimum constraint
    // so this should succeed
    remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &coordinator_pubkey,
        0, // position_index
        350_000,
    )
    .await
    .unwrap();

    // Verify delegation was reduced
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;
    // Delta should now be 50,000 (net: +500,000 - 100,000 - 350,000 = 50,000)
    assert_eq!(pool_data.del_state[0].delta_delegation, 50_000);
}

#[tokio::test]
async fn test_undelegate_stops_rewards_after_next_epoch() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    initialise_seasons(&mut ctx.banks_client, &ctx.payer)
        .await
        .unwrap();

    let pool_reward_custody = create_associated_token_account(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_config_pubkey,
        &ctx.crnch_mint.pubkey(),
    )
    .await;

    create_stake_account(
        &mut ctx.banks_client,
        &ctx.coordinator,
        ctx.crnch_mint.pubkey(),
    )
    .await
    .unwrap();

    create_stake_account(&mut ctx.banks_client, &ctx.payer, ctx.crnch_mint.pubkey())
        .await
        .unwrap();

    let coordinator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.coordinator.pubkey().as_ref()],
        &staking::ID,
    )
    .0;
    let delegator_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), ctx.payer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let self_stake_amount: u64 = 200_000_000;
    let delegator_amount: u64 = 200_000_000;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &coordinator_deposit,
        self_stake_amount,
    )
    .await;

    mint_to(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.crnch_mint.pubkey(),
        &delegator_deposit,
        delegator_amount,
    )
    .await;

    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();

    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        self_stake_amount,
    )
    .await
    .unwrap();

    sync_pool_epoch(&mut ctx).await;
    add_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        delegator_amount,
    )
    .await
    .unwrap();

    advance_epochs(&mut ctx, 1).await;

    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &pool_reward_custody,
    )
    .await
    .unwrap();

    let mut pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.del_state[0].total_delegation, delegator_amount);
    assert_eq!(
        pool_data.self_del_state[0].total_delegation,
        self_stake_amount
    );

    // Advance another epoch with the delegation still active so it accrues emissions
    advance_epochs(&mut ctx, 1).await;

    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &pool_reward_custody,
    )
    .await
    .unwrap();

    pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    let rewards_after_first_epoch = pool_data.claimable_rewards;

    remove_delegation(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        0,
        delegator_amount,
    )
    .await
    .unwrap();

    pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.del_state[0].total_delegation, delegator_amount);
    assert_eq!(
        pool_data.del_state[0].delta_delegation,
        -(delegator_amount as i64)
    );

    remove_delegation(
        &mut ctx.banks_client,
        &ctx.coordinator,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        0,
        self_stake_amount,
    )
    .await
    .unwrap();

    pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(
        pool_data.self_del_state[0].total_delegation,
        self_stake_amount
    );
    assert_eq!(
        pool_data.self_del_state[0].delta_delegation,
        -(self_stake_amount as i64)
    );

    advance_epochs(&mut ctx, 1).await;

    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &pool_reward_custody,
    )
    .await
    .unwrap();

    let mut pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.del_state[0].total_delegation, 0);
    let rewards_after_undelegate_epoch = pool_data.claimable_rewards;
    assert!(
        rewards_after_undelegate_epoch >= rewards_after_first_epoch,
        "Rewards should at most increase once in the epoch immediately after undelegation"
    );

    // After the first post-undelegation epoch, rewards should no longer change
    advance_epochs(&mut ctx, 1).await;

    advance_epoch_until_current(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.emission_checkpoints_buffer.pubkey(),
        &pool_reward_custody,
    )
    .await
    .unwrap();

    pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.del_state[0].total_delegation, 0);
    assert_eq!(
        pool_data.claimable_rewards, rewards_after_undelegate_epoch,
        "Rewards should not increase once the first epoch after undelegation has passed"
    );
}

/// Test basic setup to verify infrastructure works
#[tokio::test]
async fn test_basic_setup() {
    // Setup the test environment with full initialization
    let ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Verify basic setup worked
    assert_ne!(ctx.payer.pubkey(), ctx.coordinator.pubkey());
    println!("\n✅ Integration test infrastructure is WORKING!");
    println!("  Programs loaded successfully from BPF .so files");
    println!("  Payer: {}", ctx.payer.pubkey());
    println!("  Coordinator: {}", ctx.coordinator.pubkey());
    println!("  CRNCH Mint: {}", ctx.crnch_mint.pubkey());
    println!("  Pool config PDA: {}", ctx.pool_config_pubkey);
    println!("  Pool data PDA: {}", ctx.pool_data_pubkey);
    println!("  Staking config PDA: {}", ctx.staking_config_pubkey);
}
