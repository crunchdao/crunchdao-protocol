use {
    crate::{coordinator_helpers::fixtures::CrunchFixture, utils::helpers::submit_transaction},
    anchor_lang::InstructionData,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::{AccountMeta, Instruction},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

#[allow(clippy::too_many_arguments)]
pub async fn add_or_update_model_instruction(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    signer: &Keypair,
    crunch: Pubkey,
    cruncher: Pubkey,
    checkpoint_claim_record: Pubkey,
    model: Pubkey,
    crunch_models: Pubkey,
    crunch_models_config: Pubkey,
    crunch_name: String,
    model_id: String,
    signature: String,
    submission_id: Option<String>,
    resource_id: Option<String>,
    hardware_type: Option<String>,
    desired_state: Option<String>,
    metadata: Option<Vec<u8>>,
) -> Result<(), Box<dyn std::error::Error>> {
    let data = coordinator::instruction::AddOrUpdateModel {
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

    let accounts = vec![
        AccountMeta::new(signer.pubkey(), true),
        AccountMeta::new(payer.pubkey(), true),
        AccountMeta::new(crunch, false),
        AccountMeta::new_readonly(cruncher, false),
        AccountMeta::new_readonly(checkpoint_claim_record, false),
        AccountMeta::new(model, false),
        AccountMeta::new(crunch_models, false),
        AccountMeta::new_readonly(crunch_models_config, false),
        AccountMeta::new_readonly(system_program::ID, false),
    ];
    // ensure signer order unique? (payer and signer might same). It's fine.

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts,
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
        "Add or update model",
    )
    .await
}

#[allow(clippy::too_many_arguments)]
pub async fn add_or_update_model_with_fixture(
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
    add_or_update_model_instruction(
        banks_client,
        payer,
        signer,
        fixture.crunch_pubkey,
        fixture.cruncher_pubkey,
        fixture.claim_record_pubkey,
        fixture.model_pubkey,
        fixture.crunch_models_pubkey,
        fixture.crunch_models_config_pubkey,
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
