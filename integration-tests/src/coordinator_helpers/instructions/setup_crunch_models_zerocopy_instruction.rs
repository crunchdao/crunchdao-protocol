use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn setup_crunch_models_zerocopy_instruction(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch_name: &str,
    crunch: Pubkey,
    crunch_models_config: Pubkey,
    crunch_models: Option<Pubkey>,
    crunch_models_zero_copy: Option<Pubkey>,
) -> Result<(), Box<dyn std::error::Error>> {
    let accounts = coordinator::accounts::SetupCrunchModelsZeroCopy {
        signer: signer.pubkey(),
        crunch,
        crunch_models_config,
        crunch_models,
        crunch_models_zero_copy,
        system_program: system_program::ID,
    };

    let data = coordinator::instruction::SetupCrunchModelsZerocopy {
        _crunch_name: crunch_name.to_string(),
    }
    .data();

    let instruction = Instruction {
        program_id: coordinator::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Setup crunch models zerocopy",
    )
    .await
}
