#![allow(unused_variables)]
#![allow(unused_imports)]

use {
    super::event::{CoordinatorEventData, Event},
    crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        errors::CoordinatorPoolError,
        state::season::Season,
        utils::{
            clock::time_to_epoch,
            types::{frac64, BoolArray, FRAC_64_MULTIPLIER, FRAC_64_MULTIPLIER_U128},
            utils::ratio_scaled,
        },
    },
    anchor_lang::prelude::*,
    borsh::BorshSchema,
    bytemuck::{Pod, Zeroable},
    staking::state::{PositionState, StakingPositions, TargetWithParameters},
    std::{
        cmp::min,
        convert::{TryFrom, TryInto},
    },
};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorData {
    pub public_key: Pubkey,
    pub cap: u64,
}

#[account]
#[derive(InitSpace)]
pub struct CoordinatorPoolConfig {
    pub coordinator_pool_data: Pubkey,
    pub reward_program_authority: Pubkey,
    pub crnch_mint: Pubkey,
    pub y: u64,
}

// record of delegation state for an epoch
#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq, Default,
)]
#[repr(C)]
pub struct DelegationState {
    // total delegation at the beginning of the epoch
    pub total_delegation: u64,
    // amount of delegate/undelegate during the epoch
    // will take effect at the end of the epoch
    pub delta_delegation: i64,
}

pub struct EligibleDelegationData {
    pub self_delegation: u64,
    pub other_delegation: u64,
    pub self_eligible_delegation: u64,
    pub other_eligible_delegation: u64,
}

pub struct RewardRatios {
    pub self_reward_ratio: frac64,
    pub other_reward_ratio: frac64,
}

impl EligibleDelegationData {
    pub fn from_delegation_data(self_delegation: u64, other_delegation: u64) -> Self {
        let self_eligible_delegation = min(other_delegation, self_delegation);
        Self {
            self_delegation,
            other_delegation,
            self_eligible_delegation,
            other_eligible_delegation: other_delegation,
        }
    }

    pub fn get_reward_ratios(&self) -> Result<RewardRatios> {
        // 100% for all for now to keep things simple
        Ok(RewardRatios {
            self_reward_ratio: FRAC_64_MULTIPLIER,
            other_reward_ratio: FRAC_64_MULTIPLIER,
        })
    }

    pub fn get_total_eligible_delegation(&self) -> u64 {
        self.self_eligible_delegation + self.other_eligible_delegation
    }
}

#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub coordinator_stake_accounts: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}

impl CoordinatorPoolData {
    // Allow 2 MB of data
    pub const LEN: usize = 1 * 1024 * 1024;

    fn delegation_with_delta(state: &DelegationState) -> u64 {
        let total = i128::from(state.total_delegation);
        let delta = i128::from(state.delta_delegation);
        let sum = total + delta;
        if sum <= 0 {
            0
        } else {
            sum as u64
        }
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

    pub fn calculate_reward(
        &self,
        from_epoch: u64,
        stake_account_positions_key: &Pubkey,
        positions: &staking::state::StakingPositions,
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> Result<frac64> {
        self.assert_up_to_date(current_epoch)?;

        let coordinator_index = self.get_coordinator_index(coordinator)?;

        let mut reward: frac64 = 0;
        let mut event_amounts = [0_u64; MAX_EVENTS];

        for position in positions.positions.iter() {
            // Skip positions that are not for the coordinator
            match position.target_with_parameters {
                TargetWithParameters::Coordinator {
                    coordinator: ref position_coordinator,
                } if position_coordinator == coordinator => {}
                _ => continue,
            }

            let mut last_event_index: usize = self.num_events.try_into()?;
            loop {
                // prevent infinite loop and double counting events
                // by breaking the loop when visiting all events
                if usize::try_from(self.num_events)? == last_event_index + MAX_EVENTS {
                    break;
                }

                match last_event_index {
                    0 => break,
                    _ => last_event_index -= 1,
                }

                let event = self.get_event(last_event_index);
                if event.epoch < from_epoch {
                    break;
                }
                let position_state = position.get_current_position(event.epoch)?;

                // Skip positions that are not locked
                match position_state {
                    PositionState::LOCKED => {}
                    PositionState::UNLOCKED | PositionState::LOCKING => {
                        continue;
                    }
                }
                event_amounts[last_event_index % MAX_EVENTS] += position.crnch_staked;
            }
        }
        for (i, amount) in event_amounts.iter().enumerate() {
            let event = self.get_event(i);
            if *amount > 0 {
                let reward_for_event = event.calculate_reward(
                    *amount,
                    coordinator_index,
                    &self.coordinator_stake_accounts[coordinator_index]
                        == stake_account_positions_key,
                )?;

                reward += reward_for_event;
            }
        }

        Ok(reward)
    }

    pub fn advance(
        &mut self,
        y: frac64,
        current_epoch: u64,
        pool_reward_custody_balance: u64,
        season: Season,
    ) -> Result<()> {
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = 1; //for now we just do one epoch for simplicitycurrent_epoch - self.last_updated_epoch;

        // For now we only process the active season
        let total_stake_of_epoch: u64 = season
            .coordinators
            .iter()
            .map(|index| {
                let i = *index as usize;
                Self::delegation_with_delta(&self.self_del_state[i])
                    + Self::delegation_with_delta(&self.del_state[i])
            })
            .sum();

        // Only process if there is stake in the season
        if total_stake_of_epoch > 0 {
            // Simple initial approach just advances one epoch a time
            // We write one record per coordinator in the season
            for season_coordinator in season.coordinators.iter() {
                let coordinator_index = *season_coordinator as usize;
                let coordinator_self_delegation =
                    Self::delegation_with_delta(&self.self_del_state[coordinator_index]);
                let coordinator_other_delegation =
                    Self::delegation_with_delta(&self.del_state[coordinator_index]);
                let global_self_ratio =
                    ratio_scaled(coordinator_self_delegation, total_stake_of_epoch);
                let global_other_ratio =
                    ratio_scaled(coordinator_other_delegation, total_stake_of_epoch);

                self.create_reward_events_for_coordinator(
                    self.last_updated_epoch,
                    self.last_updated_epoch + 1,
                    coordinator_index,
                    coordinator_self_delegation,
                    coordinator_other_delegation,
                    global_self_ratio,
                    global_other_ratio,
                    season.epoch_emission,
                )?;
            }
        }
        // Now fold the delta_delegation into the total_delegation for the next epoch
        self.advance_delta_delegation()?;

        self.claimable_rewards += season.epoch_emission;
        self.num_events += epochs_passed;
        self.last_updated_epoch = current_epoch;

        Ok(())
    }

    pub fn get_total_stake(&self) -> u64 {
        let mut total_stake: u64 = 0;
        for i in 0..MAX_COORDINATORS {
            total_stake +=
                self.self_del_state[i].total_delegation + self.del_state[i].total_delegation;
        }
        total_stake
    }

    pub fn get_total_season_stake(&self, season: Season) -> u64 {
        let mut total_stake: u64 = 0;
        for index in season.coordinators.iter() {
            let i = *index as usize;
            total_stake += self.self_del_state[i].total_delegation;
            total_stake += self.del_state[i].total_delegation;
        }
        total_stake
    }

    pub fn advance_delta_delegation(&mut self) -> Result<()> {
        for i in 0..MAX_COORDINATORS {
            self.del_state[i] = DelegationState {
                total_delegation: (TryInto::<i64>::try_into(self.del_state[i].total_delegation)?
                    + self.del_state[i].delta_delegation)
                    .try_into()?,
                delta_delegation: 0,
            };

            self.self_del_state[i] = DelegationState {
                total_delegation: (TryInto::<i64>::try_into(
                    self.self_del_state[i].total_delegation,
                )? + self.self_del_state[i].delta_delegation)
                    .try_into()?,
                delta_delegation: 0,
            };
        }
        Ok(())
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        epoch_from: u64,
        epoch_to: u64,
        coordinator_index: usize,
        self_bucket_total: u64,
        other_bucket_total: u64,
        self_bucket_share: frac64,
        other_bucket_share: frac64,
        y: frac64,
    ) -> Result<()> {
        let self_reward_ratio = if self_bucket_total == 0 {
            0
        } else {
            (u128::from(y) * u128::from(self_bucket_share) / u128::from(FRAC_64_MULTIPLIER)
                * u128::from(FRAC_64_MULTIPLIER)
                / u128::from(self_bucket_total)) as u64
        };

        let other_reward_ratio = if other_bucket_total == 0 {
            0
        } else {
            (u128::from(y) * u128::from(other_bucket_share) / u128::from(FRAC_64_MULTIPLIER)
                * u128::from(FRAC_64_MULTIPLIER)
                / u128::from(other_bucket_total)) as u64
        };

        for epoch in epoch_from..epoch_to {
            let event_index = (self.num_events + epoch - self.last_updated_epoch).try_into()?;
            let event = self.get_event_mut(event_index);
            event.event_data[coordinator_index] = CoordinatorEventData {
                self_reward_ratio,
                other_reward_ratio,
            };
            event.epoch = epoch;
            event.y = y;
        }
        Ok(())
    }

    pub fn add_delegation(
        &mut self,
        coordinator: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
        current_epoch: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator)?;

        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;

        if stake_account_key == &self.coordinator_stake_accounts[index] {
            self.self_del_state[index].delta_delegation += amount_i64;
        } else {
            self.del_state[index].delta_delegation += amount_i64;
        }
        Ok(())
    }

    pub fn remove_delegation(
        &mut self,
        coordinator: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
        position_state: PositionState, //TODO: add back later
        current_epoch: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator)?;
        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;

        if stake_account_key == &self.coordinator_stake_accounts[index] {
            match position_state {
                PositionState::LOCKED | PositionState::LOCKING => {
                    self.self_del_state[index].delta_delegation -= amount_i64;
                }
                PositionState::UNLOCKED => {}
            }
        } else {
            match position_state {
                PositionState::LOCKED | PositionState::LOCKING => {
                    self.del_state[index].delta_delegation -= amount_i64;
                }
                PositionState::UNLOCKED => {}
            }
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
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use {
        super::*,
        crate::{state::event::CoordinatorEventData, utils::types::FRAC_64_MULTIPLIER},
        anchor_lang::Discriminator,
        staking::state::staking_position::StakingPositions,
    };

    pub struct TestStakingState {
        pub stake_positions: HashMap<Pubkey, StakingPositions>,
    }

    impl TestStakingState {
        pub fn new() -> Self {
            Self {
                stake_positions: HashMap::new(),
            }
        }

        pub fn create_stake_account(&mut self, pubkey: Pubkey) {
            let positions = StakingPositions::new(pubkey, 0);
            self.stake_positions.insert(pubkey, positions);
        }

        pub fn get_positions(&self, pubkey: &Pubkey) -> Option<&StakingPositions> {
            self.stake_positions.get(pubkey)
        }

        pub fn get_positions_mut(&mut self, pubkey: &Pubkey) -> Option<&mut StakingPositions> {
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
            pool_data.add_delegation(coordinator, stake_account, amount, current_epoch)?;

            // Get or create staking positions account
            if !self.stake_positions.contains_key(stake_account) {
                self.create_stake_account(*stake_account);
            }

            // Add position to staking account
            if let Some(positions) = self.get_positions_mut(stake_account) {
                positions.add_stake(
                    current_epoch,
                    amount,
                    amount,
                    TargetWithParameters::Coordinator {
                        coordinator: *coordinator,
                    },
                );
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
            coordinator_stake_accounts: [Pubkey::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        pool_data.get_event_mut(1).epoch = 123;
        assert_eq!(pool_data.get_event(1 + MAX_EVENTS).epoch, 123);
        assert_eq!(pool_data.get_event(2 + MAX_EVENTS).epoch, 0);
        assert_eq!(pool_data.get_event(1 + 2 * MAX_EVENTS).epoch, 123);
    }

    fn add_stake_position(
        pool_data: &mut CoordinatorPoolData,
        coordinator: &Pubkey,
        stake_account: &Pubkey,
        amount: u64,
    ) -> Result<()> {
        pool_data.add_delegation(coordinator, stake_account, amount, 0)?;
        Ok(())
    }

    #[test]
    fn test_calculate_seasons_reward() {
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_stake_accounts: [Pubkey::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        let mut test_staking_state = TestStakingState::new();

        // Create coordinator 1
        let coordinator_1_key = Pubkey::new_unique();
        let coordinator_1_stake_account = Pubkey::new_unique();
        let coordinator_1_index = 123;
        pool_data.coordinators[coordinator_1_index] = coordinator_1_key;
        pool_data.coordinator_stake_accounts[coordinator_1_index] = coordinator_1_stake_account;
        test_staking_state.create_stake_account(coordinator_1_stake_account);

        // Create coordinator 2
        let coordinator_2_key = Pubkey::new_unique();
        let coordinator_2_stake_account = Pubkey::new_unique();
        let coordinator_2_index = 4;
        pool_data.coordinators[coordinator_2_index] = coordinator_2_key;
        pool_data.coordinator_stake_accounts[coordinator_2_index] = coordinator_2_stake_account;
        test_staking_state.create_stake_account(coordinator_2_stake_account);

        // Set up the stake position of the delegators
        let delegator_1_stake_account = Pubkey::new_unique();
        let delegator_2_stake_account = Pubkey::new_unique();
        let delegator_3_stake_account = Pubkey::new_unique();
        test_staking_state.create_stake_account(delegator_1_stake_account);
        test_staking_state.create_stake_account(delegator_2_stake_account);
        test_staking_state.create_stake_account(delegator_3_stake_account);

        let epoch_emission = 1_000_000;
        let coordinator_1_self_initial = 100_000;
        let coordinator_2_self_initial = 200_000;
        let delegator_1_initial = 10_000;
        let delegator_1_additional = 10_000;
        let delegator_2_initial = 10_000;
        let delegator_2_additional = 20_000;
        let delegator_3_initial = 10_000;
        // Set up the seasosn
        let season = Season {
            start_epoch: 0,
            end_epoch: 10,
            epoch_emission,
            coordinators: vec![coordinator_1_index as u64, coordinator_2_index as u64],
        };

        //

        /////////////////////////////////////////
        // Staking positions
        // EPOCH 0
        // - Coordinator 1
        //     - self delegation:          100,000
        //     - other delegation:         10,000
        // - Coordinator 2:
        //     - self delegation:          200,000
        //     - other delegation:         10,000
        // - Delegator 1
        //     - Coordinator 1:            10,000
        // - Delegator 2
        //     - Coordinator 2:            10,000
        //
        // EPOCH 1
        // - Coordinator 1
        //     - self delegation:          100,000
        //     - other delegation:         30,000
        // - Coordinator 2:
        //     - self delegation:          200,000
        //     - other delegation:         20,000
        // - Delegator 1
        //     - Coordinator 1:            30,000
        // - Delegator 2
        //     - Coordinator 2:            20,000
        //
        // Move delta delegations to total delegations before advancing epochs
        //pool_data.advance_delta_delegation().unwrap();

        // Coordinator 1 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &coordinator_1_stake_account,
                coordinator_1_self_initial,
                0,
            )
            .unwrap();

        // Coordinator 2 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &coordinator_2_stake_account,
                coordinator_2_self_initial,
                0,
            )
            .unwrap();

        // Delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                delegator_2_initial,
                0,
            )
            .unwrap();

        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                delegator_1_initial,
                0,
            )
            .unwrap();
        // Second delegator with equal stake to expose non-proportional allocation
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_3_stake_account,
                delegator_3_initial,
                0,
            )
            .unwrap();

        // advance the epoch
        pool_data.advance(0, 1, 4_000_000, season.clone()).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 1);

        // Add to delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                delegator_2_additional,
                1,
            )
            .unwrap();

        // Add to delegator 1 stake on coordinator 1
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                delegator_1_additional,
                1,
            )
            .unwrap();

        pool_data.advance(0, 2, 4_000_000, season.clone()).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 2);
        assert_eq!(pool_data.events.len(), 52);

        let event_epoch0_coordinator_1_data =
            pool_data.events[0].event_data[coordinator_1_index].clone();
        let event_epoch0_coordinator_2_data =
            pool_data.events[0].event_data[coordinator_2_index].clone();

        //event 1 checks: stored ratios reflect reward per staked token
        assert!(event_epoch0_coordinator_1_data.self_reward_ratio > 0);
        assert!(event_epoch0_coordinator_1_data.other_reward_ratio > 0);
        assert!(event_epoch0_coordinator_2_data.self_reward_ratio > 0);
        assert!(event_epoch0_coordinator_2_data.other_reward_ratio > 0);

        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        // for delegator 1 and coordinator 1
        let delegator_1_positions = test_staking_state
            .get_positions(&delegator_1_stake_account)
            .unwrap();
        let delegator_3_positions = test_staking_state
            .get_positions(&delegator_3_stake_account)
            .unwrap();

        let coordinator_1_positions = test_staking_state
            .get_positions(&coordinator_1_stake_account)
            .unwrap();

        let delegator_reward = pool_data
            .calculate_reward(
                0,
                &Pubkey::default(),
                delegator_1_positions,
                &coordinator_1_key,
                2,
            )
            .unwrap();
        let delegator_3_reward = pool_data
            .calculate_reward(
                0,
                &Pubkey::default(),
                delegator_3_positions,
                &coordinator_1_key,
                2,
            )
            .unwrap();

        let coordinator_reward = pool_data
            .calculate_reward(
                0,
                &coordinator_1_stake_account,
                coordinator_1_positions,
                &coordinator_1_key,
                2,
            )
            .unwrap();

        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        // for delegator 1
        let delegator_2_positions = test_staking_state
            .get_positions(&delegator_2_stake_account)
            .unwrap();

        let coordinator_2_positions = test_staking_state
            .get_positions(&coordinator_2_stake_account)
            .unwrap();

        msg!("---------------------------------delegator 2 rewards for coordinator 2---------------------------------");
        let delegator_2_reward = pool_data
            .calculate_reward(
                0,
                &Pubkey::default(),
                delegator_2_positions,
                &coordinator_2_key,
                2,
            )
            .unwrap();

        msg!("---------------------------------coordinator 2 rewards for coordinator 2---------------------------------");
        let coordinator_2_reward = pool_data
            .calculate_reward(
                0,
                &coordinator_2_stake_account,
                coordinator_2_positions,
                &coordinator_2_key,
                2,
            )
            .unwrap();
        // First epoch nobody had stake

        let epoch0_total_stake = coordinator_1_self_initial
            + (delegator_1_initial + delegator_3_initial)
            + coordinator_2_self_initial
            + delegator_2_initial;

        let compute_ratio = |bucket_total: u64, total_stake: u64| -> u64 {
            if bucket_total == 0 {
                0
            } else {
                let share = ratio_scaled(bucket_total, total_stake);
                (u128::from(epoch_emission) * u128::from(share) / u128::from(FRAC_64_MULTIPLIER)
                    * u128::from(FRAC_64_MULTIPLIER)
                    / u128::from(bucket_total)) as u64
            }
        };

        let expected_epoch0_coordinator1_self_ratio =
            compute_ratio(coordinator_1_self_initial, epoch0_total_stake);
        let expected_epoch0_coordinator1_other_ratio = compute_ratio(
            delegator_1_initial + delegator_3_initial,
            epoch0_total_stake,
        );
        let expected_epoch0_coordinator2_self_ratio =
            compute_ratio(coordinator_2_self_initial, epoch0_total_stake);
        let expected_epoch0_coordinator2_other_ratio =
            compute_ratio(delegator_2_initial, epoch0_total_stake);

        assert_eq!(
            event_epoch0_coordinator_1_data.other_reward_ratio,
            expected_epoch0_coordinator1_other_ratio
        );
        assert_eq!(
            event_epoch0_coordinator_1_data.self_reward_ratio,
            expected_epoch0_coordinator1_self_ratio
        );
        assert_eq!(
            event_epoch0_coordinator_2_data.other_reward_ratio,
            expected_epoch0_coordinator2_other_ratio
        );
        assert_eq!(
            event_epoch0_coordinator_2_data.self_reward_ratio,
            expected_epoch0_coordinator2_self_ratio
        );

        assert_eq!(delegator_reward, delegator_3_reward);
        assert!(delegator_reward > 0);
        assert!(coordinator_reward > delegator_reward);
        assert!(coordinator_2_reward > delegator_2_reward);

        let total_distributed_epoch0 = delegator_reward
            + delegator_3_reward
            + coordinator_reward
            + delegator_2_reward
            + coordinator_2_reward;
        msg!("total_distributed_epoch0: {}", total_distributed_epoch0);
        assert!(total_distributed_epoch0 <= epoch_emission);

        ///////////////////////////////
        // Second Epoch
        //////////////////////////////
        pool_data.advance(0, 3, 4_000_000, season.clone()).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 3);
        let event_epoch1_coordinator_1_data =
            pool_data.events[1].event_data[coordinator_1_index].clone();
        let event_epoch1_coordinator_2_data =
            pool_data.events[1].event_data[coordinator_2_index].clone();

        assert!(event_epoch1_coordinator_1_data.self_reward_ratio > 0);
        assert!(event_epoch1_coordinator_1_data.other_reward_ratio > 0);
        assert!(event_epoch1_coordinator_2_data.self_reward_ratio > 0);
        assert!(event_epoch1_coordinator_2_data.other_reward_ratio > 0);

        let epoch1_total_stake = coordinator_1_self_initial
            + (delegator_1_initial + delegator_1_additional + delegator_3_initial)
            + coordinator_2_self_initial
            + (delegator_2_initial + delegator_2_additional);
        let expected_epoch1_coordinator1_other_ratio = compute_ratio(
            delegator_1_initial + delegator_1_additional + delegator_3_initial,
            epoch1_total_stake,
        );
        let expected_epoch1_coordinator1_self_ratio =
            compute_ratio(coordinator_1_self_initial, epoch1_total_stake);
        let expected_epoch1_coordinator2_other_ratio = compute_ratio(
            delegator_2_initial + delegator_2_additional,
            epoch1_total_stake,
        );
        let expected_epoch1_coordinator2_self_ratio =
            compute_ratio(coordinator_2_self_initial, epoch1_total_stake);
        assert_eq!(
            event_epoch1_coordinator_1_data.other_reward_ratio,
            expected_epoch1_coordinator1_other_ratio
        );
        assert_eq!(
            event_epoch1_coordinator_1_data.self_reward_ratio,
            expected_epoch1_coordinator1_self_ratio
        );
        assert_eq!(
            event_epoch1_coordinator_2_data.other_reward_ratio,
            expected_epoch1_coordinator2_other_ratio
        );
        assert_eq!(
            event_epoch1_coordinator_2_data.self_reward_ratio,
            expected_epoch1_coordinator2_self_ratio
        );
        assert_eq!(1, 2);
    }
}
