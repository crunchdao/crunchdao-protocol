use {
    crate::{
        coordinator_pool::pda::{coordinator_pda, crunch_model_pool_pda, crunch_model_shard_pda},
        utils::helpers::submit_transaction,
    },
    anchor_lang::{InstructionData, ToAccountMetas},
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
    let coordinator = coordinator_pda(&payer.pubkey()).0;
    let crunch_model_pool = crunch_model_pool_pda(crunch).0;
    let first_shard = crunch_model_shard_pda(&crunch_model_pool, 0).0;

    let accounts = coordinator_pool::accounts::InitializeCrunchModelPool {
        payer: payer.pubkey(),
        coordinator,
        crunch_model_pool,
        first_shard,
        crunch: *crunch,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::InitializeCrunchModelPool {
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
