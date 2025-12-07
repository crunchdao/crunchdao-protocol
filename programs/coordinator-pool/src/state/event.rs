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

#[cfg(test)]
mod tests {
    use super::*;

    /// Helper to create a test event with specific values
    fn create_test_event(y: frac64, self_ratio: frac64, other_ratio: frac64) -> Event {
        let mut event = Event::default();
        event.y = y;
        event.event_data[0].self_reward_ratio = self_ratio;
        event.event_data[0].other_reward_ratio = other_ratio;
        event
    }

    #[test]
    fn test_calculate_reward_basic_coordinator() {
        // Test basic reward calculation for coordinator
        // FRAC_64_MULTIPLIER = 1_000_000_000, so 1.0 = 1_000_000_000
        let amount = 1_000_000_000; // 1.0 in frac64
        let y = 500_000_000; // 0.5 in frac64
        let self_ratio = 500_000_000; // 0.5 in frac64

        let event = create_test_event(y, self_ratio, 0);
        let reward = event.calculate_reward(amount, 0, true).unwrap();

        // Expected: (amount * ((y * self_ratio) / MULTIPLIER)) / MULTIPLIER
        // = (1.0 * ((0.5 * 0.5) / 1.0)) / 1.0 = 0.25
        let expected = 250_000_000; // 0.25 in frac64
        assert_eq!(reward, expected, "Coordinator reward calculation incorrect");
    }

    #[test]
    fn test_calculate_reward_basic_delegator() {
        // Test basic reward calculation for delegator (other_reward_ratio)
        let amount = 2_000_000_000; // 2.0 in frac64
        let y = 300_000_000; // 0.3 in frac64
        let other_ratio = 400_000_000; // 0.4 in frac64

        let event = create_test_event(y, 0, other_ratio);
        let reward = event.calculate_reward(amount, 0, false).unwrap();

        // Expected: (2.0 * ((0.3 * 0.4) / 1.0)) / 1.0 = 2.0 * 0.12 = 0.24
        let expected = 240_000_000; // 0.24 in frac64
        assert_eq!(reward, expected, "Delegator reward calculation incorrect");
    }

    #[test]
    fn test_calculate_reward_zero_amount() {
        // Test with zero amount - should return zero reward
        let event = create_test_event(1_000_000_000, 500_000_000, 500_000_000);
        let reward = event.calculate_reward(0, 0, true).unwrap();
        assert_eq!(reward, 0, "Zero amount should yield zero reward");
    }

    #[test]
    fn test_calculate_reward_zero_ratio() {
        // Test with zero reward ratio - should return zero reward
        let event = create_test_event(1_000_000_000, 0, 0);
        let reward = event.calculate_reward(1_000_000_000, 0, true).unwrap();
        assert_eq!(reward, 0, "Zero ratio should yield zero reward");
    }

    #[test]
    fn test_calculate_reward_zero_y() {
        // Test with zero y value - should return zero reward
        let event = create_test_event(0, 500_000_000, 500_000_000);
        let reward = event.calculate_reward(1_000_000_000, 0, true).unwrap();
        assert_eq!(reward, 0, "Zero y should yield zero reward");
    }

    #[test]
    fn test_calculate_reward_overflow_protection() {
        // Test with large values to ensure u128 intermediate calculations work correctly
        // Using values that produce intermediate u128 results but final frac64 result
        let large_amount = 10_000_000_000_000_u64; // 10,000 tokens
        let large_y = 1_000_000_000_000_u64; // 1,000 tokens
        let max_ratio = 1_000_000_000; // 1.0 (100%)

        let event = create_test_event(large_y, max_ratio, max_ratio);

        // This should not panic - u128 intermediate calculations prevent overflow
        let result = event.calculate_reward(large_amount, 0, true);
        assert!(
            result.is_ok(),
            "Should handle large values without overflow in u128 calculations"
        );

        // Expected: (10000 * ((1000 * 1.0) / 1.0)) / 1.0 = 10000 * 1000 = 10,000,000 tokens
        let reward = result.unwrap();
        let expected = 10_000_000_000_000_000_u64; // 10,000,000 tokens
        assert_eq!(reward, expected, "Large value calculation incorrect");
    }

    #[test]
    fn test_calculate_reward_precision_small_values() {
        // Test precision with very small values
        let amount = 1; // Smallest possible amount (0.000000001 in actual value)
        let y = 1_000_000_000; // 1.0 in frac64
        let self_ratio = 1_000_000_000; // 1.0 in frac64

        let event = create_test_event(y, self_ratio, 0);
        let reward = event.calculate_reward(amount, 0, true).unwrap();

        // Expected: (1 * ((1_000_000_000 * 1_000_000_000) / 1_000_000_000)) / 1_000_000_000
        //         = (1 * 1_000_000_000) / 1_000_000_000 = 1
        // With such a small amount, we expect either 0 or 1 depending on rounding
        assert!(reward <= 1, "Very small amounts should round to 0 or 1");
    }

    #[test]
    fn test_calculate_reward_precision_rounding() {
        // Test rounding behavior with values that don't divide evenly
        let amount = 1_500_000_000; // 1.5 in frac64
        let y = 333_333_333; // ~0.333 in frac64
        let self_ratio = 666_666_666; // ~0.667 in frac64

        let event = create_test_event(y, self_ratio, 0);
        let reward = event.calculate_reward(amount, 0, true).unwrap();

        // Result should be deterministic despite rounding
        // Expected: (1.5 * ((0.333 * 0.667) / 1.0)) / 1.0 ≈ 0.333
        assert!(reward > 0, "Should produce non-zero reward");
        assert!(
            reward < amount,
            "Reward should be less than amount with ratios < 1.0"
        );
    }

    #[test]
    fn test_calculate_reward_different_coordinators() {
        // Test that different coordinators can have different ratios
        let mut event = Event::default();
        event.y = 1_000_000_000; // 1.0

        // Coordinator 0: high self ratio
        event.event_data[0].self_reward_ratio = 800_000_000; // 0.8

        // Coordinator 1: low self ratio
        event.event_data[1].self_reward_ratio = 200_000_000; // 0.2

        let amount = 1_000_000_000; // 1.0

        let reward0 = event.calculate_reward(amount, 0, true).unwrap();
        let reward1 = event.calculate_reward(amount, 1, true).unwrap();

        // Coordinator 0 should get 4x the reward of coordinator 1
        assert!(
            reward0 > reward1,
            "Different coordinators should get different rewards"
        );
        assert_eq!(reward0, 800_000_000, "Coordinator 0 reward incorrect");
        assert_eq!(reward1, 200_000_000, "Coordinator 1 reward incorrect");
    }
}
