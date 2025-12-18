use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    coordinator_pool::constants::DELEGATION_RECORD,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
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
    /// trigger test run
    let stake_account = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            stake_account_owner.as_ref(),
        ],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(stake_account_owner, STAKING_POSITIONS_SEED, &staking::ID)?;

    let stake_account_custody = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), stake_account_owner.as_ref()],
        &staking::ID,
    )
    .0;

    let delegation_record = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator_owner.as_ref(),
            stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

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
