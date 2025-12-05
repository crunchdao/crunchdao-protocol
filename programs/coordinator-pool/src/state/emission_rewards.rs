use {
    crate::{
        constants::{
            MAX_COMPUTE_PROVIDERS_PER_EVENT, MAX_CRUNCHERS_PER_EVENT, MAX_CRUNCHES_PER_COORDINATOR,
            MAX_DATA_PROVIDERS_PER_EVENT,
        },
        errors::CoordinatorPoolError,
        state::{
            coordinator_pool::CrunchEmissionConfig,
            emission_checkpoint::{
                EmissionCheckpoint, MAX_CHECKPOINTS_PER_COORDINATOR,
                MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT, MAX_CRUNCHERS_PER_CHECKPOINT,
                MAX_DATA_PROVIDERS_PER_CHECKPOINT,
            },
            event::{CrunchRewards, CruncherReward, ProviderReward},
        },
        utils::types::FRAC_64_MULTIPLIER,
    },
    anchor_lang::prelude::*,
};

/// Reward for a participant with their average fraction across checkpoints
#[derive(Clone, Copy, Default)]
struct ParticipantReward {
    pub wallet: Pubkey,
    pub total_fraction: u64,   // Sum of reward fractions across checkpoints
    pub checkpoint_count: u64, // Number of checkpoints this participant appeared in
    pub crunch: Pubkey,        // Which crunch this participant belongs to
}

/// Helper function to process rewards for a participant type
fn process_participant_rewards<E, const N: usize>(
    emissions: &[E],
    participants: &mut [ParticipantReward; N],
    count: &mut usize,
    crunch: Pubkey,
    extract_wallet_and_reward: impl Fn(&E) -> (Pubkey, u64),
    max_error: CoordinatorPoolError,
) -> Result<()> {
    for emission in emissions.iter() {
        let (wallet, reward) = extract_wallet_and_reward(emission);

        // Skip empty entries
        if wallet == Pubkey::default() && reward == 0 {
            continue;
        }

        // Find existing entry or create new one
        let mut found = false;
        for participant in participants.iter_mut().take(*count) {
            if participant.wallet == wallet {
                participant.total_fraction = participant
                    .total_fraction
                    .checked_add(reward)
                    .ok_or(CoordinatorPoolError::GenericOverflow)?;
                participant.checkpoint_count += 1;
                found = true;
                break;
            }
        }

        if !found {
            if *count >= N {
                return Err(max_error.into());
            }
            participants[*count] = ParticipantReward {
                wallet,
                total_fraction: reward,
                checkpoint_count: 1,
                crunch,
            };
            *count += 1;
        }
    }
    Ok(())
}

/// Helper function to calculate final rewards from accumulated participant data
fn calculate_final_rewards<const N: usize>(
    participants: &[ParticipantReward; N],
    count: usize,
    crunch_fund_configs: &[CrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR],
    extract_fund_amount: impl Fn(&CrunchEmissionConfig) -> u64,
) -> Result<(Vec<(Pubkey, u64)>, u64)> {
    let mut rewards = Vec::new();
    let mut total_fund_used = 0u64;

    for participant in participants.iter().take(count) {
        // Find the fund config for this participant's crunch
        let fund_config = crunch_fund_configs
            .iter()
            .find(|c| c.crunch == participant.crunch)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;

        let fund_amount = extract_fund_amount(fund_config);

        // Calculate average fraction: total / count
        let avg_fraction = participant.total_fraction / participant.checkpoint_count;

        // Calculate final reward: avg_fraction * configured_fund
        let reward_amount = (u128::from(fund_amount) * u128::from(avg_fraction)
            / u128::from(FRAC_64_MULTIPLIER))
        .try_into()
        .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

        rewards.push((participant.wallet, reward_amount));

        total_fund_used = total_fund_used
            .checked_add(fund_amount)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;
    }

    Ok((rewards, total_fund_used))
}

/// Accumulated rewards for all participants in an epoch
pub struct EpochRewards {
    pub cruncher_rewards: Vec<(Pubkey, u64)>, // (wallet, amount)
    pub data_provider_rewards: Vec<(Pubkey, u64)>,
    pub compute_provider_rewards: Vec<(Pubkey, u64)>,
    pub crunch_fund_used: u64,
    pub data_provider_fund_used: u64,
    pub compute_provider_fund_used: u64,
}

/// Calculate rewards for all participants based on checkpoints and configured funds
///
/// For each crunch in the epoch:
/// 1. Find all checkpoints for that crunch
/// 2. Average the reward fractions across checkpoints for each participant
/// 3. Multiply average fraction by configured fund to get final reward
/// 4. Accumulate into result vectors
pub fn calculate_epoch_rewards(
    epoch: u64,
    checkpoints: &[EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR],
    crunch_fund_configs: &[CrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR],
) -> Result<EpochRewards> {
    // Use fixed-size arrays on stack - much cheaper than HashMap for small sizes
    let mut crunchers: [ParticipantReward; MAX_CRUNCHERS_PER_CHECKPOINT] =
        [ParticipantReward::default(); MAX_CRUNCHERS_PER_CHECKPOINT];
    let mut crunchers_count: usize = 0;

    let mut data_providers: [ParticipantReward; MAX_DATA_PROVIDERS_PER_CHECKPOINT] =
        [ParticipantReward::default(); MAX_DATA_PROVIDERS_PER_CHECKPOINT];
    let mut data_providers_count: usize = 0;

    let mut compute_providers: [ParticipantReward; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT] =
        [ParticipantReward::default(); MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT];
    let mut compute_providers_count: usize = 0;

    // Accumulate reward fractions across all checkpoints in this epoch
    for checkpoint in checkpoints.iter().filter(|c| c.epoch == epoch) {
        let crunch = checkpoint.crunch;

        // Process cruncher rewards
        process_participant_rewards(
            &checkpoint.crunchers,
            &mut crunchers,
            &mut crunchers_count,
            crunch,
            |e| (e.cruncher, e.reward),
            CoordinatorPoolError::TooManyCrunchers,
        )?;

        // Process data provider rewards
        process_participant_rewards(
            &checkpoint.data_providers,
            &mut data_providers,
            &mut data_providers_count,
            crunch,
            |e| (e.data_provider, e.reward),
            CoordinatorPoolError::TooManyDataProviders,
        )?;

        // Process compute provider rewards
        process_participant_rewards(
            &checkpoint.compute_providers,
            &mut compute_providers,
            &mut compute_providers_count,
            crunch,
            |e| (e.compute_provider, e.reward),
            CoordinatorPoolError::TooManyComputeProviders,
        )?;
    }

    // Calculate final rewards: avg_fraction * configured_fund
    let (cruncher_rewards, crunch_fund_used) =
        calculate_final_rewards(&crunchers, crunchers_count, crunch_fund_configs, |c| {
            c.cruncher_emission_amount
        })?;

    let (data_provider_rewards, data_provider_fund_used) = calculate_final_rewards(
        &data_providers,
        data_providers_count,
        crunch_fund_configs,
        |c| c.dataprovider_emission_amount,
    )?;

    let (compute_provider_rewards, compute_provider_fund_used) = calculate_final_rewards(
        &compute_providers,
        compute_providers_count,
        crunch_fund_configs,
        |c| c.compute_provider_emission_amount,
    )?;

    Ok(EpochRewards {
        cruncher_rewards,
        data_provider_rewards,
        compute_provider_rewards,
        crunch_fund_used,
        data_provider_fund_used,
        compute_provider_fund_used,
    })
}

/// Helper function to convert Vec rewards to fixed-size array
fn vec_to_fixed_array<T: Default + Copy, const N: usize>(
    rewards: &[(Pubkey, u64)],
    create_item: impl Fn(Pubkey, u64) -> T,
) -> [T; N] {
    let mut array: [T; N] = std::array::from_fn(|_| T::default());
    for (i, (wallet, amount)) in rewards.iter().take(N).enumerate() {
        array[i] = create_item(*wallet, *amount);
    }
    array
}

impl EpochRewards {
    /// Convert Vec-based rewards to fixed-size arrays for storage in CrunchRewards
    pub fn to_crunch_rewards(&self) -> Result<CrunchRewards> {
        let crunchers =
            vec_to_fixed_array(&self.cruncher_rewards, |wallet, amount| CruncherReward {
                cruncher: wallet,
                amount,
                claimed: 0,
                _padding2: [0; 7],
            });

        let data_providers = vec_to_fixed_array(&self.data_provider_rewards, |wallet, amount| {
            ProviderReward {
                wallet,
                amount,
                claimed: 0,
                _padding: [0; 7],
            }
        });

        let compute_providers =
            vec_to_fixed_array(&self.compute_provider_rewards, |wallet, amount| {
                ProviderReward {
                    wallet,
                    amount,
                    claimed: 0,
                    _padding: [0; 7],
                }
            });

        Ok(CrunchRewards {
            crunchers,
            data_providers,
            compute_providers,
        })
    }
}
