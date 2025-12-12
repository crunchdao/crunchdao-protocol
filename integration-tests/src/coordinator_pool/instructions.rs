use {
    crate::utils::helpers::submit_transaction,
    anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas},
    anchor_spl::token::spl_token,
    coordinator_pool::{
        constants::{COORDINATOR_POOL_CONFIG, DELEGATION_RECORD, SEASONS_SEED, SLASH_EVENT_SEED},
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
        DEPOSIT_AUTHORITY_SEED, DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED,
        STAKING_POSITIONS_SEED,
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
    slash_custody: Pubkey,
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

pub async fn create_slash_event(
    banks_client: &mut BanksClient,
    reward_program_authority: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator_pda: &Pubkey,
    coordinator_owner: &Pubkey,
    index: u64,
    slash_ratio: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator_pda.as_ref(),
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
        coordinator: *coordinator_pda,
        slash_event,
        slash_custody,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::CreateSlashEvent {
        coordinator: *coordinator_owner,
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
        &reward_program_authority.pubkey(),
        &[reward_program_authority],
        "Create slash event",
    )
    .await
}

pub async fn slash(
    banks_client: &mut BanksClient,
    executor: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator_pda: &Pubkey,
    _coordinator_owner: &Pubkey,
    stake_account_owner: &Pubkey,
    slash_custody: &Pubkey,
    index: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let staking_config =
        Pubkey::find_program_address(&[STAKING_CONFIG_SEED.as_bytes()], &staking::ID).0;

    let stake_account = Pubkey::find_program_address(
        &[
            STAKING_ACCOUNT_SEED.as_bytes(),
            stake_account_owner.as_ref(),
        ],
        &staking::ID,
    )
    .0;

    let stake_positions =
        Pubkey::create_with_seed(stake_account_owner, STAKING_POSITIONS_SEED, &staking::ID)?;

    let slash_event = Pubkey::find_program_address(
        &[
            SLASH_EVENT_SEED.as_bytes(),
            coordinator_pda.as_ref(),
            index.to_be_bytes().as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let delegation_record = Pubkey::find_program_address(
        &[
            DELEGATION_RECORD.as_bytes(),
            coordinator_pda.as_ref(),
            stake_account.as_ref(),
        ],
        &coordinator_pool::ID,
    )
    .0;

    let deposit_authority = Pubkey::find_program_address(
        &[DEPOSIT_AUTHORITY_SEED.as_bytes(), stake_account.as_ref()],
        &staking::ID,
    )
    .0;

    let deposit_custody = Pubkey::find_program_address(
        &[DEPOSIT_SEED.as_bytes(), stake_account_owner.as_ref()],
        &staking::ID,
    )
    .0;

    let accounts = coordinator_pool::accounts::Slash {
        executor: executor.pubkey(),
        pool_config,
        coordinator_pool_data: *pool_data_pubkey,
        coordinator: *coordinator_pda,
        slash_event,
        delegation_record,
        staking_config,
        stake_account,
        stake_positions,
        stake_account_owner: *stake_account_owner,
        deposit_authority,
        deposit_custody,
        slash_custody: *slash_custody,
        staking_program: staking::ID,
        token_program: spl_token::ID,
        system_program: system_program::ID,
    };

    let data = coordinator_pool::instruction::Slash { index };

    let instruction = Instruction {
        program_id: coordinator_pool::ID,
        accounts: accounts.to_account_metas(None),
        data: data.data(),
    };

    submit_transaction(
        banks_client,
        &[instruction],
        &executor.pubkey(),
        &[executor],
        "Slash",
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

pub async fn advance_epoch(
    banks_client: &mut BanksClient,
    signer: &Keypair,
    pool_data_pubkey: &Pubkey,
    coordinator_pool_reward_custody: &Pubkey,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config =
        Pubkey::find_program_address(&[COORDINATOR_POOL_CONFIG.as_bytes()], &coordinator_pool::ID)
            .0;

    let seasons_pda =
        Pubkey::find_program_address(&[SEASONS_SEED.as_bytes()], &coordinator_pool::ID).0;

    let accounts = coordinator_pool::accounts::AdvanceEpoch {
        signer: signer.pubkey(),
        coordinator_pool_data: *pool_data_pubkey,
        coordinator_pool_config: pool_config,
        seasons: seasons_pda,
        coordinator_pool_reward_custody: *coordinator_pool_reward_custody,
    };

    let data = coordinator_pool::instruction::AdvanceEpoch {};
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
        "Advance epoch",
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

/// Set coordinator crunch emission config
///
/// Account structure:
/// - coordinator: The coordinator (signer)
/// - pool_data: Pool data account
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
