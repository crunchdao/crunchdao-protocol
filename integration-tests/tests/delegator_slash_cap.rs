use {
    coordinator_pool::errors::CoordinatorPoolError,
    integration_tests::{
        assert_anchor_error,
        coordinator_pool::instructions::{
            add_coordinator_to_pool, create_slash_event, update_max_delegator_slash_ratio,
        },
        setup::{setup, SetupProps},
    },
    solana_sdk::signature::Signer,
};

fn setup_props() -> SetupProps {
    SetupProps {
        init_coordinator_pool: true,
        init_coordinator: true,
        init_staking: true,
        init_mint: true,
    }
}

/// Helper: add coordinator to pool (needed before creating slash events)
async fn setup_coordinator(ctx: &mut integration_tests::setup::TestContext) {
    add_coordinator_to_pool(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator.pubkey(),
    )
    .await
    .unwrap();
}

// ============================================================================
// create_slash_event: delegator slash cap enforcement
// ============================================================================

#[tokio::test]
async fn test_create_slash_event_rejects_delegate_ratio_above_cap() {
    let mut ctx = setup(setup_props()).await;
    setup_coordinator(&mut ctx).await;

    // Pool initialized with max_delegator_slash_ratio = 300_000 (30%)
    // Attempt 31% delegator slash → should fail
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        0,
        500_000, // 50% self-stake (allowed)
        310_000, // 31% delegator (exceeds 30% cap)
    )
    .await;

    assert_anchor_error!(
        result,
        CoordinatorPoolError::DelegatorSlashRatioExceedsProtocolMax
    );
}

#[tokio::test]
async fn test_create_slash_event_accepts_delegate_ratio_at_exact_cap() {
    let mut ctx = setup(setup_props()).await;
    setup_coordinator(&mut ctx).await;

    // Exactly 30% delegator slash → should succeed
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        0,
        1_000_000, // 100% self-stake (fraud tier)
        300_000,   // 30% delegator (exactly at cap)
    )
    .await;

    assert!(result.is_ok());
}

#[tokio::test]
async fn test_create_slash_event_accepts_delegate_ratio_below_cap() {
    let mut ctx = setup(setup_props()).await;
    setup_coordinator(&mut ctx).await;

    // 10% delegator slash → well below 30% cap
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        0,
        500_000, // 50% self-stake
        100_000, // 10% delegator
    )
    .await;

    assert!(result.is_ok());
}

// ============================================================================
// update_max_delegator_slash_ratio: boundary validation
// ============================================================================

#[tokio::test]
async fn test_update_max_delegator_slash_ratio_rejects_above_100_percent() {
    let mut ctx = setup(setup_props()).await;

    let result = update_max_delegator_slash_ratio(
        &mut ctx.banks_client,
        &ctx.payer,
        1_000_001, // > 100%
    )
    .await;

    assert_anchor_error!(result, CoordinatorPoolError::InvalidMaxDelegatorSlashRatio);
}

#[tokio::test]
async fn test_update_max_delegator_slash_ratio_accepts_100_percent() {
    let mut ctx = setup(setup_props()).await;

    let result = update_max_delegator_slash_ratio(
        &mut ctx.banks_client,
        &ctx.payer,
        1_000_000, // exactly 100%
    )
    .await;

    assert!(result.is_ok());
}

#[tokio::test]
async fn test_lowered_cap_blocks_previously_valid_slash() {
    let mut ctx = setup(setup_props()).await;
    setup_coordinator(&mut ctx).await;

    // Lower cap to 10%
    update_max_delegator_slash_ratio(&mut ctx.banks_client, &ctx.payer, 100_000)
        .await
        .unwrap();

    // 20% delegator slash was valid with old 30% cap, should now fail
    let result = create_slash_event(
        &mut ctx.banks_client,
        &ctx.payer,
        &ctx.pool_data_pubkey,
        &ctx.coordinator_pubkey,
        &ctx.coordinator.pubkey(),
        0,
        500_000, // 50% self-stake
        200_000, // 20% delegator (exceeds new 10% cap)
    )
    .await;

    assert_anchor_error!(
        result,
        CoordinatorPoolError::DelegatorSlashRatioExceedsProtocolMax
    );
}
