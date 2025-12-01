use super::CoordinatorPoolData;
#[cfg(test)]
use super::DelegationState;

use {
    crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        errors::CoordinatorPoolError,
        state::event::{CoordinatorEventData, Event},
        utils::{types::frac64, utils::ratio_scaled},
    },
    anchor_lang::prelude::*,
    staking::{
        constants::{STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
        ID as STAKING_PROGRAM_ID,
    },
    std::convert::TryInto,
};

#[allow(dead_code)]
pub struct RewardRatios {
    pub self_reward_ratio: frac64,
    pub other_reward_ratio: frac64,
}

impl CoordinatorPoolData {
    // Allow 2 MB of data
    pub const LEN: usize = 1 * 1024 * 1024;

    pub fn derive_coordinator_accounts(coordinator: &Pubkey) -> (Pubkey, Pubkey) {
        let (stake_account, _) = Pubkey::find_program_address(
            &[STAKING_ACCOUNT_SEED.as_bytes(), coordinator.as_ref()],
            &STAKING_PROGRAM_ID,
        );
        let positions_account =
            Pubkey::create_with_seed(&coordinator, STAKING_POSITIONS_SEED, &STAKING_PROGRAM_ID)
                .unwrap();

        (stake_account, positions_account)
    }

    pub fn get_event_mut(&mut self, index: usize) -> &mut Event {
        // unwrap is safe because index is always in bounds
        self.events.get_mut(index % MAX_EVENTS).unwrap()
    }

    pub fn get_event(&self, index: usize) -> &Event {
        // unwrap is safe because index is always in bounds
        self.events.get(index % MAX_EVENTS).unwrap()
    }

    pub fn get_coordinator_index(&self, coordinator: &Pubkey) -> Result<usize> {
        if *coordinator == Pubkey::default() {
            return err!(CoordinatorPoolError::InvalidCoordinator);
        }

        for i in 0..MAX_COORDINATORS {
            if self.coordinators[i] == *coordinator {
                return Ok(i);
            }
        }
        err!(CoordinatorPoolError::CoordinatorNotFound)
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        epoch_from: u64,
        epoch_to: u64,
        coordinator_index: usize,
        self_reward_ratio: frac64,
        other_reward_ratio: frac64,
        //this is not the yield rate but the total emission for the epoch
        //so should be renamed to epoch_emission
        y: frac64,
    ) -> Result<()> {
        for epoch in epoch_from..epoch_to {
            let event_index = (self.num_events + epoch - self.last_updated_epoch).try_into()?;
            let event = self.get_event_mut(event_index);
            event.event_data[coordinator_index] = CoordinatorEventData {
                self_reward_ratio: self_reward_ratio,
                other_reward_ratio: other_reward_ratio,
            };
            event.epoch = epoch;
            event.y = y;
        }
        Ok(())
    }

    pub fn assert_up_to_date(&self, current_epoch: u64) -> Result<()> {
        require_eq!(
            self.last_updated_epoch,
            current_epoch,
            CoordinatorPoolError::OutdatedCoordinatorAccounting
        );
        Ok(())
    }

    /// Calculate the global reward ratio for self-delegated tokens
    ///
    /// Returns the reward rate per token for self-delegated tokens, scaled by FRAC_64_MULTIPLIER.
    /// This represents how much reward each self-delegated token earns from the epoch emission.
    pub fn calculate_global_self_ratio(
        coordinator_self_delegation: u64,
        total_coordinator_delegation: u64,
        total_stake_of_epoch: u64,
    ) -> u64 {
        if coordinator_self_delegation == 0 {
            return 0;
        }

        // Fraction of global stake this coordinator has
        let coordinator_ratio = ratio_scaled(total_coordinator_delegation, total_stake_of_epoch);

        // Split of the coordinator's stake that is self-delegated
        let self_ratio = ratio_scaled(coordinator_self_delegation, total_coordinator_delegation);

        // Global rate calculates the emission per token for self-delegated tokens
        // Formula: (coordinator_ratio * self_ratio) / coordinator_self_delegation
        // coordinator_ratio and self_ratio are both scaled by FRAC_64_MULTIPLIER
        ((coordinator_ratio as u128 * self_ratio as u128) / (coordinator_self_delegation as u128))
            as u64
    }

    /// Calculate the global reward ratio for other-delegated tokens
    ///
    /// Returns the reward rate per token for other-delegated tokens, scaled by FRAC_64_MULTIPLIER.
    /// This represents how much reward each other-delegated token earns from the epoch emission.
    pub fn calculate_global_other_ratio(
        coordinator_other_delegation: u64,
        total_coordinator_delegation: u64,
        total_stake_of_epoch: u64,
    ) -> u64 {
        if coordinator_other_delegation == 0 {
            return 0;
        }

        // Fraction of global stake this coordinator has
        let coordinator_ratio = ratio_scaled(total_coordinator_delegation, total_stake_of_epoch);

        // Split of the coordinator's stake that is other-delegated
        let other_ratio = ratio_scaled(coordinator_other_delegation, total_coordinator_delegation);

        msg!(
            "calculate_global_other_ratio: coordinator_other_delegation={}, total_coordinator_delegation={}, total_stake_of_epoch={}, coordinator_ratio={}, other_ratio={}",
            coordinator_other_delegation,
            total_coordinator_delegation,
            total_stake_of_epoch,
            coordinator_ratio,
            other_ratio
        );
        // Global rate calculates the emission per token for other-delegated tokens
        // Formula: (coordinator_ratio * other_ratio) / coordinator_other_delegation
        // coordinator_ratio and other_ratio are both scaled by FRAC_64_MULTIPLIER
        ((coordinator_ratio as u128 * other_ratio as u128) / (coordinator_other_delegation as u128))
            as u64
    }
}

#[cfg(test)]
pub mod tests {
    use std::collections::HashMap;

    use {
        super::*,
        crate::utils::types::FRAC_64_MULTIPLIER,
        staking::state::staking_positions::TargetWithParameters,
        staking::state::staking_positions_dynamic::{DynamicPositionArrayAccount, Position},
    };

    pub struct TestStakingState {
        pub stake_positions: HashMap<Pubkey, DynamicPositionArrayAccount>,
        pub stake_positions_indices: HashMap<Pubkey, u16>,
    }

    impl<'a> TestStakingState {
        pub fn new() -> Self {
            Self {
                stake_positions: HashMap::new(),
                stake_positions_indices: HashMap::new(),
            }
        }

        pub fn create_stake_account(&mut self, pubkey: Pubkey) {
            let stake_positions_account = DynamicPositionArrayAccount::default();
            self.stake_positions.insert(pubkey, stake_positions_account);
            self.stake_positions_indices.insert(pubkey, 0);
        }

        pub fn get_positions_mut(
            &mut self,
            pubkey: &Pubkey,
        ) -> Option<&mut DynamicPositionArrayAccount> {
            self.stake_positions.get_mut(pubkey)
        }

        pub fn add_stake_position(
            &mut self,
            pool_data: &mut CoordinatorPoolData,
            coordinator: &Pubkey,
            stake_account: &Pubkey,
            amount: u64,
            current_epoch: u64,
        ) -> Result<()> {
            // Add delegation to pool data
            pool_data.add_delegation(coordinator, stake_account, amount)?;

            // Get or create staking positions account
            if !self.stake_positions.contains_key(stake_account) {
                self.create_stake_account(*stake_account);
            }

            // Add position to staking account
            let index_to_write = *self.stake_positions_indices.get(stake_account).unwrap();
            if let Some(positions) = self.get_positions_mut(stake_account) {
                {
                    let mut positions_dynamic_array = positions.to_dynamic_position_array();

                    let position = Position {
                        activation_epoch: current_epoch + 1,
                        amount,
                        target_with_parameters: TargetWithParameters::CoordinatorPool {
                            coordinator: *coordinator,
                        },
                        unlocking_start: None,
                    };

                    positions_dynamic_array.write_position(index_to_write as usize, &position)?;
                }

                let index = self.stake_positions_indices.get_mut(stake_account).unwrap();
                *index = index
                    .checked_add(1)
                    .ok_or_else(|| error!(CoordinatorPoolError::GenericOverflow))?;
            }

            Ok(())
        }
    }

    #[test]
    #[allow(deprecated)]
    fn test_circular_events() {
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        pool_data.get_event_mut(1).epoch = 123;
        assert_eq!(pool_data.get_event(1 + MAX_EVENTS).epoch, 123);
        assert_eq!(pool_data.get_event(2 + MAX_EVENTS).epoch, 0);
        assert_eq!(pool_data.get_event(1 + 2 * MAX_EVENTS).epoch, 123);
    }

    #[test]
    fn test_min_activation_on_undelegate() {
        // Tests minimum self-delegation requirement for coordinators
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        let coordinator_key = Pubkey::new_unique();
        let (coordinator_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_key);
        let idx = 0;
        pool_data.coordinators[idx] = coordinator_key;
        const MIN_COORDINATOR_ACTIVATION: u64 = 100_000;
        // Test 1: without active crunch - can go below min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                950_000,
                MIN_COORDINATOR_ACTIVATION,
                false,
            )
            .is_ok(),);

        // Test 2: Above min with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 1_000_000,
            delta_delegation: 0,
        };

        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    900_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 3: Above min with active crunch - can go to exactly min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                900_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());

        // Test 4: Only delta_delegation (pending) with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 0,
            delta_delegation: 500_000,
        };
        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    400_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 5: Only delta_delegation with active crunch - can go to exactly min
        pool_data.self_del_state[idx].delta_delegation = 500_000;
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                400_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());
        assert_eq!(pool_data.self_del_state[idx].delta_delegation, 100_000);

        // Test 6: Mixed total + delta with active crunch - cannot go below min
        pool_data.self_del_state[idx] = DelegationState {
            total_delegation: 300_000,
            delta_delegation: 200_000, // Total: 500k
        };
        assert_eq!(
            pool_data
                .remove_delegation(
                    &coordinator_key,
                    &coordinator_stake_account,
                    400_001,
                    MIN_COORDINATOR_ACTIVATION,
                    true
                )
                .unwrap_err(),
            CoordinatorPoolError::CoordinatorMinActivationAmountViolation.into()
        );

        // Test 7: Mixed total + delta with active crunch - can go to exactly min
        assert!(pool_data
            .remove_delegation(
                &coordinator_key,
                &coordinator_stake_account,
                400_000,
                MIN_COORDINATOR_ACTIVATION,
                true
            )
            .is_ok());
    }
}
