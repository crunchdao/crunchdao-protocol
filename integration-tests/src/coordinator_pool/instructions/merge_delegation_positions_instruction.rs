use {
    crate::{
        coordinator_pool::pda as pool_pda, staking_helpers::pda as staking_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    solana_program_test::BanksClient,
    solana_sdk::{instruction::Instruction, pubkey::Pubkey, signature::Keypair, signer::Signer},
    staking::constants::STAKING_POSITIONS_SEED,
};

pub async fn merge_delegation_positions(
    banks_client: &mut BanksClient,
    owner: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let staking_config = staking_pda::staking_config_pda();

    let stake_positions =
        Pubkey::create_with_seed(&owner.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let (stake_account, _) = staking_pda::staking_account_pda(&owner.pubkey());
    let (delegation_record, _) = pool_pda::delegation_record_pda(coordinator, &stake_account);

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
