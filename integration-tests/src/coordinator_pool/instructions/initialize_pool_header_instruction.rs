use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::{CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED},
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn initialize_pool_header(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crunch: &Pubkey,
    staking_threshold: u64,
    c_fac: u64,
    mm_fac: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch_model_pool = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let first_shard = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
            crunch_model_pool.as_ref(),
            &0u8.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::InitializeCrunchModelPool {
        crunch_model_pool,
        first_shard,
        crunch: *crunch,
        payer: payer.pubkey(),
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::InitializePoolHeader {
        staking_threshold,
        c_fac,
        mm_fac,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &payer.pubkey(),
        &[payer],
        "InitializePoolHeader",
    )
    .await
}
