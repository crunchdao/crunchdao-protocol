use {
    coordinator::state::crunch_models::{CrunchModels, DesiredState},
    integration_tests::{
        coordinator_helpers::{
            fixtures::{setup_crunch_fixture, ActiveModelStorage, CrunchFixture},
            instructions::{setup_crunch_models_instruction, upsert_model_with_fixture},
        },
        utils::helpers::{fetch_account_data, setup_coordinator_test},
    },
    solana_program_test::ProgramTestContext,
    solana_sdk::signature::Keypair,
};

#[tokio::test]
async fn test_upsert_model_legacy_account() {
    let signer = Keypair::new();
    let mut context = setup_coordinator_test(&[&signer]).await;

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &signer,
        "test-crunch",
        "model-1",
        ActiveModelStorage::Legacy,
    )
    .await;

    setup_crunch_models_instruction(
        &mut context.banks_client,
        &signer,
        &fixture.crunch_name,
        fixture.crunch_pubkey,
        fixture.crunch_models_config_pubkey,
        fixture.crunch_models_pubkey,
    )
    .await
    .unwrap();

    let config: coordinator::state::crunch_models::CrunchModelsConfig = fetch_account_data(
        &mut context.banks_client,
        &fixture.crunch_models_config_pubkey,
    )
    .await;
    assert!(config.crunch_models_zerocopy_address.is_none());

    let initial_models: CrunchModels =
        fetch_account_data(&mut context.banks_client, &fixture.crunch_models_pubkey).await;
    assert!(initial_models.initialized);
    assert_eq!(initial_models.models.len(), 0);

    submit_model_with_state(
        &mut context,
        &signer,
        &fixture,
        DesiredState::START,
        "sig-1",
        "submission-1",
        "resource-1",
    )
    .await;

    assert_vec_state(&mut context, &fixture, DesiredState::START).await;

    submit_model_with_state(
        &mut context,
        &signer,
        &fixture,
        DesiredState::STOP,
        "sig-2",
        "submission-2",
        "resource-2",
    )
    .await;

    assert_vec_state(&mut context, &fixture, DesiredState::STOP).await;
}

async fn submit_model_with_state(
    context: &mut ProgramTestContext,
    signer: &Keypair,
    fixture: &CrunchFixture,
    state: DesiredState,
    signature: &str,
    submission_id: &str,
    resource_id: &str,
) {
    upsert_model_with_fixture(
        &mut context.banks_client,
        signer,
        signer,
        fixture,
        ActiveModelStorage::Legacy,
        signature.to_string(),
        Some(submission_id.to_string()),
        Some(resource_id.to_string()),
        Some("CPU".to_string()),
        Some(
            match state {
                DesiredState::START => "START",
                DesiredState::STOP => "STOP",
            }
            .to_string(),
        ),
        None,
    )
    .await
    .unwrap();
}

async fn assert_vec_state(
    context: &mut ProgramTestContext,
    fixture: &CrunchFixture,
    expected_state: DesiredState,
) {
    let crunch_models: CrunchModels =
        fetch_account_data(&mut context.banks_client, &fixture.crunch_models_pubkey).await;
    assert_eq!(crunch_models.models.len(), 1);
    let model = &crunch_models.models[0];
    assert_eq!(model.model_key, fixture.model_pubkey);
    assert_eq!(model.cruncher_index, fixture.claim_record.cruncher_index);
    assert_eq!(model.desired_state, expected_state);
}
