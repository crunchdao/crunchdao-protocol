use {
    crate::{
        constants::MAX_CRUNCHES_PER_COORDINATOR,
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

/// Reward for a cruncher participant with their average fraction across checkpoints
#[derive(Clone, Copy, Default)]
struct ParticipantReward {
    pub address_index: u32,
    pub total_fraction: u64,   // Sum of reward fractions across checkpoints
    pub checkpoint_count: u64, // Number of checkpoints this participant appeared in
    pub crunch: Pubkey,        // Which crunch this participant belongs to
}

/// Reward for a provider (data/compute) with their average fraction across checkpoints
#[derive(Clone, Copy)]
struct ProviderParticipantReward {
    pub wallet: Pubkey,
    pub total_fraction: u64,   // Sum of reward fractions across checkpoints
    pub checkpoint_count: u64, // Number of checkpoints this participant appeared in
    pub crunch: Pubkey,        // Which crunch this participant belongs to
}

impl Default for ProviderParticipantReward {
    fn default() -> Self {
        Self {
            wallet: Pubkey::default(),
            total_fraction: 0,
            checkpoint_count: 0,
            crunch: Pubkey::default(),
        }
    }
}

/// Helper function to process rewards for a cruncher participant type
/// it will loop over all emissions, and accumulate total fractions and checkpoint counts
/// for each unique participant (address_index + crunch)
fn process_participant_rewards<E>(
    emissions: &[E],
    participants: &mut Vec<ParticipantReward>,
    crunch: Pubkey,
    extract_address_index_and_reward: impl Fn(&E) -> (u32, u64),
) -> Result<()> {
    for emission in emissions.iter() {
        let (address_index, reward) = extract_address_index_and_reward(emission);

        // Skip empty entries
        if address_index == 0 && reward == 0 {
            continue;
        }

        if let Some(existing) = participants
            .iter_mut()
            .find(|p| p.address_index == address_index && p.crunch == crunch)
        {
            existing.total_fraction = existing
                .total_fraction
                .checked_add(reward)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;
            existing.checkpoint_count += 1;
        } else {
            participants.push(ParticipantReward {
                address_index,
                total_fraction: reward,
                checkpoint_count: 1,
                crunch,
            });
        }
    }
    Ok(())
}

/// Helper function to process rewards for a provider participant type (data/compute providers)
/// it will loop over all emissions, and accumulate total fractions and checkpoint counts
/// for each unique provider (wallet + crunch)
fn process_provider_rewards<E>(
    emissions: &[E],
    providers: &mut Vec<ProviderParticipantReward>,
    crunch: Pubkey,
    extract_wallet_and_reward: impl Fn(&E) -> (Pubkey, u64),
) -> Result<()> {
    for emission in emissions.iter() {
        let (wallet, reward) = extract_wallet_and_reward(emission);

        // Skip empty entries
        if wallet == Pubkey::default() && reward == 0 {
            continue;
        }

        if let Some(existing) = providers
            .iter_mut()
            .find(|p| p.wallet == wallet && p.crunch == crunch)
        {
            existing.total_fraction = existing
                .total_fraction
                .checked_add(reward)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;
            existing.checkpoint_count += 1;
        } else {
            providers.push(ProviderParticipantReward {
                wallet,
                total_fraction: reward,
                checkpoint_count: 1,
                crunch,
            });
        }
    }
    Ok(())
}

/// Helper function to calculate final rewards from accumulated participant data
fn calculate_final_rewards(
    participants: &[ParticipantReward],
    crunch_fund_configs: &[CrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR],
    extract_fund_amount: impl Fn(&CrunchEmissionConfig) -> u64,
) -> Result<(Vec<(u32, u64)>, u64)> {
    let mut rewards = Vec::new();
    let mut total_fund_used = 0u64;

    for config in crunch_fund_configs.iter() {
        let mut crunch_participants: Vec<&ParticipantReward> = participants
            .iter()
            .filter(|p| p.crunch == config.crunch)
            .collect();

        if crunch_participants.is_empty() {
            continue;
        }

        let fund_amount = extract_fund_amount(config);
        if fund_amount == 0 {
            continue;
        }

        crunch_participants.sort_by(|a, b| avg_fraction(b).cmp(&avg_fraction(a)));

        let mut remaining = fund_amount;
        for (idx, participant) in crunch_participants.iter().enumerate() {
            let mut reward_amount = (u128::from(fund_amount)
                * u128::from(avg_fraction(participant))
                / u128::from(FRAC_64_MULTIPLIER))
            .try_into()
            .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

            // Guard against rounding leakage overrunning the per-crunch fund.
            if reward_amount > remaining {
                reward_amount = remaining;
            }
            if idx == crunch_participants.len() - 1 {
                reward_amount = remaining;
            }
            remaining = remaining
                .checked_sub(reward_amount)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;

            rewards.push((participant.address_index, reward_amount));
        }

        total_fund_used = total_fund_used
            .checked_add(fund_amount)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;
    }

    rewards.sort_by(|a, b| b.1.cmp(&a.1));

    Ok((rewards, total_fund_used))
}

fn avg_fraction(participant: &ParticipantReward) -> u64 {
    if participant.checkpoint_count > 0 {
        participant.total_fraction / participant.checkpoint_count
    } else {
        0
    }
}

fn avg_fraction_provider(provider: &ProviderParticipantReward) -> u64 {
    if provider.checkpoint_count > 0 {
        provider.total_fraction / provider.checkpoint_count
    } else {
        0
    }
}

/// Helper function to calculate final rewards from accumulated provider data
fn calculate_final_provider_rewards(
    providers: &[ProviderParticipantReward],
    crunch_fund_configs: &[CrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR],
    extract_fund_amount: impl Fn(&CrunchEmissionConfig) -> u64,
) -> Result<(Vec<(Pubkey, u64)>, u64)> {
    let mut rewards = Vec::new();
    let mut total_fund_used = 0u64;

    for config in crunch_fund_configs.iter() {
        let mut crunch_providers: Vec<&ProviderParticipantReward> = providers
            .iter()
            .filter(|p| p.crunch == config.crunch)
            .collect();

        if crunch_providers.is_empty() {
            continue;
        }

        let fund_amount = extract_fund_amount(config);
        if fund_amount == 0 {
            continue;
        }

        crunch_providers.sort_by(|a, b| avg_fraction_provider(b).cmp(&avg_fraction_provider(a)));

        let mut remaining = fund_amount;
        for (idx, provider) in crunch_providers.iter().enumerate() {
            let mut reward_amount = (u128::from(fund_amount)
                * u128::from(avg_fraction_provider(provider))
                / u128::from(FRAC_64_MULTIPLIER))
            .try_into()
            .map_err(|_| CoordinatorPoolError::GenericOverflow)?;

            // Guard against rounding leakage overrunning the per-crunch fund.
            if reward_amount > remaining {
                reward_amount = remaining;
            }
            if idx == crunch_providers.len() - 1 {
                reward_amount = remaining;
            }
            remaining = remaining
                .checked_sub(reward_amount)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;

            rewards.push((provider.wallet, reward_amount));
        }

        total_fund_used = total_fund_used
            .checked_add(fund_amount)
            .ok_or(CoordinatorPoolError::GenericOverflow)?;
    }

    rewards.sort_by(|a, b| b.1.cmp(&a.1));

    Ok((rewards, total_fund_used))
}

/// Group participants per crunch, sort each group by average fraction, trim
/// each group to `limit`, and flatten back (max len = `limit *
/// MAX_CRUNCHES_PER_COORDINATOR`) so downstream fixed-size reward arrays stay within bounds.
fn sort_and_trim_participants(participants: &mut Vec<ParticipantReward>, limit: usize) {
    use std::collections::HashMap;

    let mut grouped: HashMap<Pubkey, Vec<ParticipantReward>> = HashMap::new();
    for participant in participants.drain(..) {
        grouped
            .entry(participant.crunch)
            .or_default()
            .push(participant);
    }

    let mut trimmed = Vec::new();
    for (_crunch, mut list) in grouped {
        list.sort_by(|a, b| avg_fraction(b).cmp(&avg_fraction(a)));
        if list.len() > limit {
            list.truncate(limit);
        }
        trimmed.extend(list);
    }

    *participants = trimmed;
}

/// Group providers per crunch, sort each group by average fraction, trim
/// each group to `limit`, and flatten back.
fn sort_and_trim_providers(providers: &mut Vec<ProviderParticipantReward>, limit: usize) {
    use std::collections::HashMap;

    let mut grouped: HashMap<Pubkey, Vec<ProviderParticipantReward>> = HashMap::new();
    for provider in providers.drain(..) {
        grouped.entry(provider.crunch).or_default().push(provider);
    }

    let mut trimmed = Vec::new();
    for (_crunch, mut list) in grouped {
        list.sort_by(|a, b| avg_fraction_provider(b).cmp(&avg_fraction_provider(a)));
        if list.len() > limit {
            list.truncate(limit);
        }
        trimmed.extend(list);
    }

    *providers = trimmed;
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
    let mut crunchers: Vec<ParticipantReward> = Vec::new();
    let mut data_providers: Vec<ProviderParticipantReward> = Vec::new();
    let mut compute_providers: Vec<ProviderParticipantReward> = Vec::new();

    for checkpoint in checkpoints.iter().filter(|c| c.epoch == epoch) {
        let crunch = checkpoint.crunch;

        process_participant_rewards(&checkpoint.crunchers, &mut crunchers, crunch, |e| {
            (e.cruncher_index, e.reward)
        })?;

        process_provider_rewards(
            &checkpoint.data_providers,
            &mut data_providers,
            crunch,
            |e| (e.data_provider, e.reward),
        )?;

        process_provider_rewards(
            &checkpoint.compute_providers,
            &mut compute_providers,
            crunch,
            |e| (e.compute_provider, e.reward),
        )?;
    }

    sort_and_trim_participants(&mut crunchers, MAX_CRUNCHERS_PER_CHECKPOINT);
    sort_and_trim_providers(&mut data_providers, MAX_DATA_PROVIDERS_PER_CHECKPOINT);
    sort_and_trim_providers(&mut compute_providers, MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT);

    let (cruncher_rewards, crunch_fund_used) =
        calculate_final_rewards(&crunchers, crunch_fund_configs, |c| {
            c.cruncher_emission_amount
        })?;

    let (data_provider_rewards, data_provider_fund_used) =
        calculate_final_provider_rewards(&data_providers, crunch_fund_configs, |c| {
            c.dataprovider_emission_amount
        })?;

    let (compute_provider_rewards, compute_provider_fund_used) =
        calculate_final_provider_rewards(&compute_providers, crunch_fund_configs, |c| {
            c.compute_provider_emission_amount
        })?;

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
            CruncherReward {
                amount,
                cruncher: address_index,
                claimed: 0,
                _padding2: [0; 3],
            }
        });

        let data_providers =
            vec_to_fixed_array_pubkey(&self.data_provider_rewards, |wallet, amount| {
                ProviderReward {
                    amount,
                    wallet,
                    claimed: 0,
                    _padding: [0; 7],
                }
            });

        let compute_providers =
            vec_to_fixed_array_pubkey(&self.compute_provider_rewards, |wallet, amount| {
                ProviderReward {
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
            crunchers: [crate::state::emission_checkpoint::CruncherEmission {
                reward: 0,
                cruncher_index: 0,
                _padding: [0; 4],
            }; MAX_CRUNCHERS_PER_CHECKPOINT],
            compute_providers: [crate::state::emission_checkpoint::ComputeProviderEmission {
                reward: 0,
                compute_provider: Pubkey::default(), // Changed to Pubkey
            }; MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT],
            data_providers: [crate::state::emission_checkpoint::DataProviderEmission {
                reward: 0,
                data_provider: Pubkey::default(), // Changed to Pubkey
            }; MAX_DATA_PROVIDERS_PER_CHECKPOINT],
        }
    }

    #[test]
    fn calculate_epoch_rewards_empty_checkpoint_returns_zero() {
        let checkpoints = [empty_checkpoint(); MAX_CHECKPOINTS_PER_COORDINATOR];
        let crunch_configs = [CrunchEmissionConfig::default(); MAX_CRUNCHES_PER_COORDINATOR];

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
            checkpoint.crunchers[assign_idx] =
                crate::state::emission_checkpoint::CruncherEmission {
                    reward: weight,
                    cruncher_index: cruncher_idx as u32,
                    _padding: [0; 4],
                };
            if assign_idx < MAX_DATA_PROVIDERS_PER_CHECKPOINT {
                checkpoint.data_providers[assign_idx] =
                    crate::state::emission_checkpoint::DataProviderEmission {
                        reward: weight / 2,
                        data_provider: crunchers[cruncher_idx], // Use Pubkey from array
                    };
            }
            if assign_idx < MAX_COMPUTE_PROVIDERS_PER_CHECKPOINT {
                checkpoint.compute_providers[assign_idx] =
                    crate::state::emission_checkpoint::ComputeProviderEmission {
                        reward: weight / 4,
                        compute_provider: crunchers[cruncher_idx], // Use Pubkey from array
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
        [CrunchEmissionConfig; MAX_CRUNCHES_PER_COORDINATOR],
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

        let mut configs = [CrunchEmissionConfig::default(); MAX_CRUNCHES_PER_COORDINATOR];
        for (i, crunch) in crunches.iter().enumerate() {
            configs[i] = CrunchEmissionConfig {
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
