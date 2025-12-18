use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{COORDINATOR_POOL_CONFIG, SEASONS_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

/// Lock a season with coordinators
///
/// Account structure:
/// - signer: Reward program authority (signer)
/// - pool_config: Pool config PDA
/// - coordinator_pool_data: Pool data account
/// - seasons: Seasons PDA
pub async fn lock_season(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    season_index: u64,
    coordinators: Vec<u64>,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda =
        Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0;

    let accounts = coordinator_pool::accounts::LockSeason {
        signer: signer.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        seasons: seasons_pda,
    };

    let data = coordinator_pool::instruction::LockSeason {
        season_index,
        coordinators,
    };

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
        "Lock season",
    )
    .await
}
