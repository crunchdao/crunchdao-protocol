use {
    anchor_lang::prelude::*,
    coordinator::errors::ErrorCode,
    integration_tests::{
        assert_anchor_error,
        coordinator_helpers::{
            fixtures::setup_crunch_fixture,
            instructions::add_or_update_model_with_fixture,
        },
        utils::helpers::setup_coordinator_test,
    },
    solana_sdk::signature::Keypair,
};

#[tokio::test]
async fn test_model_add_or_update_rejects_zero_copy_active_models() {
    let payer = Keypair::new();
    let signer = Keypair::new();
    let mut context = setup_coordinator_test(&[&payer, &signer]).await;

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &payer,
        "test-crunch",
        "model-1",
    )
    .await;

    let result = add_or_update_model_with_fixture(
        &mut context.banks_client,
        &payer,
        &signer,
        &fixture,
        "sig".to_string(),
        Some("code".to_string()),
        Some("res".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await;

    assert_anchor_error!(result, ErrorCode::ZeropCopyActiveModels);
}
