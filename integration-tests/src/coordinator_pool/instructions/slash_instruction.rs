use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    coordinator_pool::constants::{COORDINATOR_POOL_CONFIG, DELEGATION_RECORD, SLASH_EVENT_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::{
        DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
        STAKING_POSITIONS_SEED,
    },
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
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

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

    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator_owner.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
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

    let deposit_authority = Pubkey::find_program_address(
        &[DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.as_ref()],
        &staking::ID,
    )
    .0;

    let deposit_custody = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), stake_account_owner.as_ref()],
        &staking::ID,
    )
    .0;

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
