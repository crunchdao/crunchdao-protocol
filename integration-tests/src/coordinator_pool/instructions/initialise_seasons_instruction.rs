use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{COORDINATOR_POOL_CONFIG, SEASONS_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

/// Initialize seasons account
///
/// Account structure:
/// - signer: Reward program authority (signer)
/// - pool_config: Pool config PDA
/// - seasons: Seasons PDA
/// - system_program: System program
pub async fn initialise_seasons(
    banks_client: &mut BanksClient,
    signer: &Keypair,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda =
        Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0;

    let accounts = coordinator_pool::accounts::InitialiseSeasons {
        signer: signer.pubkey(),
        pool_config,
        seasons: seasons_pda,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::InitialiseSeasons {};

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Initialize seasons",
    )
    .await
}
