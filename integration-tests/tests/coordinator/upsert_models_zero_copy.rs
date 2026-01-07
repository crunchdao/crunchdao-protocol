use {
    coordinator::state::crunch_models_zerocopy::{CrunchModelsZeroCopy, DesiredState},
    integration_tests::{
        coordinator_helpers::{
            fixtures::{setup_crunch_fixture, ActiveModelStorage, CrunchFixture},
            instructions::{
                setup_crunch_models_instruction, setup_crunch_models_zerocopy_instruction,
                upsert_model_with_fixture,
            },
        },
        utils::helpers::{fetch_zero_copy_account, setup_coordinator_test},
    },
    solana_program_test::ProgramTestContext,
    solana_sdk::signature::Keypair,
};

fn desired_state_label(state: DesiredState) -> &'static str {
    match state {
        DesiredState::START => "START",
        DesiredState::STOP => "STOP",
    }
}

#[tokio::test]
async fn test_upsert_model_zero_copy_instruction_adds_and_updates() {
    let signer = Keypair::new();
    let mut context = setup_coordinator_test(&[&signer]).await;

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &signer,
        "test-crunch",
        "model-1",
        ActiveModelStorage::ZeroCopy,
    )
    .await;

    // First initialize the legacy crunch models account (empty)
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

    // Then migrate to zero copy
    setup_crunch_models_zerocopy_instruction(
        &mut context.banks_client,
        &signer,
        &fixture.crunch_name,
        fixture.crunch_pubkey,
        fixture.crunch_models_config_pubkey,
        Some(fixture.crunch_models_pubkey),
        Some(fixture.zero_copy_pubkey),
    )
    .await
    .unwrap();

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

    assert_zero_copy_state(&mut context, &fixture, DesiredState::START).await;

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

    assert_zero_copy_state(&mut context, &fixture, DesiredState::STOP).await;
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
        ActiveModelStorage::ZeroCopy,
        format!("{signature}"),
        Some(submission_id.to_string()),
        Some(resource_id.to_string()),
        Some("CPU".to_string()),
        Some(desired_state_label(state).to_string()),
        None,
    )
    .await
    .unwrap();
}

async fn assert_zero_copy_state(
    context: &mut ProgramTestContext,
    fixture: &CrunchFixture,
    expected_state: DesiredState,
) {
    let zero_copy = fetch_zero_copy_account::<CrunchModelsZeroCopy>(
        &mut context.banks_client,
        &fixture.zero_copy_pubkey,
    )
    .await;
    assert_eq!(zero_copy.next_model_index, 1);
    assert_eq!(zero_copy.models[0].model_key, fixture.model_pubkey);
    assert_eq!(
        zero_copy.models[0].cruncher_index,
        fixture.claim_record.cruncher_index
    );
    assert_eq!(zero_copy.models[0].desired_state, expected_state as u8);
}
