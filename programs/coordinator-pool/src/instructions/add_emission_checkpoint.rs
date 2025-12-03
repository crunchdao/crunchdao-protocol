use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::emission_checkpoint::{
    CruncherEmission, ComputeProviderEmission, DataProviderEmission, EmissionCheckpoints,
    MAX_CHECKPOINTS_PER_COORDINATOR, MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
    MAX_CRUNCHERS_PER_CHECKPOINT, MAX_DATA_PROVIDERS_PER_CHECKPOINT,
};
use crate::utils::clock::get_current_epoch;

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
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account()]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(mut)]
    pub emission_checkpoints_buffer: AccountLoader<'info, EmissionCheckpoints>,
}

pub fn add_emission_checkpoint(
    ctx: Context<AddEmissionCheckpoint>,
    cruncher_pubkeys: Vec<Pubkey>,
    cruncher_rewards: Vec<u64>,
    compute_provider_pubkeys: Vec<Pubkey>,
    compute_provider_rewards: Vec<u64>,
    data_provider_pubkeys: Vec<Pubkey>,
    data_provider_rewards: Vec<u64>,
) -> Result<()> {
    let crunch = ctx.accounts.crunch.key();

    // Validate crunch account data and verify coordinator ownership
    let crunch_data = ctx.accounts.crunch.try_borrow_data()?;
    require!(
        crunch_data.len() >= 40, // At least 8 bytes discriminator + 32 bytes Pubkey
        CoordinatorPoolError::InvalidCrunch
    );

    // Extract the coordinator pubkey (first field after discriminator, 32 bytes)
    if crunch_data.len() < 40 {
        return Err(CoordinatorPoolError::InvalidCrunch.into());
    }

    // Read exactly 32 bytes for the coordinator pubkey
    let coordinator_bytes = &crunch_data[8..40];
    let crunch_coordinator = Pubkey::try_from(coordinator_bytes)
        .map_err(|_| CoordinatorPoolError::InvalidCrunch)?;

    // Verify the coordinator creating the checkpoint owns this crunch
    require!(
        crunch_coordinator == ctx.accounts.coordinator.key(),
        CoordinatorPoolError::InvalidCoordinatorForCrunch
    );

    require!(
        cruncher_pubkeys.len() == cruncher_rewards.len(),
        CoordinatorPoolError::MismatchedCruncherArrayLengths
    );

    require!(
        compute_provider_pubkeys.len() == compute_provider_rewards.len(),
        CoordinatorPoolError::MismatchedComputeProviderArrayLengths
    );

    require!(
        data_provider_pubkeys.len() == data_provider_rewards.len(),
        CoordinatorPoolError::MismatchedDataProviderArrayLengths
    );

    require!(
        cruncher_pubkeys.len() <= MAX_CRUNCHERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyCrunchers
    );

    require!(
        compute_provider_pubkeys.len() <= MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyComputeProviders
    );

    require!(
        data_provider_pubkeys.len() <= MAX_DATA_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyDataProviders
    );

    let coordinator_pool_data = ctx.accounts.coordinator_pool_data.load()?;

    // Find the coordinator index for the signer
    let coordinator_pubkey = ctx.accounts.coordinator.key();
    let mut coordinator_index: Option<usize> = None;
    for i in 0..MAX_COORDINATORS {
        if coordinator_pool_data.coordinators[i] == coordinator_pubkey {
            coordinator_index = Some(i);
            break;
        }
    }

    let coordinator_index = coordinator_index.ok_or(CoordinatorPoolError::CoordinatorNotFound)?;

    let mut emission_checkpoints = ctx.accounts.emission_checkpoints_buffer.load_mut()?;

    // Get the current checkpoint count for this coordinator
    let checkpoint_count = emission_checkpoints.checkpoint_events.checkpoint_count;

    // Calculate the ring buffer index
    let checkpoint_ring_index = (checkpoint_count as usize) % MAX_CHECKPOINTS_PER_COORDINATOR;

    // Get mutable reference to the checkpoint slot in the ring buffer
    let checkpoint =
        &mut emission_checkpoints.checkpoint_events.checkpoints[coordinator_index]
            [checkpoint_ring_index];

    // Set the crunch and epoch
    checkpoint.crunch = crunch;
    checkpoint.epoch = get_current_epoch()?;

    // Initialize all emissions to default (zero)
    checkpoint.crunchers = [CruncherEmission {
        cruncher: Pubkey::default(),
        reward: 0,
    }; MAX_CRUNCHERS_PER_CHECKPOINT];

    checkpoint.compute_providers = [ComputeProviderEmission {
        compute_provider: Pubkey::default(),
        reward: 0,
    }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

    checkpoint.data_providers = [DataProviderEmission {
        data_provider: Pubkey::default(),
        reward: 0,
    }; MAX_DATA_PROVIDERS_PER_CHECKPOINT];

    // Fill in the cruncher emissions
    for i in 0..cruncher_pubkeys.len() {
        checkpoint.crunchers[i] = CruncherEmission {
            cruncher: cruncher_pubkeys[i],
            reward: cruncher_rewards[i],
        };
    }

    // Fill in the compute provider emissions
    for i in 0..compute_provider_pubkeys.len() {
        checkpoint.compute_providers[i] = ComputeProviderEmission {
            compute_provider: compute_provider_pubkeys[i],
            reward: compute_provider_rewards[i],
        };
    }

    // Fill in the data provider emissions
    for i in 0..data_provider_pubkeys.len() {
        checkpoint.data_providers[i] = DataProviderEmission {
            data_provider: data_provider_pubkeys[i],
            reward: data_provider_rewards[i],
        };
    }

    // Increment the checkpoint count
    emission_checkpoints.checkpoint_events.checkpoint_count += 1;

    msg!(
        "Added emission checkpoint for coordinator {} at ring index {}",
        coordinator_index,
        checkpoint_ring_index
    );

    Ok(())
}
