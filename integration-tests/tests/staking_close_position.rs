use {
    anchor_lang::AccountDeserialize,
    integration_tests::{
        setup::{setup, SetupProps},
        staking_helpers::{instructions::close_position, positions::setup_stake_position},
        utils::clock::advance_epochs,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
    staking::{
        constants::STAKING_ACCOUNT_SEED,
        state::{StakingAccount, TargetWithParameters},
    },
};

/// Test that checks if the stake_account is updating next_index correctly
/// when new position created during partial position closure.
#[tokio::test]
async fn test_close_position_should_update_next_index() {
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let staker = Keypair::new();
    let amount = 500_000u64;

    // Setup: Create a stake position (this creates position at index 0)
    let position = setup_stake_position(&mut ctx, &staker, amount).await;

    // Verify initial state: next_index should be 1 after creating first position
    let stake_account = fetch_stake_account(&mut ctx.banks_client, &staker.pubkey()).await;
    assert_eq!(
        stake_account.next_index, 1,
        "next_index should be 1 after creating first position"
    );

    // Advance epoch to make the position LOCKED
    advance_epochs(&mut ctx, 2).await;

    // Close position partially - this should:
    // 1. Reduce the original position amount
    // 2. Create a NEW unlocking position at index 1
    // 3. Update next_index from 1 to 2
    //
    // However, due to the bug (missing mut on stake_account), next_index won't be updated!
    let coordinator_pubkey = ctx.coordinator_pubkey;
    close_position(
        &mut ctx,
        &staker,
        &position.stake_positions,
        0, // index
        TargetWithParameters::CoordinatorPool {
            coordinator: coordinator_pubkey,
        },
        100_000, // Close 100k out of 500k
    )
    .await
    .expect("close_position should succeed");

    // BUG VERIFICATION: next_index should have been updated to 2, but it's still 1
    let stake_account_after = fetch_stake_account(&mut ctx.banks_client, &staker.pubkey()).await;

    // This assertion will FAIL, demonstrating the bug
    // Expected: next_index = 2 (because a new position was created at index 1)
    // Actual: next_index = 1 (because the mut constraint is missing)
    assert_eq!(
        stake_account_after.next_index, 2,
        "BUG: next_index should be 2 after creating a new unlocking position, \
         but it's still {} because stake_account is not mutable in ClosePosition",
        stake_account_after.next_index
    );
}

/// Helper function to fetch and deserialize StakingAccount
async fn fetch_stake_account(banks_client: &mut BanksClient, user_key: &Pubkey) -> StakingAccount {
    let stake_account_pubkey = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), user_key.as_ref()],
        &staking::ID,
    )
    .0;

    let account = banks_client
        .get_account(stake_account_pubkey)
        .await
        .expect("Failed to get account")
        .expect("Account not found");

    StakingAccount::try_deserialize(&mut account.data.as_slice())
        .expect("Failed to deserialize StakingAccount")
}
