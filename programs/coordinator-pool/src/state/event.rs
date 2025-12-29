use {
    crate::{
        constants::{
            MAX_COMPUTE_PROVIDERS_PER_EVENT, MAX_COORDINATORS, MAX_CRUNCHERS_PER_EVENT,
            MAX_DATA_PROVIDERS_PER_EVENT,
        },
        utils::types::{frac64, FRAC_64_MULTIPLIER_U128},
    },
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    std::fmt::Debug,
};

pub trait ClaimTarget {
    fn claim_from_event(&self, event: &mut Event, coordinator_index: usize) -> u64;
}

// Implement for cruncher claims
pub struct CruncherClaimTarget {
    pub cruncher_index: u32,
}

impl ClaimTarget for CruncherClaimTarget {
    fn claim_from_event(&self, event: &mut Event, coordinator_index: usize) -> u64 {
        event.claim_by_cruncher(coordinator_index, self.cruncher_index)
    }
}

// Implement for provider claims
pub struct ProviderClaimTarget {
    pub wallet: Pubkey,
}

impl ClaimTarget for ProviderClaimTarget {
    fn claim_from_event(&self, event: &mut Event, coordinator_index: usize) -> u64 {
        event.claim_by_provider(coordinator_index, self.wallet)
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct Event {
    pub epoch: u64,
    // storing historical values of total_emission
    pub total_emission: frac64,
    pub extra_space: [frac64; 7],
    pub event_data: [CoordinatorEventData; MAX_COORDINATORS],
}

impl Default for Event {
    fn default() -> Self {
        unsafe { std::mem::zeroed() }
    }
}

impl Event {
    pub fn calculate_reward(
        &self,
        amount: frac64,
        coordinator_index: usize,
        is_coordinator: bool,
    ) -> Result<frac64> {
        let reward_ratio = if is_coordinator {
            self.event_data[coordinator_index].self_reward_ratio
        } else {
            self.event_data[coordinator_index].other_reward_ratio
        };
        msg!(
            "calculate_reward: amount={}, y={}, reward_ratio={}, is_coordinator={}, coordinator_index={}",
            amount,
            self.total_emission,
            reward_ratio,
            is_coordinator,
            coordinator_index
        );
        let reward_rate_per_token =
            (u128::from(self.total_emission) * u128::from(reward_ratio)) / FRAC_64_MULTIPLIER_U128;
        let total_reward = (u128::from(amount) * reward_rate_per_token) / FRAC_64_MULTIPLIER_U128;

        msg!("total_reward in frac64 ={}", total_reward);
        Ok(total_reward.try_into()?)
    }

    pub fn claim_by_cruncher(&mut self, coordinator_index: usize, cruncher_index: u32) -> u64 {
        let reward_for_this_cruncher_maybe = self.event_data[coordinator_index]
            .crunch_rewards
            .crunchers
            .iter_mut()
            .find(|reward| reward.cruncher == cruncher_index);

        let reward = match reward_for_this_cruncher_maybe {
            Some(reward_for_this_cruncher) => {
                if reward_for_this_cruncher.claimed != 0 {
                    return 0;
                }
                reward_for_this_cruncher.claimed = 1;
                reward_for_this_cruncher.amount
            }
            None => 0,
        };
        reward
    }

    pub fn claim_by_provider(&mut self, coordinator_index: usize, provider_wallet: Pubkey) -> u64 {
        let reward_for_this_data_provider_maybe = self.event_data[coordinator_index]
            .crunch_rewards
            .data_providers
            .iter_mut()
            .find(|reward| reward.wallet == provider_wallet);

        let data_provider_reward = match reward_for_this_data_provider_maybe {
            Some(reward_for_this_data_provider) => {
                if reward_for_this_data_provider.claimed != 0 {
                    return 0;
                }
                reward_for_this_data_provider.claimed = 1;
                reward_for_this_data_provider.amount
            }
            None => 0,
        };

        let reward_for_this_compute_provider_maybe = self.event_data[coordinator_index]
            .crunch_rewards
            .compute_providers
            .iter_mut()
            .find(|reward| reward.wallet == provider_wallet);

        let compute_provider = match reward_for_this_compute_provider_maybe {
            Some(reward_for_this_compute_provider) => {
                if reward_for_this_compute_provider.claimed != 0 {
                    return 0;
                }
                reward_for_this_compute_provider.claimed = 1;
                reward_for_this_compute_provider.amount
            }
            None => 0,
        };

        data_provider_reward + compute_provider
    }
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, Default, PartialEq, Eq,
)]
#[repr(C)]
pub struct ProviderRewardClaim {
    pub amount: u64,
    pub wallet: Pubkey, // Changed from u32 to Pubkey (32 bytes)
    pub claimed: u8,
    pub _padding: [u8; 7], // Increased padding to maintain alignment
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, Default, PartialEq, Eq,
)]
#[repr(C)]
pub struct CruncherRewardClaim {
    pub amount: u64,
    pub cruncher: u32,
    pub claimed: u8,
    pub _padding2: [u8; 3],
}

#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct CrunchRewards {
    pub crunchers: [CruncherRewardClaim; MAX_CRUNCHERS_PER_EVENT],
    pub data_providers: [ProviderRewardClaim; MAX_DATA_PROVIDERS_PER_EVENT],
    pub compute_providers: [ProviderRewardClaim; MAX_COMPUTE_PROVIDERS_PER_EVENT],
}

impl Default for CrunchRewards {
    fn default() -> Self {
        unsafe { std::mem::zeroed() }
    }
}

impl CrunchRewards {
    /// Calculate the total amount of tokens allocated across all crunchers, data providers, and compute providers
    pub fn total_expenditure(&self) -> u64 {
        let crunchers_total: u64 = self.crunchers.iter().map(|claim| claim.amount).sum();

        let data_providers_total: u64 = self.data_providers.iter().map(|claim| claim.amount).sum();

        let compute_providers_total: u64 = self
            .compute_providers
            .iter()
            .map(|claim| claim.amount)
            .sum();

        crunchers_total
            .saturating_add(data_providers_total)
            .saturating_add(compute_providers_total)
    }
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, Default, PartialEq, Eq,
)]
#[repr(C)]
pub struct CoordinatorEventData {
    pub self_reward_ratio: frac64,
    pub other_reward_ratio: frac64,
    pub crunch_rewards: CrunchRewards,
}

impl CoordinatorEventData {
    /// Get the total crunch emissions expenditure for this coordinator
    pub fn total_crunch_expenditure(&self) -> u64 {
        self.crunch_rewards.total_expenditure()
    }
}
