use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    shared::constants::COORDINATOR_SEED_CONSTANT,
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
    cruncher_pct: u64,
    dataprovider_pct: u64,
    compute_provider_pct: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let coordinator_pda = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator.pubkey().as_ref(),
        ],
        &shared::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::SetCrunchFundConfig {
        signer: coordinator.pubkey(),
        coordinator: coordinator_pda,
        crunch: *crunch,
        pool_data: *pool_data_pubkey,
    };

    let data = coordinator_pool::instruction::SetCrunchFundConfig {
        cruncher_pct,
        dataprovider_pct,
        compute_provider_pct,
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
