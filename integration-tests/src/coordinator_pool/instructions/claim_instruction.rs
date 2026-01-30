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

pub async fn claim(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    pool_config_pubkey: &Pubkey,
    pool_reward_custody: &Pubkey,
    coordinator_owner: &Pubkey,
    stake_account_owner: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let (stake_account, _) = staking_pda::staking_account_pda(stake_account_owner);

    let stake_positions =
        Pubkey::create_with_seed(stake_account_owner, STAKING_POSITIONS_SEED, &staking::ID)?;

    let (stake_account_custody, _) = staking_pda::deposit_pda(stake_account_owner);
    let (delegation_record, _) = pool_pda::delegation_record_pda(coordinator_owner, &stake_account);

    let accounts = coordinator_pool::accounts::Claim {
        payer: payer.pubkey(),
        stake_positions,
        coordinator_pool_data: *pool_data_pubkey,
        pool_config: *pool_config_pubkey,
        pool_reward_custody: *pool_reward_custody,
        stake_account_custody,
        coordinator: *coordinator_owner,
        stake_account,
        delegation_record,
        token_program: spl_token::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Claim {};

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
        "Claim",
    )
    .await
}
