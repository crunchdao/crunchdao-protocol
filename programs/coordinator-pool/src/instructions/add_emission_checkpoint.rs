use anchor_lang::prelude::*;
use shared::constants::{
    CHECKPOINT_CLAIM_RECORD_SEED_CONSTANT, COORDINATOR_SEED_CONSTANT, CRUNCHER_SEED_CONSTANT,
};
use shared::coordinator::{Coordinator, CoordinatorState};

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::address_index_map::AddressIndexMapper;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::state::emission_checkpoint::{
    ComputeProviderReward, CruncherReward, DataProviderReward, EmissionCheckpointsBuffer,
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
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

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

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct CruncherRewardRequest {
    pub cruncher_index: u32,
    pub reward_pct: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct ProviderRewardRequest {
    pub provider: Pubkey,
    pub reward_pct: u64,
}

pub fn add_emission_checkpoint(
    ctx: Context<AddEmissionCheckpoint>,
    cruncher_rewards: Vec<CruncherRewardRequest>,
    compute_provider_rewards: Vec<ProviderRewardRequest>,
    data_provider_rewards: Vec<ProviderRewardRequest>,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.signer.key())?;

    let coordinator_pool_data = ctx.accounts.coordinator_pool_data.load()?;
    // Find the coordinator index for the signer
    let coordinator_index =
        coordinator_pool_data.get_coordinator_index(&ctx.accounts.coordinator.key())?;

    require!(
        coordinator_pool_data.coordinator_crunch_fund_config[coordinator_index]
            .iter()
            .any(|config| config.crunch == ctx.accounts.crunch.key()),
        CoordinatorPoolError::MissingCrunchFundConfig
    );
    let total_cruncher_rewards: u64 = cruncher_rewards
        .iter()
        .try_fold(0u64, |acc, c| acc.checked_add(c.reward_pct))
        .ok_or(CoordinatorPoolError::GenericOverflow)?;

    require_eq!(
        total_cruncher_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    let total_compute_provider_rewards: u64 = compute_provider_rewards
        .iter()
        .try_fold(0u64, |acc, p| acc.checked_add(p.reward_pct))
        .ok_or(CoordinatorPoolError::GenericOverflow)?;
    require_eq!(
        total_compute_provider_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    let total_data_provider_rewards: u64 = data_provider_rewards
        .iter()
        .try_fold(0u64, |acc, p| acc.checked_add(p.reward_pct))
        .ok_or(CoordinatorPoolError::GenericOverflow)?;
    require_eq!(
        total_data_provider_rewards,
        FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig,
    );

    require!(
        cruncher_rewards.len() <= MAX_CRUNCHERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyCrunchers
    );

    require!(
        compute_provider_rewards.len() <= MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyComputeProviders
    );

    require!(
        data_provider_rewards.len() <= MAX_DATA_PROVIDERS_PER_CHECKPOINT,
        CoordinatorPoolError::TooManyDataProviders
    );

    // CRUNCHER VALIDATION: Validate crunchers belong to the crunch via CheckpointClaimRecord PDAs
    // remaining_accounts layout: [0..cruncher_indices.len()] = CheckpointClaimRecord PDAs for crunchers
    // Note: Data and compute providers use Pubkeys without validation for now

    let address_map = ctx.accounts.address_index_map.load()?;
    let crunch_key = ctx.accounts.crunch.key();

    // Validate cruncher indices and registration
    for (i, cruncher_reward) in cruncher_rewards.iter().enumerate() {
        let index = cruncher_reward.cruncher_index;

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

    let mut emission_checkpoints = ctx.accounts.emission_checkpoints_buffer.load_mut()?;

    // Get the current checkpoint count for this specific coordinator
    let checkpoint_count =
        emission_checkpoints.checkpoint_events.checkpoint_counts[coordinator_index];

    // Calculate the ring buffer index for this coordinator
    let checkpoint_ring_index = (checkpoint_count as usize) % MAX_CHECKPOINTS_PER_COORDINATOR;

    // Read last_processed_epoch before taking mutable reference
    let current_epoch = get_current_epoch()?;
    let last_processed_epoch = emission_checkpoints.last_processed_epoch;

    // Get mutable reference to the checkpoint slot in the ring buffer
    let checkpoint = &mut emission_checkpoints.checkpoint_events.checkpoints[coordinator_index]
        [checkpoint_ring_index];

    require!(
        checkpoint.epoch <= last_processed_epoch,
        CoordinatorPoolError::CheckpointBufferNeedsAdvancing
    );
    // Set the crunch and epoch
    checkpoint.crunch = ctx.accounts.crunch.key();
    checkpoint.epoch = current_epoch;

    // Initialize all emissions to default (zero)
    checkpoint.crunchers = [CruncherReward {
        reward_pct: 0,
        cruncher_index: 0,
        _padding: [0; 4],
    }; MAX_CRUNCHERS_PER_CHECKPOINT];

    checkpoint.compute_providers = [ComputeProviderReward {
        reward_pct: 0,
        provider: Pubkey::default(),
    }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];

    checkpoint.data_providers = [DataProviderReward {
        reward_pct: 0,
        provider: Pubkey::default(),
    }; MAX_DATA_PROVIDERS_PER_CHECKPOINT];

    // Fill in the cruncher emissions
    for (i, cruncher_reward) in cruncher_rewards.iter().enumerate() {
        checkpoint.crunchers[i] = CruncherReward {
            reward_pct: cruncher_reward.reward_pct,
            cruncher_index: cruncher_reward.cruncher_index,
            _padding: [0; 4],
        };
    }

    // Fill in the compute provider emissions
    for (i, compute_provider_reward) in compute_provider_rewards.iter().enumerate() {
        checkpoint.compute_providers[i] = ComputeProviderReward {
            reward_pct: compute_provider_reward.reward_pct,
            provider: compute_provider_reward.provider,
        };
    }

    // Fill in the data provider emissions
    for (i, data_provider_reward) in data_provider_rewards.iter().enumerate() {
        checkpoint.data_providers[i] = DataProviderReward {
            reward_pct: data_provider_reward.reward_pct,
            provider: data_provider_reward.provider,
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
