use {
    crate::{shared_helpers::pda as shared_pda, utils::helpers::submit_transaction},
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{
        COORDINATOR_POOL_CONFIG, CRUNCH_MODEL_CLAIM_RECORD_SEED, CRUNCH_MODEL_POOL_SEED,
        CRUNCH_MODEL_POOL_SHARD_SEED,
    },
    shared::constants::CRUNCHER_SEED_CONSTANT,
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
    staking::constants::{
        DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED, STAKING_POSITIONS_SEED,
    },
};

pub async fn stake_on_model(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch: &Pubkey,
    model: &Pubkey,
    model_shard_index: u8,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch_model_pool = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let crunch_model_shard = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.as_ref(),
            &model_shard_index.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let config_account =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_positions =
        Pubkey::create_with_seed(&signer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_account_custody = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let (cruncher, _) = shared_pda::cruncher_pda(&signer.pubkey());

    let model_rewards_claim_record = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_CLAIM_RECORD_SEED.as_bytes(),
            crunch.as_ref(),
            cruncher.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::StakeOnModel {
        signer: signer.pubkey(),
        crunch: *crunch,
        cruncher,
        model: *model,
        crunch_model_pool,
        crunch_model_shard,
        pool_config,
        config_account,
        model_rewards_claim_record,
        stake_positions,
        stake_account,
        stake_account_custody,
        staking_program: staking::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::StakeOnModel {
        model_shard_index,
        amount,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &signer.pubkey(),
        &[signer],
        "StakeOnModel",
    )
    .await
}
