use {
    coordinator_pool::state::coordinator_pool::CoordinatorPoolData,
    integration_tests::{
        coordinator_pool::instructions::{add_coordinator_to_pool, create_slash_event},
        setup::{setup, SetupProps},
        utils::helpers::fetch_zero_copy_account,
    },
    solana_sdk::signer::Signer,
};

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
}
