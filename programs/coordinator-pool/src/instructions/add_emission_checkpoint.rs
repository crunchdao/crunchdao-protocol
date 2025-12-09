use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::emission_checkpoint::{
    ComputeProviderEmission, CruncherEmission, DataProviderEmission, EmissionCheckpointsBuffer,
    MAX_CHECKPOINTS_PER_COORDINATOR, MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
    MAX_CRUNCHERS_PER_CHECKPOINT, MAX_DATA_PROVIDERS_PER_CHECKPOINT,
};
use crate::utils::clock::get_current_epoch;
use crate::utils::utils::require_crunch_from_coordinator;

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
    pub emission_checkpoints_buffer: AccountLoader<'info, EmissionCheckpointsBuffer>,
}

pub fn add_emission_checkpoint(
    ctx: Context<AddEmissionCheckpoint>,
    cruncher_indices: Vec<u32>,
    cruncher_rewards: Vec<u64>,
    compute_provider_indices: Vec<u32>,
    compute_provider_rewards: Vec<u64>,
    data_provider_indices: Vec<u32>,
    data_provider_rewards: Vec<u64>,
) -> Result<()> {
    let crunch = ctx.accounts.crunch.key();

    //this might need more strict validation
    //1. Is the crunch started?
    //2. Are all crunchers really part of the crunch?
    //especially point 2 is tricky to validate onchain, because we do not have crunch.crunchers anymore
    //the impact of posting invalid cruchers here is not really clear.
    //malicious coordinators could try to assign rewards to people who are not competing.
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    require!(
        cruncher_indices.len() == cruncher_rewards.len(),
        CoordinatorPoolError::MismatchedCruncherArrayLengths
    );

    require!(
        compute_provider_indices.len() == compute_provider_rewards.len(),
        CoordinatorPoolError::MismatchedComputeProviderArrayLengths
    );

    require!(
        data_provider_indices.len() == data_provider_rewards.len(),
        CoordinatorPoolError::MismatchedDataProviderArrayLengths
    );

    require!(
        cruncher_indices.len() <= MAX_CRUNCHERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyCrunchers
    );

    require!(
        compute_provider_indices.len() <= MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyComputeProviders
    );

    require!(
        data_provider_indices.len() <= MAX_DATA_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyDataProviders
    );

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
    checkpoint.crunch = crunch;
    checkpoint.epoch = get_current_epoch()?;

    // Initialize all emissions to default (zero)
    checkpoint.crunchers = [CruncherEmission {
        reward: 0,
        cruncher_index: 0,
        _padding: [0; 4],
    }; MAX_CRUNCHERS_PER_CHECKPOINT];

    checkpoint.compute_providers = [ComputeProviderEmission {
        reward: 0,
        compute_provider: 0,
        _padding: [0; 4],
    }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

    checkpoint.data_providers = [DataProviderEmission {
        reward: 0,
        data_provider: 0,
        _padding: [0; 4],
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
    for i in 0..compute_provider_indices.len() {
        checkpoint.compute_providers[i] = ComputeProviderEmission {
            reward: compute_provider_rewards[i],
            compute_provider: compute_provider_indices[i],
            _padding: [0; 4],
        };
    }

    // Fill in the data provider emissions
    for i in 0..data_provider_indices.len() {
        checkpoint.data_providers[i] = DataProviderEmission {
            reward: data_provider_rewards[i],
            data_provider: data_provider_indices[i],
            _padding: [0; 4],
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
