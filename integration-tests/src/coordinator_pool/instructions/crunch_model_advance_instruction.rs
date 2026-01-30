use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::{
        constants::{CRUNCH_MODEL_POOL_SEED, CRUNCH_MODEL_POOL_SHARD_SEED},
        instructions::crunch_model_staking::CruncherModelAdvanceRequest,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        compute_budget::ComputeBudgetInstruction,
        instruction::{AccountMeta, Instruction},
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn crunch_model_advance(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    crunch: &Pubkey,
    crunch_model_input: Vec<CruncherModelAdvanceRequest>,
    num_shards: u8,
) -> Result<(), Box<dyn std::error::Error>> {
    let crunch_model_pool = Pubkey::find_program_address(
        &[CRUNCH_MODEL_POOL_SEED.as_bytes(), crunch.as_ref()],
        &coordinator_pool::ID,
    )
    .0;

    let crunch_model_pool_account = banks_client
        .get_account(crunch_model_pool)
        .await?
        .ok_or("CrunchModelPool account not found")?;

    let last_updated_epoch = u64::from_le_bytes([
        crunch_model_pool_account.data[8],
        crunch_model_pool_account.data[9],
        crunch_model_pool_account.data[10],
        crunch_model_pool_account.data[11],
        crunch_model_pool_account.data[12],
        crunch_model_pool_account.data[13],
        crunch_model_pool_account.data[14],
        crunch_model_pool_account.data[15],
    ]);

    let next_epoch = last_updated_epoch + 1;

    let crunch_model_rewards = Pubkey::find_program_address(
        &[
            CRUNCH_MODEL_POOL_SEED.as_bytes(),
            crunch.as_ref(),
            &next_epoch.to_le_bytes(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::CrunchModelAdvance {
        coordinator: coordinator.pubkey(),
        crunch: *crunch,
        crunch_model_pool,
        crunch_model_rewards,
        system_program: system_program::ID,
    };

    let mut account_metas = accounts.to_account_metas(None);

    for shard_index in 0..num_shards {
        let shard = Pubkey::find_program_address(
            &[
                CRUNCH_MODEL_POOL_SHARD_SEED.as_bytes(),
                crunch_model_pool.as_ref(),
                &shard_index.to_le_bytes(),
            ],
            &coordinator_pool::ID,
        )
        .0;
        account_metas.push(AccountMeta::new(shard, false));
    }

    let data = coordinator_pool::instruction::CrunchModelAdvance { crunch_model_input };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: account_metas,
        data: data.data(),
    };

    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &coordinator.pubkey(),
        &[coordinator],
        "CrunchModelAdvance",
    )
    .await
}
