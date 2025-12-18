use anchor_lang::prelude::*;
use shared::constants::{CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT};

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::address_index_map::AddressIndexMapper;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::emission_checkpoint::{
    ComputeProviderEmission, CruncherEmission, DataProviderEmission, EmissionCheckpointsBuffer,
    MAX_CHECKPOINTS_PER_COORDINATOR, MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
    MAX_CRUNCHERS_PER_CHECKPOINT, MAX_DATA_PROVIDERS_PER_CHECKPOINT,
};
use crate::types::FRAC_64_MULTIPLIER;
use crate::utils::clock::get_current_epoch;
use crate::utils::utils::require_crunch_from_coordinator;
use shared::checkpoint::CheckpointClaimRecord;

#[derive(Accounts)]
pub struct AddEmissionCheckpoint<'info> {
    /// The coordinator creating the emission checkpoint (must be a signer)
    pub coordinator: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
        has_one = emission_checkpoints_buffer @ CoordinatorPoolError::InvalidEmissionCheckpointsAccount,
        has_one = address_index_map @ CoordinatorPoolError::InvalidAddressIndexMap,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account()]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(mut)]
    pub emission_checkpoints_buffer: AccountLoader<'info, EmissionCheckpointsBuffer>,

    #[account()]
    pub address_index_map: AccountLoader<'info, AddressIndexMapper>,
}

pub fn add_emission_checkpoint(
    ctx: Context<AddEmissionCheckpoint>,
    cruncher_indices: Vec<u32>,
    cruncher_rewards: Vec<u64>,
    compute_provider_addresses: Vec<Pubkey>,
    compute_provider_rewards: Vec<u64>,
    data_provider_addresses: Vec<Pubkey>,
    data_provider_rewards: Vec<u64>,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    require!(
        cruncher_indices.len() == cruncher_rewards.len(),
        CoordinatorPoolError::MismatchedCruncherArrayLengths
    );

    let total_cruncher_rewards: u64 = cruncher_rewards.iter().sum();
    require_eq!(
        total_cruncher_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    require!(
        compute_provider_addresses.len() == compute_provider_rewards.len(),
        CoordinatorPoolError::MismatchedComputeProviderArrayLengths
    );

    let total_compute_provider_rewards: u64 = compute_provider_rewards.iter().sum();
    require_eq!(
        total_compute_provider_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    require!(
        data_provider_addresses.len() == data_provider_rewards.len(),
        CoordinatorPoolError::MismatchedDataProviderArrayLengths
    );
    let total_data_provider_rewards: u64 = data_provider_rewards.iter().sum();
    require_eq!(
        total_data_provider_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    require!(
        cruncher_indices.len() <= MAX_CRUNCHERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyCrunchers
    );

    require!(
        compute_provider_addresses.len() <= MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyComputeProviders
    );

    require!(
        data_provider_addresses.len() <= MAX_DATA_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyDataProviders
    );

    // CRUNCHER VALIDATION: Validate crunchers belong to the crunch via CheckpointClaimRecord PDAs
    // remaining_accounts layout: [0..cruncher_indices.len()] = CheckpointClaimRecord PDAs for crunchers
    // Note: Data and compute providers use Pubkeys without validation for now (will be empty initially)

    let address_map = ctx.accounts.address_index_map.load()?;
    let crunch_key = ctx.accounts.crunch.key();

    // Validate cruncher indices and registration
    for i in 0..cruncher_indices.len() {
        let index = cruncher_indices[i];

        // Validate index is mapped
        require!(
            index < address_map.next_index,
            CoordinatorPoolError::InvalidCruncherIndex
        );

        let cruncher_wallet_address = address_map.address[index as usize];
        require!(
            cruncher_wallet_address != Pubkey::default(),
            CoordinatorPoolError::UnmappedCruncherIndex
        );

        let cruncher_address = Pubkey::find_program_address(
            &[
                CRUNCHER_SEED_CONSTANT.as_bytes(),
                cruncher_wallet_address.as_ref(),
            ],
            &shared::ID, // CheckpointClaimRecord is owned by coordinator program
        );

        // Validate cruncher belongs to this crunch via CheckpointClaimRecord PDA
        let claim_record_account = &ctx.remaining_accounts[i];

        // Derive expected PDA (seeds from coordinator program)
        let (expected_pda, _) = Pubkey::find_program_address(
            &[
                CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT.as_bytes(),
                crunch_key.as_ref(),
                cruncher_address.0.as_ref(),
            ],
            &shared::ID, // CheckpointClaimRecord is owned by coordinator program
        );

        require!(
            claim_record_account.key() == expected_pda,
            CoordinatorPoolError::InvalidClaimRecord
        );

        // Deserialize and validate crunch matches
        require!(
            claim_record_account.owner == &shared::ID,
            CoordinatorPoolError::InvalidClaimRecordOwner
        );

        // Validate crunch field matches by deserializing in a scoped block
        {
            let data = claim_record_account.try_borrow_data()?;
            let mut data_slice: &[u8] = &data;
            let claim_record = CheckpointClaimRecord::try_deserialize(&mut data_slice)?;
            require!(
                claim_record.crunch == crunch_key,
                CoordinatorPoolError::CruncherNotRegisteredForCrunch
            );
        }
    }

    let coordinator_pool_data = ctx.accounts.coordinator_pool_data.load()?;

    // Find the coordinator index for the signer
    let coordinator_index =
        coordinator_pool_data.get_coordinator_index(&ctx.accounts.coordinator.key())?;

    let mut emission_checkpoints = ctx.accounts.emission_checkpoints_buffer.load_mut()?;

    // Get the current checkpoint count for this specific coordinator
    let checkpoint_count =
        emission_checkpoints.checkpoint_events.checkpoint_counts[coordinator_index];

    // Calculate the ring buffer index for this coordinator
    let checkpoint_ring_index = (checkpoint_count as usize) % MAX_CHECKPOINTS_PER_COORDINATOR;

    // Get mutable reference to the checkpoint slot in the ring buffer
    let checkpoint = &mut emission_checkpoints.checkpoint_events.checkpoints[coordinator_index]
        [checkpoint_ring_index];

    require!(
        checkpoint.epoch < get_current_epoch()?,
        CoordinatorPoolError::CheckpointBufferNeedsAdvancing
    );
    // Set the crunch and epoch
    checkpoint.crunch = ctx.accounts.crunch.key();
    checkpoint.epoch = get_current_epoch()?;

    // Initialize all emissions to default (zero)
    checkpoint.crunchers = [CruncherEmission {
        reward: 0,
        cruncher_index: 0,
        _padding: [0; 4],
    }; MAX_CRUNCHERS_PER_CHECKPOINT];

    checkpoint.compute_providers = [ComputeProviderEmission {
        reward: 0,
        compute_provider: Pubkey::default(), // Changed to Pubkey::default()
    }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

    checkpoint.data_providers = [DataProviderEmission {
        reward: 0,
        data_provider: Pubkey::default(), // Changed to Pubkey::default()
    }; MAX_DATA_PROVIDERS_PER_CHECKPOINT];

    // Fill in the cruncher emissions
    for i in 0..cruncher_indices.len() {
        checkpoint.crunchers[i] = CruncherEmission {
            reward: cruncher_rewards[i],
            cruncher_index: cruncher_indices[i],
            _padding: [0; 4],
        };
    }

    // Fill in the compute provider emissions
    for i in 0..compute_provider_addresses.len() {
        checkpoint.compute_providers[i] = ComputeProviderEmission {
            reward: compute_provider_rewards[i],
            compute_provider: compute_provider_addresses[i], // Changed to use address
        };
    }

    // Fill in the data provider emissions
    for i in 0..data_provider_addresses.len() {
        checkpoint.data_providers[i] = DataProviderEmission {
            reward: data_provider_rewards[i],
            data_provider: data_provider_addresses[i], // Changed to use address
        };
    }

    // Increment the checkpoint count for this coordinator
    emission_checkpoints.checkpoint_events.checkpoint_counts[coordinator_index] =
        emission_checkpoints.checkpoint_events.checkpoint_counts[coordinator_index]
            .saturating_add(1);

    msg!(
        "Added emission checkpoint for coordinator {} at ring index {}",
        coordinator_index,
        checkpoint_ring_index
    );

    Ok(())
}
