use {
    crate::{
        coordinator_pool::pda as pool_pda, staking_helpers::pda as staking_pda,
        utils::helpers::submit_transaction,
    },
    anchor_lang::{AnchorSerialize, ToAccountMetas},
    coordinator_pool::state::{
        address_index_map::AddressIndexMapper, coordinator_pool::CoordinatorPoolData,
        emission_checkpoint::EmissionCheckpointsBuffer,
    },
    solana_program_test::BanksClient,
    solana_sdk::{
        instruction::Instruction,
        pubkey::Pubkey,
        signature::{Keypair, Signer},
        system_instruction, system_program,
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
    emission_checkpoints_buffer: &Keypair,
    address_index_map: &Keypair,
    _crnch_mint: Pubkey,
    base_emission: u64,
    coordinator_min_activation_selfstake: u64,
    coordinator_min_active_stake: u64,
    coordinator_max_effective_stake: u64,
    coordinator_fund_pct: u64,
    staker_fund_pct: u64,
    max_delegator_slash_ratio: u64,
) -> Result<(), Box<dyn std::error::Error>> {
    let pool_config = pool_pda::pool_config_pda();
    let staking_config = staking_pda::staking_config_pda();

    // Create the zeroed data accounts required by InitializePool
    // This account must exist and be zeroed before calling initialize_pool
    let rent = banks_client.get_rent().await?;
    let pool_data_size = 8 + std::mem::size_of::<CoordinatorPoolData>();
    let lamports = rent.minimum_balance(pool_data_size);
    let create_pool_data_ix = system_instruction::create_account(
        &payer.pubkey(),
        &pool_data.pubkey(),
        lamports,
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

    let emission_buffer_size = 8 + std::mem::size_of::<EmissionCheckpointsBuffer>();
    let emission_lamports = rent.minimum_balance(emission_buffer_size);
    let create_emission_buffer_ix = system_instruction::create_account(
        &payer.pubkey(),
        &emission_checkpoints_buffer.pubkey(),
        emission_lamports,
        emission_buffer_size as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_emission_buffer_ix],
        &payer.pubkey(),
        &[payer, emission_checkpoints_buffer],
        "Create emission checkpoints buffer",
    )
    .await?;

    let mapper_size = 8 + std::mem::size_of::<AddressIndexMapper>();
    let mapper_lamports = rent.minimum_balance(mapper_size);
    let create_address_index_map_ix = system_instruction::create_account(
        &payer.pubkey(),
        &address_index_map.pubkey(),
        mapper_lamports,
        mapper_size as u64,
        &coordinator_pool::ID,
    );

    submit_transaction(
        banks_client,
        &[create_address_index_map_ix],
        &payer.pubkey(),
        &[payer, address_index_map],
        "Create address index map",
    )
    .await?;

    let accounts = coordinator_pool::accounts::InitializePool {
        payer: payer.pubkey(),
        config_account: staking_config,
        coordinator_pool_data: pool_data.pubkey(),
        emission_checkpoints_buffer: emission_checkpoints_buffer.pubkey(),
        address_index_map: address_index_map.pubkey(),
        pool_config,
        slash_custody,
        system_program: system_program::ID,
    };

    // Manually build instruction data
    // Discriminator for initialize_pool: sha256("global:initialize_pool")[..8]
    let mut data = vec![95, 180, 10, 172, 84, 174, 232, 40];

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
    max_delegator_slash_ratio
        .serialize(&mut data)
        .expect("Failed to serialize max_delegator_slash_ratio");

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
