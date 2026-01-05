use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas},
    coordinator_pool::{
        constants::{COORDINATOR_POOL_CONFIG, SLASH_EVENT_SEED},
        state::config::CoordinatorPoolConfig,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_program,
    },
};

pub async fn create_slash_event(
    banks_client: &mut BanksClient,
    reward_program_authority: &Keypair,
    pool_data_pubkey: &Pubkey,
    _coordinator_pda: &Pubkey,
    coordinator_owner: &Pubkey,
    index: u64,
    slash_ratio: u64,
    delegate_slash_ratio: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator_owner.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let slash_custody = {
        let account = banks_client
            .get_account(pool_config)
            .await?
            .ok_or_else(|| "Pool config account missing".to_string())?;
        let mut data: &[u8] = account.data.as_ref();
        CoordinatorPoolConfig::try_deserialize(&mut data)?.slash_custody
    };

    let accounts = coordinator_pool::accounts::CreateSlashEvent {
        reward_program_authority: reward_program_authority.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        coordinator: *coordinator_owner,
        slash_event,
        slash_custody,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::CreateSlashEvent {
        index,
        slash_ratio,
        delegate_slash_ratio,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &reward_program_authority.pubkey(),
        &[reward_program_authority],
        "Create slash event",
    )
    .await
}
