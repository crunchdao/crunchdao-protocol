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
        let reward = u128::from(amount)
            .checked_mul(u128::from(reward_ratio))
            .ok_or(ProgramError::InvalidArgument)?
            / FRAC_64_MULTIPLIER_U128;
        Ok(reward.try_into()?)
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::utils::types::FRAC_64_MULTIPLIER;

    #[test]
    fn reward_scales_with_amount() {
        let mut event = Event::default();
        event.event_data[0] = CoordinatorEventData {
            self_reward_ratio: FRAC_64_MULTIPLIER / 5, // 20% per token
            other_reward_ratio: FRAC_64_MULTIPLIER / 10, // 10% per token
        };

        let amount = 1_000;
        let reward = event.calculate_reward(amount, 0, false).unwrap();
        assert_eq!(
            reward,
            (u128::from(amount) * u128::from(FRAC_64_MULTIPLIER / 10)
                / u128::from(FRAC_64_MULTIPLIER)) as u64
        );
    }
}
