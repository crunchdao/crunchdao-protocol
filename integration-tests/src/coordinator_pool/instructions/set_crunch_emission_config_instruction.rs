use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

/// Set coordinator crunch emission config
///
/// Account structure:
/// - coordinator: The coordinator (signer)
/// - pool_data: Pool data account
pub async fn set_crunch_emission_config(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    pool_data_pubkey: &Pubkey,
    crunch: &Pubkey,
    cruncher_emission_amount: u64,
    dataprovider_emission_amount: u64,
    compute_provider_emission_amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let accounts = coordinator_pool::accounts::SetCrunchFundConfig {
        coordinator: coordinator.pubkey(),
        crunch: *crunch,
        pool_data: *pool_data_pubkey,
    };

    let data = coordinator_pool::instruction::SetCrunchFundConfig {
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &coordinator.pubkey(),
        &[coordinator],
        "Set coordinator crunch emission config",
    )
    .await
}
