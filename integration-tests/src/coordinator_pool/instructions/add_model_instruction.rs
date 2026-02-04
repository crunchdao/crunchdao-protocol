use {
    crate::{
        coordinator_pool::pda::{coordinator_pda, crunch_model_pool_pda, crunch_model_shard_pda},
        shared_helpers::pda as shared_pda,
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

pub async fn add_model(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    crunch: &Pubkey,
    crunch_models: &Pubkey,
    model: &Pubkey,
    model_owner: &Pubkey,
    model_shard_index: u8,
) -> Result<(), Box<dyn std::error::Error>> {
    let coordinator = coordinator_pda(&payer.pubkey()).0;
    let crunch_model_pool = crunch_model_pool_pda(crunch).0;
    let current_shard = crunch_model_shard_pda(&crunch_model_pool, model_shard_index).0;

    let payout_claim_record = shared_pda::checkpoint_claim_record_pda(crunch, model_owner).0;

    let accounts = coordinator_pool::accounts::AddCrunchModel {
        payer: payer.pubkey(),
        coordinator,
        crunch: *crunch,
        crunch_models: *crunch_models,
        model: *model,
        payout_claim_record,
        crunch_model_pool,
        current_shard,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::AddCrunchModel { model_shard_index };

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
        "AddModel",
    )
    .await
}
