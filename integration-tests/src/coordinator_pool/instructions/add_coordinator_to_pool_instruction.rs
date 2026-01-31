use {
    crate::{
        coordinator_pool::pda as pool_pda, staking_helpers::pda as staking_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

/// Add a coordinator to the pool
///
/// Account structure:
/// - staking_admin_authority: The staking admin (signer)
/// - config_account: Staking config PDA
/// - pool_config: Pool config PDA
/// - coordinator_pool_data: Pool data account
pub async fn add_coordinator_to_pool(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let staking_config = staking_pda::staking_config_pda();

    let accounts = coordinator_pool::accounts::AddCoordinatorToPoolData {
        staking_admin_authority: payer.pubkey(),
        config_account: staking_config,
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
    };

    let data = coordinator_pool::instruction::AddCoordinator {
        coordinator: *coordinator,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Add coordinator",
    )
    .await
}
