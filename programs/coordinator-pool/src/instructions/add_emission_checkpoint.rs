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

#[derive(Accounts)]
pub struct AddEmissionCheckpoint<'info> {
    #[account(
        constraint = reward_program_authority.key() == pool_config.reward_program_authority @ CoordinatorPoolError::RewardProgramAuthorityRequired
    )]
    pub reward_program_authority: Signer<'info>,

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
    crunch: Pubkey,
    cruncher_pubkeys: Vec<Pubkey>,
    cruncher_rewards: Vec<u64>,
    compute_provider_pubkeys: Vec<Pubkey>,
    compute_provider_rewards: Vec<u64>,
    data_provider_pubkeys: Vec<Pubkey>,
    data_provider_rewards: Vec<u64>,
) -> Result<()> {
    require!(
        crunch != Pubkey::default(),
        CoordinatorPoolError::InvalidCrunch
    );

    require!(
        cruncher_pubkeys.len() == cruncher_rewards.len(),
        CoordinatorPoolError::InvalidCrunch
    );

    require!(
        compute_provider_pubkeys.len() == compute_provider_rewards.len(),
        CoordinatorPoolError::InvalidCrunch
    );

    require!(
        data_provider_pubkeys.len() == data_provider_rewards.len(),
        CoordinatorPoolError::InvalidCrunch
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

    // Find the coordinator index for the given crunch
    let mut coordinator_index: Option<usize> = None;
    for i in 0..MAX_COORDINATORS {
        if coordinator_pool_data.coordinators[i] == crunch {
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

    // Set the crunch and checkpoint index
    checkpoint.crunch = crunch;
    checkpoint.checkpoint_index = checkpoint_ring_index as u16;
    checkpoint._padding = [0; 6];

    // Initialize all emissions to default (zero)
    checkpoint.crunchers = [CruncherEmission {
        cruncher: Pubkey::default(),
        reward: 0,
        claimed: 0,
        _padding: [0; 7],
    }; MAX_CRUNCHERS_PER_CHECKPOINT];

    checkpoint.compute_providers = [ComputeProviderEmission {
        compute_provider: Pubkey::default(),
        reward: 0,
        claimed: 0,
        _padding: [0; 7],
    }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

    checkpoint.data_providers = [DataProviderEmission {
        data_provider: Pubkey::default(),
        reward: 0,
        claimed: 0,
        _padding: [0; 7],
    }; MAX_DATA_PROVIDERS_PER_CHECKPOINT];

    // Fill in the cruncher emissions
    for i in 0..cruncher_pubkeys.len() {
        checkpoint.crunchers[i] = CruncherEmission {
            cruncher: cruncher_pubkeys[i],
            reward: cruncher_rewards[i],
            claimed: 0,
            _padding: [0; 7],
        };
    }

    // Fill in the compute provider emissions
    for i in 0..compute_provider_pubkeys.len() {
        checkpoint.compute_providers[i] = ComputeProviderEmission {
            compute_provider: compute_provider_pubkeys[i],
            reward: compute_provider_rewards[i],
            claimed: 0,
            _padding: [0; 7],
        };
    }

    // Fill in the data provider emissions
    for i in 0..data_provider_pubkeys.len() {
        checkpoint.data_providers[i] = DataProviderEmission {
            data_provider: data_provider_pubkeys[i],
            reward: data_provider_rewards[i],
            claimed: 0,
            _padding: [0; 7],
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
