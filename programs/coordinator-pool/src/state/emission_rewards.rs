use {
    crate::{
        constants::MAX_CRUNCHES_PER_COORDINATOR,
        errors::CoordinatorPoolError,
        state::{
            coordinator_pool::CrunchFundConfig,
            emission_checkpoint::{
                CruncherReward, EmissionCheckpoint, ProviderReward,
                MAX_CHECKPOINTS_PER_COORDINATOR, MAX_CRUNCHERS_PER_CHECKPOINT,
                MAX_PROVIDERS_PER_CHECKPOINT,
            },
            event::{CrunchRewards, CruncherRewardClaim, ProviderRewardClaim},
        },
        utils::types::FRAC_64_MULTIPLIER,
    },
    anchor_lang::prelude::*,
};

/// Reward for a cruncher participant with their average fraction across checkpoints
#[derive(Clone, Copy, Default)]
struct ParticipantReward {
    pub address_index: u32,
    pub total_fraction: u64,   // Sum of reward fractions across checkpoints
    pub checkpoint_count: u64, // Number of checkpoints this participant appeared in
    pub crunch: Pubkey,
    pub amount: u64,
}

/// Reward for a provider (data/compute) with their average fraction across checkpoints
#[derive(Clone, Copy)]
struct ProviderParticipantReward {
    pub wallet: Pubkey,
    pub total_fraction: u64,   // Sum of reward fractions across checkpoints
    pub checkpoint_count: u64, // Number of checkpoints this participant appeared in
    pub crunch: Pubkey,
    pub amount: u64,
}

impl Default for ProviderParticipantReward {
    fn default() -> Self {
        Self {
            wallet: Pubkey::default(),
            total_fraction: 0,
            checkpoint_count: 0,
            crunch: Pubkey::default(),
            amount: 0,
        }
    }
}

/// Helper function to process rewards for a cruncher participant type
/// it will loop over all rewards, and accumulate total fractions and checkpoint counts
/// for each unique participant (address_index + crunch)
fn process_cruncher_rewards(
    rewards: &[CruncherReward; MAX_CRUNCHERS_PER_CHECKPOINT],
    participants: &mut Vec<ParticipantReward>,
    crunch: Pubkey,
) -> Result<()> {
    for reward in rewards.iter() {
        let (address_index, reward_percentage) = (reward.cruncher_index, reward.reward_pct);
        // Skip empty entries
        if reward.cruncher_index == 0 && reward.reward_pct == 0 {
            continue;
        }

        if let Some(existing) = participants
            .iter_mut()
            .find(|p| p.address_index == address_index && p.crunch == crunch)
        {
            existing.total_fraction = existing
                .total_fraction
                .checked_add(reward_percentage)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;
            existing.checkpoint_count += 1;
        } else {
            participants.push(ParticipantReward {
                address_index,
                total_fraction: reward_percentage,
                checkpoint_count: 1,
                crunch,
                amount: 0, // Will be calculated later
            });
        }
    }
    Ok(())
}

/// Helper function to process rewards for a provider participant type (data/compute providers)
/// it will loop over all emissions, and accumulate total fractions and checkpoint counts
/// for each unique provider (wallet + crunch)
fn process_provider_rewards(
    rewards: &[ProviderReward; MAX_PROVIDERS_PER_CHECKPOINT],
    providers: &mut Vec<ProviderParticipantReward>,
    crunch: Pubkey,
) -> Result<()> {
    for reward in rewards.iter() {
        let (wallet, reward_percentage) = (reward.provider, reward.reward_pct);

        // Skip empty entries
        if wallet == Pubkey::default() && reward_percentage == 0 {
            continue;
        }

        if let Some(existing) = providers
            .iter_mut()
            .find(|p| p.wallet == wallet && p.crunch == crunch)
        {
            existing.total_fraction = existing
                .total_fraction
                .checked_add(reward_percentage)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;
            existing.checkpoint_count += 1;
        } else {
            providers.push(ProviderParticipantReward {
                wallet,
                total_fraction: reward_percentage,
                checkpoint_count: 1,
                crunch,
                amount: 0, // Will be calculated later
            });
        }
    }
    Ok(())
}

/// Accumulated rewards for all participants in an epoch
pub struct EpochRewards {
    pub cruncher_rewards: Vec<(u32, u64)>, // (address_index, amount)
    pub data_provider_rewards: Vec<(Pubkey, u64)>, // (wallet, amount) - using Pubkey directly
    pub compute_provider_rewards: Vec<(Pubkey, u64)>, // (wallet, amount) - using Pubkey directly
    pub crunch_fund_used: u64,
    pub data_provider_fund_used: u64,
    pub compute_provider_fund_used: u64,
}

fn calculate_amounts_for_participants(
    participants: &mut [ParticipantReward],
    crunch_fund_configs: &[CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR],
) -> Result<u64> {
    let mut funds_used = 0;
    for participant in participants.iter_mut() {
        // Find the matching crunch config
        if let Some(config) = crunch_fund_configs
            .iter()
            .find(|c| c.crunch == participant.crunch)
        {
            let fund_amount = config.cruncher_emission_amount;
            if fund_amount > 0 {
                // Calculate this participant's reward amount
                let avg_frac = if participant.checkpoint_count > 0 {
                    participant.total_fraction / participant.checkpoint_count
                } else {
                    0
                };

                participant.amount = (u128::from(fund_amount) * u128::from(avg_frac)
                    / u128::from(FRAC_64_MULTIPLIER))
                .try_into()
                .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

                funds_used += participant.amount;
            }
        }
    }
    Ok(funds_used)
}

fn calculate_amounts_for_providers(
    providers: &mut [ProviderParticipantReward],
    crunch_fund_configs: &[CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR],
    extract_fund_amount: impl Fn(&CrunchFundConfig) -> u64,
) -> Result<u64> {
    let mut funds_used = 0;
    for provider in providers.iter_mut() {
        // Find the matching crunch config
        if let Some(config) = crunch_fund_configs
            .iter()
            .find(|c| c.crunch == provider.crunch)
        {
            let fund_amount = extract_fund_amount(config);
            if fund_amount > 0 {
                // Calculate this provider's reward amount
                let avg_frac = if provider.checkpoint_count > 0 {
                    provider.total_fraction / provider.checkpoint_count
                } else {
                    0
                };

                provider.amount = (u128::from(fund_amount) * u128::from(avg_frac)
                    / u128::from(FRAC_64_MULTIPLIER))
                .try_into()
                .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

                funds_used += provider.amount;
            }
        }
    }
    Ok(funds_used)
}

/// Calculate rewards for all participants based on checkpoints and configured funds
/// On a high level what happens, first loop.
/// 1. Go over all the checkpoints in the epoch
/// 2. aggregate the total fraction per crunch per cruncher
///
/// An alternative way of sort_and_trim_participants now could be to go over all the crunchers,
/// calculate the amounts in money per cruncher add that to one big Vec
/// then sort and trim back to the size, how could that be problematic?
/// Then trim down the lists of crunchers per crunch to  sorted by crunch
///
/// For each crunch in the epoch:
/// 1. Find all checkpoints for that crunch
/// 2. Average the reward fractions across checkpoints for each participant
/// 3. Multiply average fraction by configured fund to get final reward
/// 4. Accumulate into result vectors
pub fn calculate_epoch_rewards(
    epoch: u64,
    checkpoints: &[EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR],
    crunch_fund_configs: &[CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR],
) -> Result<EpochRewards> {
    let mut crunchers: Vec<ParticipantReward> = Vec::new();
    let mut data_providers: Vec<ProviderParticipantReward> = Vec::new();
    let mut compute_providers: Vec<ProviderParticipantReward> = Vec::new();

    for checkpoint in checkpoints.iter().filter(|c| c.epoch == epoch) {
        let crunch = checkpoint.crunch;

        //filling up crunchers over all checkpoints,
        //adding an entry per cruncher and crunch with the total percentage over checkpoints
        process_cruncher_rewards(&checkpoint.crunchers, &mut crunchers, crunch)?;

        //filling up data_providers over all checkpoints, also with total percentage over checkpoints
        process_provider_rewards(&checkpoint.data_providers, &mut data_providers, crunch)?;

        //filling up compute_providers over all checkpoints, also with total percentage over checkpoints
        process_provider_rewards(
            &checkpoint.compute_providers,
            &mut compute_providers,
            crunch,
        )?;
    }

    //now in looping through participants and the fund configs we can assign the amounts
    let crunch_fund_used = calculate_amounts_for_participants(&mut crunchers, crunch_fund_configs)?;
    let data_provider_fund_used =
        calculate_amounts_for_providers(&mut data_providers, crunch_fund_configs, |c| {
            c.dataprovider_emission_amount
        })?;
    let compute_provider_fund_used =
        calculate_amounts_for_providers(&mut compute_providers, crunch_fund_configs, |c| {
            c.compute_provider_emission_amount
        })?;

    // Now trim by amount to keep the highest actual earners
    crunchers.sort_by(|a, b| b.amount.cmp(&a.amount));
    crunchers.truncate(MAX_CRUNCHERS_PER_CHECKPOINT);

    data_providers.sort_by(|a, b| b.amount.cmp(&a.amount));
    crunchers.truncate(MAX_CRUNCHERS_PER_CHECKPOINT);

    compute_providers.sort_by(|a, b| b.amount.cmp(&a.amount));
    crunchers.truncate(MAX_CRUNCHERS_PER_CHECKPOINT);

    let cruncher_rewards = crunchers
        .iter()
        .map(|c| (c.address_index, c.amount))
        .collect();
    let data_provider_rewards = data_providers
        .iter()
        .map(|p| (p.wallet, p.amount))
        .collect();
    let compute_provider_rewards = compute_providers
        .iter()
        .map(|p| (p.wallet, p.amount))
        .collect();
    Ok(EpochRewards {
        cruncher_rewards,
        data_provider_rewards,
        compute_provider_rewards,
        crunch_fund_used,
        data_provider_fund_used,
        compute_provider_fund_used,
    })
}

/// Helper function to convert Vec rewards with u32 keys to fixed-size array
fn vec_to_fixed_array_u32<T: Default + Copy, const N: usize>(
    rewards: &[(u32, u64)],
    create_item: impl Fn(u32, u64) -> T,
) -> [T; N] {
    let mut array: [T; N] = std::array::from_fn(|_| T::default());
    for (i, (key, amount)) in rewards.iter().take(N).enumerate() {
        array[i] = create_item(*key, *amount);
    }
    array
}

/// Helper function to convert Vec rewards with Pubkey keys to fixed-size array
fn vec_to_fixed_array_pubkey<T: Default + Copy, const N: usize>(
    rewards: &[(Pubkey, u64)],
    create_item: impl Fn(Pubkey, u64) -> T,
) -> [T; N] {
    let mut array: [T; N] = std::array::from_fn(|_| T::default());
    for (i, (key, amount)) in rewards.iter().take(N).enumerate() {
        array[i] = create_item(*key, *amount);
    }
    array
}

impl EpochRewards {
    /// Convert Vec-based rewards to fixed-size arrays for storage in CrunchRewards
    pub fn to_crunch_rewards(&self) -> Result<CrunchRewards> {
        let crunchers = vec_to_fixed_array_u32(&self.cruncher_rewards, |address_index, amount| {
            CruncherRewardClaim {
                amount,
                cruncher: address_index,
                claimed: 0,
                _padding2: [0; 3],
            }
        });

        let data_providers =
            vec_to_fixed_array_pubkey(&self.data_provider_rewards, |wallet, amount| {
                ProviderRewardClaim {
                    amount,
                    wallet,
                    claimed: 0,
                    _padding: [0; 7],
                }
            });

        let compute_providers =
            vec_to_fixed_array_pubkey(&self.compute_provider_rewards, |wallet, amount| {
                ProviderRewardClaim {
                    amount,
                    wallet,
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

#[cfg(test)]
mod tests {
    use super::*;

    fn assert_sorted_desc_by_amount<K>(items: &[(K, u64)]) {
        for pair in items.windows(2) {
            assert!(
                pair[0].1 >= pair[1].1,
                "expected rewards sorted descending but found {} < {}",
                pair[0].1,
                pair[1].1
            );
        }
    }

    fn empty_checkpoint() -> EmissionCheckpoint {
        EmissionCheckpoint {
            crunch: Pubkey::default(),
            epoch: 0,
            crunchers: [crate::state::emission_checkpoint::CruncherReward {
                reward_pct: 0,
                cruncher_index: 0,
                _padding: [0; 4],
            }; MAX_CRUNCHERS_PER_CHECKPOINT],
            compute_providers: [crate::state::emission_checkpoint::ComputeProviderReward {
                reward_pct: 0,
                provider: Pubkey::default(),
            }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT],
            data_providers: [crate::state::emission_checkpoint::DataProviderReward {
                reward_pct: 0,
                provider: Pubkey::default(),
            }; MAX_PROVIDERS_PER_CHECKPOINT],
        }
    }

    #[test]
    fn calculate_epoch_rewards_empty_checkpoint_returns_zero() {
        let checkpoints = [empty_checkpoint(); MAX_CHECKPOINTS_PER_COORDINATOR];
        let crunch_configs = [CrunchFundConfig::default(); MAX_CRUNCHES_PER_COORDINATOR];

        let rewards =
            calculate_epoch_rewards(42, &checkpoints, &crunch_configs).expect("calculation ok");

        assert!(rewards.cruncher_rewards.is_empty());
        assert!(rewards.data_provider_rewards.is_empty());
        assert!(rewards.compute_provider_rewards.is_empty());
        assert_eq!(rewards.crunch_fund_used, 0);
        assert_eq!(rewards.data_provider_fund_used, 0);
        assert_eq!(rewards.compute_provider_fund_used, 0);
    }

    fn build_checkpoint(
        epoch: u64,
        crunch: Pubkey,
        crunchers: &[Pubkey; 2 * MAX_CRUNCHERS_PER_CHECKPOINT],
        include_mask: &[bool; 2 * MAX_CRUNCHERS_PER_CHECKPOINT],
    ) -> EmissionCheckpoint {
        let mut checkpoint = empty_checkpoint();
        checkpoint.epoch = epoch;
        checkpoint.crunch = crunch;
        let special_weights = [
            (2, FRAC_64_MULTIPLIER * 30 / 100),
            (3, FRAC_64_MULTIPLIER * 10 / 100),
        ];
        let mut weights = vec![(0usize, 0u64); MAX_CRUNCHERS_PER_CHECKPOINT];
        let mut idx = 0;
        let mut remaining_weight = FRAC_64_MULTIPLIER;
        // Assign special weights
        for (cruncher_index, weight) in special_weights {
            if include_mask[cruncher_index] {
                weights[idx] = (cruncher_index, weight);
                idx += 1;
                remaining_weight = remaining_weight.saturating_sub(weight);
            }
        }
        let normal_slots = MAX_CRUNCHERS_PER_CHECKPOINT - idx;
        let base_weight = if normal_slots > 0 {
            remaining_weight / normal_slots as u64
        } else {
            0
        };
        let mut remainder = if normal_slots > 0 {
            remaining_weight % normal_slots as u64
        } else {
            0
        };
        for (i, _cruncher) in crunchers.iter().enumerate() {
            if !include_mask[i] || weights.iter().any(|(idx, _)| *idx == i) {
                continue;
            }
            if idx >= MAX_CRUNCHERS_PER_CHECKPOINT {
                break;
            }
            let mut weight = base_weight;
            if remainder > 0 {
                weight += 1;
                remainder -= 1;
            }
            weights[idx] = (i, weight);
            idx += 1;
        }

        for (assign_idx, (cruncher_idx, weight)) in weights.iter().enumerate() {
            let cruncher_idx = *cruncher_idx;
            let weight = *weight;
            checkpoint.crunchers[assign_idx] = crate::state::emission_checkpoint::CruncherReward {
                reward_pct: weight,
                cruncher_index: cruncher_idx as u32,
                _padding: [0; 4],
            };
            if assign_idx < MAX_PROVIDERS_PER_CHECKPOINT {
                checkpoint.data_providers[assign_idx] =
                    crate::state::emission_checkpoint::DataProviderReward {
                        reward_pct: weight / 2,
                        provider: crunchers[cruncher_idx],
                    };
            }
            if assign_idx < MAX_PROVIDERS_PER_CHECKPOINT {
                checkpoint.compute_providers[assign_idx] =
                    crate::state::emission_checkpoint::ComputeProviderReward {
                        reward_pct: weight / 4,
                        provider: crunchers[cruncher_idx],
                    };
            }
        }
        checkpoint
    }

    fn setup_checkpoints_two_epochs_three_crunches(
        current_epoch: u64,
        crunchers: &[Pubkey; 2 * MAX_CRUNCHERS_PER_CHECKPOINT],
    ) -> (
        [EmissionCheckpoint; MAX_CHECKPOINTS_PER_COORDINATOR],
        [CrunchFundConfig; MAX_CRUNCHES_PER_COORDINATOR],
        [Pubkey; 3],
    ) {
        let crunches = [
            Pubkey::new_unique(),
            Pubkey::new_unique(),
            Pubkey::new_unique(),
        ];
        let mut checkpoints = [empty_checkpoint(); MAX_CHECKPOINTS_PER_COORDINATOR];
        let mut idx = 0;

        let mut include_always = [false; 2 * MAX_CRUNCHERS_PER_CHECKPOINT];
        for mask in include_always.iter_mut().take(MAX_CRUNCHERS_PER_CHECKPOINT) {
            *mask = true;
        }
        include_always[2] = true; // 30% cruncher
        include_always[3] = true; // 10% cruncher

        let mut include_partial = include_always;
        include_partial[3] = false; // remove fourth cruncher here

        for checkpoint_index in 0..10 {
            let crunch = crunches[checkpoint_index % crunches.len()];
            let mask = if checkpoint_index % 5 == 0 {
                &include_partial
            } else {
                &include_always
            };
            checkpoints[idx] = build_checkpoint(current_epoch, crunch, &crunchers, mask);
            idx += 1;
        }

        let mut configs = [CrunchFundConfig::default(); MAX_CRUNCHES_PER_COORDINATOR];
        for (i, crunch) in crunches.iter().enumerate() {
            configs[i] = CrunchFundConfig {
                cruncher_emission_amount: 1_000,
                dataprovider_emission_amount: 2_000,
                compute_provider_emission_amount: 3_000,
                crunch: *crunch,
            };
        }

        (checkpoints, configs, crunches)
    }

    #[test]
    fn setup_checkpoints_helper_creates_expected_layout() {
        let current_epoch = 5;
        let crunchers = std::array::from_fn(|_| Pubkey::new_unique());
        let (checkpoints, _, crunches) =
            setup_checkpoints_two_epochs_three_crunches(current_epoch, &crunchers);

        for i in 0..10 {
            let checkpoint = &checkpoints[i];
            assert_eq!(checkpoint.epoch, current_epoch);
            assert_eq!(checkpoint.crunch, crunches[i % crunches.len()]);
        }
        // ensure no additional checkpoints populated
        for checkpoint in checkpoints.iter().skip(10) {
            assert_eq!(checkpoint.epoch, 0);
            assert_eq!(checkpoint.crunch, Pubkey::default());
        }
    }

    #[test]
    fn test_checkpoints_rewards_with_checkpoints_outside_the_epoch() {
        let current_epoch = 42;
        let crunchers = std::array::from_fn(|_| Pubkey::new_unique());
        let (checkpoints, configs, _) =
            setup_checkpoints_two_epochs_three_crunches(current_epoch, &crunchers);

        let rewards = calculate_epoch_rewards(current_epoch - 10, &checkpoints, &configs)
            .expect("calculation ok");

        // Verify that rewards are calculated only from current epoch checkpoints
        assert!(rewards.cruncher_rewards.is_empty());
        assert!(rewards.data_provider_rewards.is_empty());
        assert!(rewards.compute_provider_rewards.is_empty());
    }

    #[test]
    fn test_checkpoints_rewards_with_multiple_crunches_and_participants() {
        let current_epoch = 100;
        let crunchers = std::array::from_fn(|_| Pubkey::new_unique());
        let (checkpoints, configs, _crunches) =
            setup_checkpoints_two_epochs_three_crunches(current_epoch, &crunchers);

        let rewards = calculate_epoch_rewards(current_epoch, &checkpoints, &configs);
        assert!(rewards.is_ok());
        let rewards = rewards.unwrap();

        // Verify that rewards are calculated correctly
        // There should be multiple crunchers, data providers, and compute providers
        assert!(!rewards.cruncher_rewards.is_empty());
        assert!(!rewards.data_provider_rewards.is_empty());
        assert!(!rewards.compute_provider_rewards.is_empty());

        // check that the know cruncher with most fraction is on the top with the expected reward
        assert_eq!(
            rewards.cruncher_rewards[0].1,
            configs[0].cruncher_emission_amount * 3 / 10
        );
        assert_eq!(rewards.cruncher_rewards[0].0, 2); // cruncher at index 2 has highest weight
                                                      // Verify that total fund used matches expected values
        let expected_crunch_fund: u64 = configs.iter().map(|c| c.cruncher_emission_amount).sum();
        let expected_data_fund: u64 = configs.iter().map(|c| c.dataprovider_emission_amount).sum();
        let expected_compute_fund: u64 = configs
            .iter()
            .map(|c| c.compute_provider_emission_amount)
            .sum();

        assert_eq!(rewards.crunch_fund_used, expected_crunch_fund);
        assert_eq!(rewards.data_provider_fund_used, expected_data_fund);
        assert_eq!(rewards.compute_provider_fund_used, expected_compute_fund);
    }

    #[test]
    fn rewards_are_sorted_across_crunches_by_amount() {
        let current_epoch = 77;
        let crunchers = std::array::from_fn(|_| Pubkey::new_unique());
        let (checkpoints, mut configs, _crunches) =
            setup_checkpoints_two_epochs_three_crunches(current_epoch, &crunchers);

        configs[0].cruncher_emission_amount = 150;
        configs[0].dataprovider_emission_amount = 150;
        configs[0].compute_provider_emission_amount = 150;

        configs[1].cruncher_emission_amount = 5_000;
        configs[1].dataprovider_emission_amount = 5_000;
        configs[1].compute_provider_emission_amount = 5_000;

        let rewards =
            calculate_epoch_rewards(current_epoch, &checkpoints, &configs).expect("calculation ok");

        assert!(rewards.cruncher_rewards.len() > 1);
        assert!(rewards.data_provider_rewards.len() > 1);
        assert!(rewards.compute_provider_rewards.len() > 1);

        assert_sorted_desc_by_amount(&rewards.cruncher_rewards);
        assert_sorted_desc_by_amount(&rewards.data_provider_rewards);
        assert_sorted_desc_by_amount(&rewards.compute_provider_rewards);

        let min_data_reward = rewards
            .data_provider_rewards
            .last()
            .map(|(_, amount)| *amount)
            .unwrap_or(0);
        let max_data_reward = rewards.data_provider_rewards[0].1;
        assert!(max_data_reward > min_data_reward);
    }
}
