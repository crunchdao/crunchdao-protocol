use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{COORDINATOR_POOL_CONFIG, SEASONS_SEED},
    shared::constants::COORDINATOR_SEED_CONSTANT,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
    },
};

pub async fn set_coordinator_emission_config(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator_pct: u64,
    staker_pct: u64,
    crunch_fund_pct: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda =
        Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0;

    let coordinator_pda = Pubkey::find_program_address(
        &[
            COORDINATOR_SEED_CONSTANT.as_bytes(),
            coordinator.pubkey().as_ref(),
        ],
        &shared::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::SetCoordinatorEmissionConfig {
        signer: coordinator.pubkey(),
        coordinator: coordinator_pda,
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        seasons: seasons_pda,
    };

    let data = coordinator_pool::instruction::SetCoordinatorEmissionConfig {
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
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
        "SetCoordinatorEmissionConfig",
    )
    .await
}
