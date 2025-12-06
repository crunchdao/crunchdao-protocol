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

/// Helper to execute the `advance_epoch` instruction for the coordinator-pool program.
pub async fn advance_epoch(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    emission_checkpoints_buffer: &Pubkey,
    coordinator_pool_reward_custody: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons = Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0;

    let accounts = coordinator_pool::accounts::AdvanceEpoch {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        emission_checkpoints_buffer: *emission_checkpoints_buffer,
        coordinator_pool_config: pool_config,
        seasons,
        coordinator_pool_reward_custody: *coordinator_pool_reward_custody,
    };

    let data = coordinator_pool::instruction::AdvanceEpoch {};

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
        "AdvanceEpoch",
    )
    .await
}
