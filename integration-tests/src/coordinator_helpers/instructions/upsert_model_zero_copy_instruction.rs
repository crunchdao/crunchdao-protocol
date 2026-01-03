use {
    crate::{coordinator_helpers::fixtures::CrunchFixture, utils::helpers::submit_transaction},
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

#[allow(clippy::too_many_arguments)]
pub async fn upsert_zero_copy_model(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    signer: &Keypair,
    crunch: Pubkey,
    cruncher: Pubkey,
    checkpoint_claim_record: Pubkey,
    model: Pubkey,
    crunch_models_zero_copy: Pubkey,
    crunch_name: String,
    model_id: String,
    signature: String,
    submission_id: Option<String>,
    resource_id: Option<String>,
    hardware_type: Option<String>,
    desired_state: Option<String>,
    metadata: Option<Vec<u8>>,
) -> Result<(), Box<dyn std::error::Error>> {
    let accounts = coordinator::accounts::UpsertModelZeroCopy {
        signer: signer.pubkey(),
        payer: payer.pubkey(),
        crunch,
        cruncher,
        checkpoint_claim_record,
        model,
        crunch_models_zero_copy,
        system_program: system_program::ID,
    };

    let data = coordinator::instruction::UpsertModelZeroCopy {
        _crunch_name: crunch_name,
        model_id,
        signature,
        submission_id,
        resource_id,
        hardware_type,
        desired_state,
        metadata,
    }
    .data();

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    let mut signer_refs: Vec<&Keypair> = vec![payer];
    if payer.pubkey() != signer.pubkey() {
        signer_refs.push(signer);
    }

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &signer_refs,
        "Upsert zero copy model",
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn upsert_zero_copy_model_with_fixture(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    signer: &Keypair,
    fixture: &CrunchFixture,
    signature: String,
    submission_id: Option<String>,
    resource_id: Option<String>,
    hardware_type: Option<String>,
    desired_state: Option<String>,
    metadata: Option<Vec<u8>>,
) -> Result<(), Box<dyn std::error::Error>> {
    upsert_zero_copy_model(
        banks_client,
        payer,
        signer,
        fixture.crunch_pubkey,
        fixture.cruncher_pubkey,
        fixture.claim_record_pubkey,
        fixture.model_pubkey,
        fixture.zero_copy_pubkey,
        fixture.crunch_name.clone(),
        fixture.model_id.clone(),
        signature,
        submission_id,
        resource_id,
        hardware_type,
        desired_state,
        metadata,
    )
    .await
}
