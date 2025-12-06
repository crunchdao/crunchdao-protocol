use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{InstructionData, ToAccountMetas},
    coordinator_pool::constants::COORDINATOR_POOL_CONFIG,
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
/// - emission_checkpoints_buffer: Zero account for emission checkpoints
/// - pool_config: Pool config PDA
/// - system_program: System program
///
/// The reward_program_authority is passed as a parameter, not in the accounts struct
pub async fn init_coordinator_pool(
    banks_client: &mut BanksClient,
    payer: &Keypair,
    pool_data: &Keypair,
    emission_checkpoints_buffer: &Keypair,
    _crnch_mint: Pubkey,
    base_emission: u64,
    coordinator_min_activation_selfstake: u64,
    coordinator_min_active_stake: u64,
    coordinator_max_effective_stake: u64,
    coordinator_fund_pct: u64,
    staker_fund_pct: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let rent = banks_client.get_rent().await?;

    // First, create the coordinator_pool_data account (1MB zero-initialized account)
    // This account must exist and be zeroed before calling initialize_pool
    let pool_data_size = 1 * 1024 * 1024; // 1 MB as defined in CoordinatorPoolData::LEN
    let pool_data_lamports = rent.minimum_balance(pool_data_size);

    let create_pool_data_ix = system_instruction::create_account(
        &payer.pubkey(),
        &pool_data.pubkey(),
        pool_data_lamports,
        pool_data_size as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_pool_data_ix],
        &payer.pubkey(),
        &[payer, pool_data],
        "Create pool data account",
    )
    .await?;

    let created_pool_data = banks_client
        .get_account(pool_data.pubkey())
        .await?
        .expect("pool data account missing");
    assert_eq!(
        created_pool_data.data.len(),
        pool_data_size,
        "pool data account has unexpected size"
    );

    // Create the emission_checkpoints_buffer account (5.71 MB zero-initialized account)
    let emission_checkpoints_size = std::mem::size_of::<
        coordinator_pool::state::emission_checkpoint::EmissionCheckpointsBuffer,
    >();
    let emission_checkpoints_lamports = rent.minimum_balance(emission_checkpoints_size);

    let create_emission_checkpoints_ix = system_instruction::create_account(
        &payer.pubkey(),
        &emission_checkpoints_buffer.pubkey(),
        emission_checkpoints_lamports,
        emission_checkpoints_size as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_emission_checkpoints_ix],
        &payer.pubkey(),
        &[payer, emission_checkpoints_buffer],
        "Create emission checkpoints buffer account",
    )
    .await?;

    let created_emission_buffer = banks_client
        .get_account(emission_checkpoints_buffer.pubkey())
        .await?
        .expect("emission checkpoints buffer missing");
    assert_eq!(
        created_emission_buffer.data.len(),
        emission_checkpoints_size,
        "emission checkpoints buffer has unexpected size"
    );

    let accounts = coordinator_pool::accounts::InitializePool {
        payer: payer.pubkey(),
        config_account: staking_config,
        coordinator_pool_data: pool_data.pubkey(),
        emission_checkpoints_buffer: emission_checkpoints_buffer.pubkey(),
        pool_config,
        system_program: system_program::ID,
    };

    // Manually build instruction data
    // Discriminator for initialize_pool: sha256("global:initialize_pool")[..8]
    let mut data = vec![95, 180, 10, 172, 84, 174, 232, 40];

    use anchor_lang::AnchorSerialize;
    payer
        .pubkey()
        .serialize(&mut data)
        .expect("Failed to serialize reward_program_authority");
    base_emission
        .serialize(&mut data)
        .expect("Failed to serialize base_emission");
    coordinator_min_activation_selfstake
        .serialize(&mut data)
        .expect("Failed to serialize coordinator_activation_selfstake");
    coordinator_min_active_stake
        .serialize(&mut data)
        .expect("Failed to serialize coordinator_min_active_stake");
    coordinator_max_effective_stake
        .serialize(&mut data)
        .expect("Failed to serialize coordinator_max_effective_stake");
    coordinator_fund_pct
        .serialize(&mut data)
        .expect("Failed to serialize coordinator_fund_pct");
    staker_fund_pct
        .serialize(&mut data)
        .expect("Failed to serialize staker_fund_pct");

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

/// Add an emission checkpoint to the emission checkpoints buffer
///
/// Account structure:
/// - coordinator: Coordinator signer who owns the crunch (also fee payer)
/// - pool_config: Pool config PDA
/// - coordinator_pool_data: Pool data account
/// - emission_checkpoints_buffer: Emission checkpoints buffer account
pub async fn add_emission_checkpoint(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    pool_data_pubkey: &Pubkey,
    emission_checkpoints_buffer_pubkey: &Pubkey,
    crunch: Pubkey,
    crunchers: Vec<Pubkey>,
    cruncher_rewards: Vec<u64>,
    compute_provider_pubkeys: Vec<Pubkey>,
    compute_provider_rewards: Vec<u64>,
    data_provider_pubkeys: Vec<Pubkey>,
    data_provider_rewards: Vec<u64>,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let accounts = coordinator_pool::accounts::AddEmissionCheckpoint {
        coordinator: coordinator.pubkey(),
        crunch,
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        emission_checkpoints_buffer: *emission_checkpoints_buffer_pubkey,
    };

    let data = coordinator_pool::instruction::AddEmissionCheckpoint {
        crunchers,
        cruncher_rewards,
        compute_provider_pubkeys,
        compute_provider_rewards,
        data_provider_pubkeys,
        data_provider_rewards,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &coordinator.pubkey(),
        &[coordinator],
        "Add emission checkpoint",
    )
    .await
}

/// Set coordinator crunch emission config
pub async fn set_crunch_emission_config(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    pool_data_pubkey: &Pubkey,
    crunch: &Pubkey,
    cruncher_emission_amount: u64,
    dataprovider_emission_amount: u64,
    compute_provider_emission_amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let accounts = coordinator_pool::accounts::SetCrunchEmissionConfig {
        coordinator: coordinator.pubkey(),
        pool_data: *pool_data_pubkey,
    };

    let data = coordinator_pool::instruction::SetCrunchEmissionConfig {
        crunch: *crunch,
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &coordinator.pubkey(),
        &[coordinator],
        "Set coordinator crunch emission config",
    )
    .await
}

/// Backwards-compatible alias for older test imports
pub async fn set_coordinator_crunch_emission_config(
    banks_client: &mut BanksClient,
    coordinator: &Keypair,
    pool_data_pubkey: &Pubkey,
    crunch: &Pubkey,
    cruncher_emission_amount: u64,
    dataprovider_emission_amount: u64,
    compute_provider_emission_amount: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    set_crunch_emission_config(
        banks_client,
        coordinator,
        pool_data_pubkey,
        crunch,
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount,
    )
    .await
}

/// Initialize seasons account
///
/// Account structure:
/// - signer: Reward program authority (signer)
/// - pool_config: Pool config PDA
/// - seasons: Seasons PDA
/// - system_program: System program
pub async fn initialise_seasons(
    banks_client: &mut BanksClient,
    signer: &Keypair,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda = Pubkey::find_program_address(
        &[coordinator_pool::constants::SEASONS_SEED.as_bytes()],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::InitialiseSeasons {
        signer: signer.pubkey(),
        pool_config,
        seasons: seasons_pda,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::InitialiseSeasons {};

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Initialize seasons",
    )
    .await
}

/// Create a season
///
/// Account structure:
/// - signer: Reward program authority (signer)
/// - pool_config: Pool config PDA
/// - seasons: Seasons PDA
pub async fn create_season(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    start_epoch: u64,
    end_epoch: u64,
    epoch_emission: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda = Pubkey::find_program_address(
        &[coordinator_pool::constants::SEASONS_SEED.as_bytes()],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::CreateSeason {
        signer: signer.pubkey(),
        pool_config,
        seasons: seasons_pda,
    };

    let data = coordinator_pool::instruction::CreateSeason {
        start_epoch,
        end_epoch,
        epoch_emission,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Create season",
    )
    .await
}

/// Lock a season with coordinators
///
/// Account structure:
/// - signer: Reward program authority (signer)
/// - pool_config: Pool config PDA
/// - coordinator_pool_data: Pool data account
/// - seasons: Seasons PDA
pub async fn lock_season(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    season_index: u64,
    coordinators: Vec<u64>,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda = Pubkey::find_program_address(
        &[coordinator_pool::constants::SEASONS_SEED.as_bytes()],
        &coordinator_pool::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::LockSeason {
        signer: signer.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        seasons: seasons_pda,
    };

    let data = coordinator_pool::instruction::LockSeason {
        season_index,
        coordinators,
    };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &signer.pubkey(),
        &[signer],
        "Lock season",
    )
    .await
}
