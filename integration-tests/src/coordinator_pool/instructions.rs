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
        system_instruction, system_program,
    },
    staking::constants::{
        DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED, STAKING_POSITIONS_SEED,
    },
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

/// Add delegation to a coordinator
///
/// Account structure:
/// - signer: The delegator
/// - coordinator_pool_data: Pool data account
/// - pool_config: Pool config PDA
/// - coordinator: The coordinator being delegated to
/// - config_account: Staking config PDA
/// - stake_account: Staking account PDA (from staking program)
/// - stake_positions: Positions account (from staking program)
/// - user_deposit: User deposit ATA (from staking program)
/// - staking_program: Staking program
pub async fn add_delegation(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(&signer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::Delegate {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config,
        coordinator: *coordinator,
        config_account: staking_config,
        stake_account,
        stake_positions,
        stake_account_custody: user_deposit,
        staking_program: staking::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Delegate { amount };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    // Add compute budget instruction to increase compute units
    // The staking program's create_position/close_position instruction (nested) requires significant compute
    use solana_sdk::compute_budget::ComputeBudgetInstruction;
    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &signer.pubkey(),
        &[signer],
        "Delegate",
    )
    .await
}

/// Remove delegation from a coordinator
///
/// Account structure: Same as Delegate
pub async fn remove_delegation(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
    position_index: u8,
    amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_account = Pubkey::find_program_address(
        &[STAKING_ACCOUNT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(&signer.pubkey(), STAKING_POSITIONS_SEED, &staking::ID)?;

    let user_deposit = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), signer.pubkey().as_ref()],
        &staking::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::Undelegate {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        pool_config,
        coordinator: *coordinator,
        config_account: staking_config,
        stake_account,
        stake_positions,
        stake_account_custody: user_deposit,
        staking_program: staking::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Undelegate {
        position_index,
        amount,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    // Add compute budget instruction to increase compute units
    // The staking program's create_position/close_position instruction (nested) requires significant compute
    use solana_sdk::compute_budget::ComputeBudgetInstruction;
    let compute_budget_ix = ComputeBudgetInstruction::set_compute_unit_limit(1_400_000);

    submit_transaction(
        banks_client,
        &[compute_budget_ix, instruction],
        &signer.pubkey(),
        &[signer],
        "Undelegate",
    )
    .await
}

/// Add a coordinator to the pool
///
/// Account structure:
/// - staking_admin_authority: The staking admin (signer)
/// - config_account: Staking config PDA
/// - pool_config: Pool config PDA
/// - coordinator_pool_data: Pool data account
pub async fn add_coordinator_to_pool(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let accounts = coordinator_pool::accounts::AddCoordinatorToPoolData {
        staking_admin_authority: payer.pubkey(),
        config_account: staking_config,
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
    };

    let data = coordinator_pool::instruction::AddCoordinator {
        coordinator: *coordinator,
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
        "Add coordinator",
    )
    .await
}

pub async fn create_slash_event(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator: &Pubkey,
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

    // Derive the slash_event PDA using the seeds from the program
    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::CreateSlashEvent {
        reward_program_authority: pool_config_data.reward_program_authority,
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        coordinator: *coordinator,
        slash_event,
        slash_custody,
        system_program: system_program::ID,
    };
    let data = coordinator_pool::instruction::CreateSlashEvent {
        coordinator: *coordinator,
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
