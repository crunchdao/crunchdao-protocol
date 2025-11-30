use {
    coordinator_pool::{
        constants::SLASH_EVENT_SEED,
        errors::CoordinatorPoolError,
        state::{coordinator_pool::CoordinatorPoolData, slash::SlashEvent},
    },
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::instructions::{add_coordinator_to_pool, create_slash_event},
        setup::{setup, SetupProps},
        utils::helpers::{fetch_account_data, fetch_zero_copy_account},
    },
    solana_sdk::pubkey::Pubkey,
};

#[tokio::test]
async fn test_create_slash_event_with_wrong_payer() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    let slash_ratio = 500_000; // 50%
    let index = 0;
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.coordinator, // ← Wrong payer! (payer is the reward_program_authority)
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        index,
        slash_ratio,
    )
    .await;

    // Assert it failed with the specific error
    assert_anchor_error!(result, CoordinatorPoolError::RewardProgramAuthorityRequired);
}

#[tokio::test]
async fn test_create_slash_event() {
    // Setup with full initialization
    let mut ctx = setup(SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    })
    .await;

    // Add coordinator to the pool first
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
    )
    .await
    .unwrap();

    // Create slash event
    let slash_ratio = 500_000; // 50%
    let index = 0;
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        index,
        slash_ratio,
    )
    .await;
    result.unwrap();

    // Verify pool data updated
    let pool_data = fetch_zero_copy_account::<CoordinatorPoolData>(
        &mut ctx.banks_client,
        &ctx.pool_data_pubkey,
    )
    .await;

    assert_eq!(pool_data.num_slash_events[0], 1);

    // Derive the slash event PDA
    let slash_event_pda = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            ctx.coordinator_pubkey.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    // Fetch and verify the slash event account
    let slash_event = fetch_account_data::<SlashEvent>(
        &mut ctx.banks_client,
        &slash_event_pda,
    )
    .await;

    // Assert all fields are correctly set
    assert!(slash_event.epoch > 0, "Epoch should be greater than 0");
    assert_eq!(slash_event.slash_ratio, slash_ratio);
    assert_eq!(slash_event.slash_custody, ctx.slash_custody);
}
