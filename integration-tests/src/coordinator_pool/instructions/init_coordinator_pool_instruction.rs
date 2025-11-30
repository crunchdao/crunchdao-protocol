use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::ToAccountMetas,
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_instruction, system_program,
    },
    staking::constants::STAKING_CONFIG_SEED,
};

/// Initialize the coordinator pool
///
/// Note: InitializePool requires a staking config account to exist first.
/// Account structure:
/// - payer: Signer
/// - config_account: Staking config PDA (from staking program)
/// - coordinator_pool_data: Zero account for pool data
/// - pool_config: Pool config PDA
/// - system_program: System program
///
/// The reward_program_authority is passed as a parameter, not in the accounts struct
pub async fn init_coordinator_pool(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data: &Keypair,
    _crnch_mint: Pubkey,
    slash_custody: Pubkey,
    min_coordinator_activation_amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    // First, create the coordinator_pool_data account (1MB zero-initialized account)
    // This account must exist and be zeroed before calling initialize_pool
    let pool_data_size = 1 * 1024 * 1024; // 1 MB as defined in CoordinatorPoolData::LEN
    let rent = banks_client.get_rent().await?;
    let lamports = rent.minimum_balance(pool_data_size);

    let create_account_ix = system_instruction::create_account(
        &payer.pubkey(),
        &pool_data.pubkey(),
        lamports,
        pool_data_size as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_account_ix],
        &payer.pubkey(),
        &[payer, pool_data],
        "Create pool data account",
    )
    .await?;

    let accounts = coordinator_pool::accounts::InitializePool {
        payer: payer.pubkey(),
        config_account: staking_config,
        coordinator_pool_data: pool_data.pubkey(),
        pool_config,
        slash_custody,
        system_program: system_program::ID,
    };

    // Manually build instruction data
    // Discriminator for initialize_pool: sha256("global:initialize_pool")[..8]
    let mut data = vec![95, 180, 10, 172, 84, 174, 232, 40];

    // Serialize parameters: reward_program_authority (Pubkey), y (u64), coordinator_min_activation_amount (u64)
    use anchor_lang::AnchorSerialize;
    payer
        .pubkey()
        .serialize(&mut data)
        .expect("Failed to serialize reward_program_authority");
    10000u64
        .serialize(&mut data)
        .expect("Failed to serialize y");
    min_coordinator_activation_amount
        .serialize(&mut data)
        .expect("Failed to serialize coordinator_min_activation_amount");

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data,
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &payer.pubkey(),
        &[payer],
        "Init coordinator pool",
    )
    .await
}
