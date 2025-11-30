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
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator_pda: &Pubkey,
    coordinator_owner: &Pubkey,
    index: u64,
    slash_ratio: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    // Get slash custody from pool config
    // You'll need to fetch the pool config to get the slash_custody address
    let pool_config_account = banks_client
        .get_account(pool_config)
        .await?
        .ok_or("Pool config not found")?;

    let mut data: &[u8] = &pool_config_account.data;
    let pool_config_data = CoordinatorPoolConfig::try_deserialize(&mut data)?;
    let slash_custody = pool_config_data.slash_custody;

    // Derive the slash_event PDA using the coordinator PDA (not owner)
    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator_pda.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::CreateSlashEvent {
        reward_program_authority: payer.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        coordinator: *coordinator_pda, // Coordinator account PDA
        slash_event,
        slash_custody,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::CreateSlashEvent {
        coordinator: *coordinator_owner, // Coordinator owner pubkey (in pool data)
        index,
        slash_ratio,
    };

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
        "Create slash event",
    )
    .await
}
