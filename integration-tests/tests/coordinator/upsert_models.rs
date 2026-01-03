use {
    anchor_lang::prelude::*,
    coordinator::errors::ErrorCode,
    integration_tests::{
        assert_anchor_error,
        coordinator_helpers::{
            fixtures::setup_crunch_fixture,
            instructions::add_or_update_model_instruction,
        },
    },
    solana_program_test::ProgramTest,
    solana_sdk::{
        account::Account,
        signature::{Keypair, Signer},
        system_program,
    },
};

#[tokio::test]
async fn test_model_add_or_update_rejects_zero_copy_active_models() {
    let manifest_dir = env!("CARGO_MANIFEST_DIR");
    let deploy_dir = format!("{}/../target/deploy", manifest_dir);
    std::env::set_var("SBF_OUT_DIR", &deploy_dir);

    let mut program_test = ProgramTest::default();
    program_test.prefer_bpf(true);
    program_test.add_program("coordinator", coordinator::ID, None);

    let payer = Keypair::new();
    let signer = Keypair::new();
    for wallet in [&payer, &signer] {
        program_test.add_account(
            wallet.pubkey(),
            Account {
                lamports: 10_000_000_000,
                data: vec![],
                owner: system_program::ID,
                executable: false,
                rent_epoch: 0,
            },
        );
    }

    let mut context = program_test.start_with_context().await;

    let fixture = setup_crunch_fixture(
        &mut context,
        &signer,
        &payer,
        "test-crunch",
        "model-1",
    )
    .await;

    let result = add_or_update_model_instruction(
        &mut context.banks_client,
        &payer,
        &signer,
        fixture.crunch_pubkey,
        fixture.cruncher_pubkey,
        fixture.claim_record_pubkey,
        fixture.model_pubkey,
        fixture.crunch_models_pubkey,
        fixture.crunch_models_config_pubkey,
        fixture.crunch_name,
        fixture.model_id,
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
