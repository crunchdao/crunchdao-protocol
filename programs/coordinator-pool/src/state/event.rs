use {
    crate::constants::MAX_COORDINATORS,
    crate::errors::CoordinatorPoolError,
    crate::utils::types::frac64,
    crate::utils::types::{FRAC_64_MULTIPLIER, FRAC_64_MULTIPLIER_U128},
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
        // Validate coordinator_index bounds
        if coordinator_index >= MAX_COORDINATORS {
            return Err(error!(CoordinatorPoolError::InvalidCoordinatorIndex));
        }

        let reward_ratio = if is_coordinator {
            self.event_data[coordinator_index].self_reward_ratio
        } else {
            self.event_data[coordinator_index].other_reward_ratio
        };

        // Validate reward_ratio doesn't exceed 100%
        if reward_ratio > FRAC_64_MULTIPLIER {
            return Err(error!(CoordinatorPoolError::InvalidRewardRatio));
        }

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
    fn test_calculate_reward_basic_coordinator_and_delegator() {
        // Test basic reward calculation for coordinator
        // FRAC_64_MULTIPLIER = 1_000_000_000, so 1.0 = 1_000_000_000
        let amount = 1_000_000_000; // 1.0 in frac64
        let y = 500_000_000; // 0.5 in frac64
        let self_ratio = 500_000_000; // 0.5 in frac64
        let other_ratio = 500_000_000; // 0.25 in frac64

        let event = create_test_event(y, self_ratio, other_ratio);
        let reward = event.calculate_reward(amount, 0, true).unwrap();
        let reward_delegator = event.calculate_reward(amount, 0, false).unwrap();

        // Expected: (amount * ((y * self_ratio) / MULTIPLIER)) / MULTIPLIER
        // = (1.0 * ((0.5 * 0.5) / 1.0)) / 1.0 = 0.25
        assert_eq!(
            reward, 250_000_000,
            "Coordinator reward calculation incorrect"
        );
        assert_eq!(
            reward_delegator, 250_000_000,
            "Coordinator reward calculation incorrect"
        );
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

    #[test]
    fn test_calculate_reward_invalid_coordinator_index() {
        // BUG: No bounds checking on coordinator_index!
        // Currently panics, but should return an error
        let event = create_test_event(1_000_000_000, 500_000_000, 500_000_000);

        // Try to access coordinator at index MAX_COORDINATORS
        let result = event.calculate_reward(1_000_000_000, MAX_COORDINATORS, true);

        // SHOULD return an error for out-of-bounds index
        assert!(
            result.is_err(),
            "Out of bounds coordinator_index should return error, not panic"
        );
    }

    #[test]
    fn test_calculate_reward_boundary_coordinator_index() {
        // Test that the maximum valid index (MAX_COORDINATORS - 1) works
        let mut event = Event::default();
        event.y = 1_000_000_000; // 1.0
        event.event_data[MAX_COORDINATORS - 1].self_reward_ratio = 500_000_000; // 0.5

        let amount = 1_000_000_000; // 1.0

        // This should work without panic
        let result = event.calculate_reward(amount, MAX_COORDINATORS - 1, true);
        assert!(result.is_ok(), "Max valid coordinator index should work");

        let reward = result.unwrap();
        assert_eq!(
            reward, 500_000_000,
            "Reward calculation at boundary incorrect"
        );
    }

    #[test]
    fn test_calculate_reward_result_overflow() {
        // EDGE CASE: Calculation produces value > u64::MAX
        // Should return Err from try_into(), not panic
        // u64::MAX = 18_446_744_073_709_551_615

        // To cause overflow: we need total_reward (u128) > u64::MAX
        // total_reward = (amount * reward_rate_per_token) / MULTIPLIER
        // reward_rate_per_token = (y * ratio) / MULTIPLIER

        // Use max values that still fit in u64, with full ratio
        // amount = u64::MAX, y = u64::MAX, ratio = 1.0
        // This gives reward_rate_per_token = (u64::MAX * 1B) / 1B = u64::MAX
        // Then total_reward = (u64::MAX * u64::MAX) / 1B which overflows u64
        let max_amount = u64::MAX;
        let max_y = u64::MAX;
        let full_ratio = 1_000_000_000; // 1.0

        let event = create_test_event(max_y, full_ratio, full_ratio);

        // This should return an error (not panic) because result exceeds u64::MAX
        let result = event.calculate_reward(max_amount, 0, true);

        // Verify it returns an error
        assert!(
            result.is_err(),
            "Calculation exceeding u64::MAX should return error, not panic"
        );
    }

    #[test]
    fn test_calculate_reward_precision_loss_compound_small() {
        // EDGE CASE: Both y and reward_ratio are very small
        // The intermediate calculation (y * ratio) / MULTIPLIER rounds to zero
        // This causes the entire reward to be zero even with large amount
        let large_amount = 1_000_000_000_000_u64; // 1000 tokens (large amount)
        let tiny_y = 100; // 0.0000001 (very small)
        let tiny_ratio = 100; // 0.0000001 (very small)

        let event = create_test_event(tiny_y, tiny_ratio, tiny_ratio);
        let reward = event.calculate_reward(large_amount, 0, true).unwrap();

        // Expected: (100 * 100) / 1_000_000_000 = 10_000 / 1B = 0 (rounds to zero)
        // Then: (large_amount * 0) / MULTIPLIER = 0
        // This demonstrates precision loss with compound small values
        assert_eq!(
            reward, 0,
            "Compound small values cause precision loss to zero"
        );
    }

    #[test]
    fn test_calculate_reward_precision_threshold() {
        // Test the threshold where precision loss starts to matter
        // Minimum non-zero reward_rate_per_token is 1
        // This requires: (y * ratio) >= MULTIPLIER

        let amount = 1_000_000_000_000_u64; // 1000 tokens
        let y = 1_000_000_000; // 1.0
        let min_ratio = 1; // 0.000000001 (smallest non-zero)

        let event = create_test_event(y, min_ratio, min_ratio);
        let reward = event.calculate_reward(amount, 0, true).unwrap();

        // Expected calculation:
        // reward_rate_per_token = (1_000_000_000 * 1) / 1_000_000_000 = 1
        // total_reward = (1_000_000_000_000 * 1) / 1_000_000_000 = 1000
        assert_eq!(
            reward, 1000,
            "Minimum ratio with full y should produce small but non-zero reward"
        );
    }

    #[test]
    fn test_calculate_reward_ratio_exceeds_100_percent() {
        // BUG: No validation that reward_ratio <= MULTIPLIER (100%)!
        // Ratios > 100% can produce rewards exceeding the staked amount
        let amount = 1_000_000_000; // 1.0
        let y = 1_000_000_000; // 1.0
        let excessive_ratio = 2_000_000_000_u64; // 2.0 (200%)

        let event = create_test_event(y, excessive_ratio, excessive_ratio);
        let result = event.calculate_reward(amount, 0, true);

        // SHOULD return an error or cap the ratio, not allow excessive rewards
        // Currently this succeeds and produces 2x the amount as reward
        assert!(
            result.is_err(),
            "Reward ratio > 100% should be rejected or capped"
        );

        // Alternative acceptable behavior: cap the result to amount
        // let reward = result.unwrap();
        // assert!(reward <= amount, "Reward should never exceed amount");
    }
}
