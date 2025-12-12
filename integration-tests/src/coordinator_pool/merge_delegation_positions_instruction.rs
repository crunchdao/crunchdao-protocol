use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{COORDINATOR_POOL_CONFIG, DELEGATION_RECORD},
    solana_program_test::BanksClient,
    solana_sdk::{instruction::Instruction, pubkey::Pubkey, signature::Keypair, signer::Signer},
    staking::constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED, STAKING_POSITIONS_SEED},
};

pub async fn merge_delegation_positions(
    banks_client: &mut BanksClient,
    owner: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_positions =
        Pubkey::create_with_seed(&owner.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), owner.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let delegation_record = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator.as_ref(),
            stake_positions.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::MergeDelegationPositions {
        owner: owner.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config,
        coordinator: *coordinator,
        delegation_record,
        config_account: staking_config,
        stake_account_positions: stake_positions,
        stake_account,
        staking_program: staking::ID,
    };

    let data = coordinator_pool::instruction::MergeDelegationPositions {}.data();
    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &owner.pubkey(),
        &[owner],
        "Merge delegation positions",
    )
    .await
}
