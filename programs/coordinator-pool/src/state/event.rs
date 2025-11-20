use {
    crate::constants::MAX_COORDINATORS,
    crate::utils::types::frac64,
    crate::utils::types::FRAC_64_MULTIPLIER_U128,
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    std::fmt::Debug,
};

#[derive(AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, PartialEq, Eq)]
#[repr(C)]
pub struct Event {
    pub epoch: u64,
    // storing historical values of y
    pub y: frac64,
    pub extra_space: [frac64; 7],
    pub event_data: [CoordinatorEventData; MAX_COORDINATORS],
}

impl Default for Event {
    fn default() -> Self {
        Self {
            epoch: 0,
            y: 0,
            extra_space: [0; 7],
            event_data: [CoordinatorEventData::default(); MAX_COORDINATORS],
        }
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
            self.y,
            reward_ratio,
            is_coordinator,
            coordinator_index
        );
        let reward_rate_per_token =
            (u128::from(self.y) * u128::from(reward_ratio)) / FRAC_64_MULTIPLIER_U128;
        let total_reward = (u128::from(amount) * reward_rate_per_token) / FRAC_64_MULTIPLIER_U128;

        msg!("total_reward in frac64 ={}", total_reward);
        Ok(total_reward.try_into()?)
    }
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Debug, Clone, Copy, Zeroable, Pod, Default, PartialEq, Eq,
)]
#[repr(C)]
pub struct CoordinatorEventData {
    pub self_reward_ratio: frac64,
    pub other_reward_ratio: frac64,
}
