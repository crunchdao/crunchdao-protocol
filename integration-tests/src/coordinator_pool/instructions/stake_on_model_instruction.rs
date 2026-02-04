use {
    crate::{
        coordinator_pool::pda::{
            crunch_model_pool_pda, crunch_model_shard_pda, model_rewards_claim_record_pda,
            pool_config_pda,
        },
        shared_helpers::pda as shared_pda,
        staking_helpers::pda as staking_pda,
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
    staking::constants::STAKING_POSITIONS_SEED,
};

pub async fn stake_on_model(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    crunch: &Pubkey,
    model: &Pubkey,
    model_shard_index: u8,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch_model_pool = crunch_model_pool_pda(crunch).0;
    let crunch_model_shard = crunch_model_shard_pda(&crunch_model_pool, model_shard_index).0;
    let pool_config = pool_config_pda();
    let config_account = staking_pda::staking_config_pda();
    let stake_positions =
        Pubkey::create_with_seed(&signer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;
    let stake_account = staking_pda::staking_account_pda(&signer.pubkey()).0;
    let stake_account_custody = staking_pda::deposit_pda(&signer.pubkey()).0;
    let (cruncher, _) = shared_pda::cruncher_pda(&signer.pubkey());
    let model_rewards_claim_record = model_rewards_claim_record_pda(crunch, &cruncher).0;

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
