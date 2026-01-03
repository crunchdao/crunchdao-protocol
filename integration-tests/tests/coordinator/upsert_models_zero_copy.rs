use {
    anchor_lang::prelude::*,
    coordinator::state::crunch_models_zerocopy::{CrunchModelsZeroCopy, DesiredState},
    integration_tests::{
        coordinator_helpers::{
            fixtures::setup_crunch_fixture,
            instructions::upsert_zero_copy_model,
        },
        utils::helpers::fetch_zero_copy_account,
    },
    solana_program_test::ProgramTest,
    solana_sdk::{
        account::Account,
        signature::{Keypair, Signer},
        system_program,
    },
};

#[tokio::test]
async fn test_upsert_model_zero_copy_instruction_adds_and_updates() {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.prefer_bpf(true);
    program_test.add_program("coordinator", coordinator::ID, None);

    let signer = Keypair::new();
    program_test.add_account(
        signer.pubkey(),
        Account {
            lamports: 10_000_000_000,
            data: vec![],
            owner: system_program::ID,
            executable: false,
            rent_epoch: 0,
        },
    );

    let mut context = program_test.start_with_context().await;

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &signer,
        "test-crunch",
        "model-1",
    )
    .await;

    upsert_zero_copy_model(
        &mut context.banks_client,
        &signer,
        &signer,
        fixture.crunch_pubkey,
        fixture.cruncher_pubkey,
        fixture.claim_record_pubkey,
        fixture.model_pubkey,
        fixture.zero_copy_pubkey,
        fixture.crunch_name.clone(),
        fixture.model_id.clone(),
        "sig-1".to_string(),
        Some("submission-1".to_string()),
        Some("resource-1".to_string()),
        Some("CPU".to_string()),
        Some("START".to_string()),
        None,
    )
    .await
    .unwrap();

    {
        let zero_copy = fetch_zero_copy_account::<CrunchModelsZeroCopy>(
            &mut context.banks_client,
            &fixture.zero_copy_pubkey,
        )
        .await;
        assert_eq!(zero_copy.next_model_id, 1);
        assert_eq!(zero_copy.models[0].model_key, fixture.model_pubkey);
        assert_eq!(
            zero_copy.models[0].cruncher_index,
            fixture.claim_record.cruncher_index
        );
        assert_eq!(
            zero_copy.models[0].desired_state,
            DesiredState::START as u8
        );
    }

    upsert_zero_copy_model(
        &mut context.banks_client,
        &signer,
        &signer,
        fixture.crunch_pubkey,
        fixture.cruncher_pubkey,
        fixture.claim_record_pubkey,
        fixture.model_pubkey,
        fixture.zero_copy_pubkey,
        fixture.crunch_name,
        fixture.model_id,
        "sig-2".to_string(),
        Some("submission-2".to_string()),
        Some("resource-2".to_string()),
        Some("CPU".to_string()),
        Some("STOP".to_string()),
        None,
    )
    .await
    .unwrap();

    let zero_copy = fetch_zero_copy_account::<CrunchModelsZeroCopy>(
        &mut context.banks_client,
        &fixture.zero_copy_pubkey,
    )
    .await;
    assert_eq!(zero_copy.next_model_id, 1);
    assert_eq!(zero_copy.models[0].model_key, fixture.model_pubkey);
    assert_eq!(
        zero_copy.models[0].desired_state,
        DesiredState::STOP as u8
    );
}
