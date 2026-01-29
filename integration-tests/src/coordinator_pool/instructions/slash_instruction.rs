use {
    crate::{
        coordinator_pool::pda as pool_pda, staking_helpers::pda as staking_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::STAKING_POSITIONS_SEED,
};

pub async fn slash(
    banks_client: &mut BanksClient,
    executor: &Keypair,
    pool_data_pubkey: &Pubkey,
    _coordinator_pda: &Pubkey,
    coordinator_owner: &Pubkey,
    stake_account_owner: &Pubkey,
    slash_custody: &Pubkey,
    index: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let staking_config = staking_pda::staking_config_pda();
    let (stake_account, _) = staking_pda::staking_account_pda(stake_account_owner);

    let stake_positions =
        Pubkey::create_with_seed(stake_account_owner, STAKING_POSITIONS_SEED, &staking::ID)?;

    let (slash_event, _) = pool_pda::slash_event_pda(coordinator_owner, index);
    let (delegation_record, _) = pool_pda::delegation_record_pda(coordinator_owner, &stake_account);
    let (deposit_authority, _) = staking_pda::deposit_authority_pda(&stake_account);
    let (deposit_custody, _) = staking_pda::deposit_pda(stake_account_owner);

    let accounts = coordinator_pool::accounts::Slash {
        executor: executor.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        coordinator: *coordinator_owner,
        slash_event,
        delegation_record,
        staking_config,
        stake_account,
        stake_positions,
        stake_account_owner: *stake_account_owner,
        deposit_authority,
        deposit_custody,
        slash_custody: *slash_custody,
        staking_program: staking::ID,
        token_program: spl_token::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Slash { index };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &executor.pubkey(),
        &[executor],
        "Slash",
    )
    .await
}
