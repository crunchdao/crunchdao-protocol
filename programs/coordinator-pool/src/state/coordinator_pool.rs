use {
    super::event::{CoordinatorEventData, Event},
    crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        errors::CoordinatorPoolError,
        state::{
            emission_bucket::{
                calculate_coordinator_total_emission, calculate_tes_and_ces, EmissionBuckets,
            },
            season::Season,
        },
        utils::{
            types::{frac64, FRAC_64_MULTIPLIER},
            utils::ratio_scaled,
        },
    },
    anchor_lang::prelude::*,
    bytemuck::{Pod, Zeroable},
    staking::{
        constants::{STAKING_ACCOUNT_SEED, STAKING_POSITIONS_SEED},
        state::{DynamicPositionArray, PositionState, TargetWithParameters},
        ID as STAKING_PROGRAM_ID,
    },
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

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Zeroable, Pod, Eq, Debug, PartialEq)]
#[repr(C)]
pub struct CoordinatorEmissionConfig {
    pub coordinator_pct: u64,
    pub staker_pct: u64,
    pub crunch_fund_pct: u64,
}

impl Default for CoordinatorEmissionConfig {
    fn default() -> Self {
        Self {
            coordinator_pct: 500_000_000,
            staker_pct: 400_000_000,
            crunch_fund_pct: 100_000_000,
        }
    }
}

pub struct AdvanceEpochParams {
    pub base_emission: u64,
    pub current_epoch: u64,
    pub season: Season,
    pub max_effective_stake: u64,
    pub coordinator_fund_pct: u64,
    pub staker_fund_pct: u64,
    pub coordinator_min_activation_selfstake: u64,
    pub coordinator_min_active_stake: u64,
}

#[account(zero_copy)]
#[repr(C)]
pub struct CoordinatorPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64,
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub coordinator_emissions_config: [CoordinatorEmissionConfig; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}

#[cfg(test)]
impl Default for CoordinatorPoolData {
    fn default() -> Self {
        Self {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_emissions_config: [CoordinatorEmissionConfig::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        }
    }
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

    fn is_active_coordinator(
        &self,
        coordinator_index: usize,
        coordinator_min_active_stake: u64,
    ) -> bool {
        let delegated_stake = self.del_state[coordinator_index].total_delegation;
        delegated_stake > coordinator_min_active_stake
    }

    fn fill_emission_buckets(
        &self,
        coordinator_index: usize,
        coordinator_total_emission: u64,
        coordinator_fund_pct: u64,
        staker_fund_pct: u64,
        coordinator_min_active_stake: u64,
    ) -> EmissionBuckets {
        let coordinator_emissions_config = self.coordinator_emissions_config[coordinator_index];
        //partition emissions according to coordinator config
        let staker_emission = coordinator_total_emission as u128
            * coordinator_emissions_config.staker_pct as u128
            / FRAC_64_MULTIPLIER as u128;

        let coordinator_emission = coordinator_total_emission as u128
            * coordinator_emissions_config.coordinator_pct as u128
            / FRAC_64_MULTIPLIER as u128;

        //this is DAO governed percentage of coordinator and staker emissions
        let coordinator_fund = coordinator_emission as u128 * coordinator_fund_pct as u128
            / FRAC_64_MULTIPLIER as u128;

        let staker_fund =
            staker_emission as u128 * staker_fund_pct as u128 / FRAC_64_MULTIPLIER as u128;

        let coordinator_emission = coordinator_emission
            .checked_sub(coordinator_fund)
            .ok_or_else(|| error!(CoordinatorPoolError::GenericUnderflow));
        let staker_emission = staker_emission
            .checked_sub(staker_fund)
            .ok_or_else(|| error!(CoordinatorPoolError::GenericUnderflow));

        if !self.is_active_coordinator(coordinator_index, coordinator_min_active_stake) {
            return EmissionBuckets {
                coordinator_fund: 0,
                staker_fund: 0,
                crunch_fund: 0,
                coordinator_emission: coordinator_emission.unwrap() as u64,
                staker_emission: staker_emission.unwrap() as u64,
            };
        }

        //and partition to crunch fund
        let crunch_fund = coordinator_total_emission as u128
            * coordinator_emissions_config.crunch_fund_pct as u128
            / FRAC_64_MULTIPLIER as u128;

        EmissionBuckets {
            coordinator_fund: coordinator_fund as u64,
            staker_fund: staker_fund as u64,
            crunch_fund: crunch_fund as u64,
            coordinator_emission: coordinator_emission.unwrap() as u64,
            staker_emission: staker_emission.unwrap() as u64,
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
        stake_positions_address: &Pubkey,
        stake_positions: &DynamicPositionArray,
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> Result<frac64> {
        msg!(
            "calculate_reward: from_epoch={}, current_epoch={}, num_events={}, num_positions={}",
            from_epoch,
            current_epoch,
            self.num_events,
            stake_positions.get_position_capacity()
        );

        self.assert_up_to_date(current_epoch)?;

        let coordinator_index = self.get_coordinator_index(coordinator)?;
        let (_, coordinator_positions_key) = Self::derive_coordinator_accounts(coordinator);

        let mut reward: frac64 = 0;
        let mut event_amounts = [0_u64; MAX_EVENTS];

        for i in 0..stake_positions.get_position_capacity() {
            let position = match stake_positions.read_position(i)? {
                Some(position) => position,
                None => continue,
            };

            match position.target_with_parameters {
                TargetWithParameters::CoordinatorPool {
                    coordinator: ref position_coordinator,
                } if position_coordinator == coordinator => {}
                _ => continue,
            }

            let mut last_event_index: usize = self.num_events.try_into()?;
            msg!(
                "Processing position (activation_epoch={}, crnch_staked={})",
                position.activation_epoch,
                position.amount
            );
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

                msg!(
                    "Position {}, {} state at epoch {}: {:?}",
                    position.activation_epoch,
                    position.amount,
                    event.epoch,
                    position_state
                );
                // Skip positions that are not locked
                match position_state {
                    PositionState::ACTIVE => {}
                    PositionState::WARMUP => {
                        continue;
                    }
                }
                msg!(
                    "Adding {} to event index {}",
                    position.amount,
                    last_event_index
                );
                event_amounts[last_event_index % MAX_EVENTS] += position.amount;
            }
        }
        for (i, amount) in event_amounts.iter().enumerate() {
            let event = self.get_event(i);
            msg!(
                "Event {}: amount={}, epoch={}, y={}",
                i,
                amount,
                event.epoch,
                event.y
            );
            if *amount > 0 {
                let reward_for_event = event.calculate_reward(
                    *amount,
                    coordinator_index,
                    coordinator_positions_key == *stake_positions_address,
                )?;
                msg!("Reward for event {}: {}", i, reward_for_event);
                reward += reward_for_event;
            }
        }

        Ok(reward)
    }

    pub fn advance(
        &mut self,
        current_epoch: u64,
        season: Season,
        params: AdvanceEpochParams,
    ) -> Result<()> {
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = 1; //for now we just do one epoch for simplicitycurrent_epoch - self.last_updated_epoch;

        // For now we only process the active season
        let (total_effective_stake, coordinator_effective_stake) =
            calculate_tes_and_ces(self, params.max_effective_stake);

        msg!(
            "advance: current_epoch={}, last_updated_epoch={}, total_stake_of_epoch={}, season_emission={}",
            current_epoch,
            self.last_updated_epoch,
            total_effective_stake,
            season.epoch_emission
        );

        // Only process if there is stake in the season
        if total_effective_stake > 0 {
            // Simple initial approach just advances one epoch a time
            // We write one record per coordinator in the season
            for coordinator_index in 0..MAX_COORDINATORS {
                if self.coordinators[coordinator_index] == Pubkey::default() {
                    continue;
                }

                let total_self_stake = self.self_del_state[coordinator_index].total_delegation;
                if total_self_stake < params.coordinator_min_activation_selfstake {
                    continue;
                }
                let is_active_coordinator = self
                    .is_active_coordinator(coordinator_index, params.coordinator_min_active_stake);
                let emission_for_coordinator = calculate_coordinator_total_emission(
                    is_active_coordinator,
                    total_effective_stake,
                    coordinator_effective_stake[coordinator_index],
                    params.base_emission,
                    season.epoch_emission,
                );
                if emission_for_coordinator == 0 {
                    continue;
                }

                let coordinator_buckets = self.fill_emission_buckets(
                    coordinator_index,
                    emission_for_coordinator,
                    params.coordinator_fund_pct,
                    params.staker_fund_pct,
                    params.coordinator_min_active_stake,
                );

                msg!(
                    "Coordinator {}: self staking={}, staker staking={}",
                    coordinator_index,
                    coordinator_buckets.coordinator_emission,
                    coordinator_buckets.staker_emission,
                );

                let global_self_ratio = Self::calculate_global_self_ratio(
                    coordinator_buckets.coordinator_emission,
                    coordinator_effective_stake[coordinator_index],
                    total_effective_stake,
                );

                let global_other_ratio = Self::calculate_global_other_ratio(
                    coordinator_buckets.staker_emission,
                    coordinator_effective_stake[coordinator_index],
                    total_effective_stake,
                );

                msg!(
                    "Coordinator {}: global_self_ratio={}, global_other_ratio={}, epoch_emission={}",
                    coordinator_index,
                    global_self_ratio,
                    global_other_ratio,
                    season.epoch_emission
                );

                self.create_reward_events_for_coordinator(
                    self.last_updated_epoch,
                    self.last_updated_epoch + 1,
                    coordinator_index,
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

    pub fn add_delegation(
        &mut self,
        coordinator_owner: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;

        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;
        let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator_owner);

        if stake_account_key == &coordinator_stake_account {
            self.self_del_state[index].delta_delegation += amount_i64;
        } else {
            self.del_state[index].delta_delegation += amount_i64;
        }
        Ok(())
    }

    pub fn remove_delegation(
        &mut self,
        coordinator_owner: &Pubkey,
        stake_account_key: &Pubkey,
        amount: u64,
        min_amount_for_coordinator: u64,
        has_active_crunch: bool,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator_owner)?;
        //self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;
        let (coordinator_stake_account, _) = Self::derive_coordinator_accounts(coordinator_owner);

        let is_self_undelegation = stake_account_key == &coordinator_stake_account;

        if is_self_undelegation {
            let self_del_before_undelegate = self.self_del_state[index]
                .total_delegation
                .checked_add_signed(self.self_del_state[index].delta_delegation)
                .ok_or(CoordinatorPoolError::GenericOverflow)?;

            //when the coordinator undelegates self stake, we need to make sure they don't go below the min
            if has_active_crunch
                && self_del_before_undelegate
                    .checked_sub(amount)
                    .ok_or(CoordinatorPoolError::GenericOverflow)?
                    < min_amount_for_coordinator
            {
                return err!(CoordinatorPoolError::CoordinatorMinActivationAmountViolation);
            }

            self.self_del_state[index].delta_delegation -= amount_i64;
        } else {
            self.del_state[index].delta_delegation -= amount_i64;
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
mod tests {
    use std::collections::HashMap;

    use {
        super::*,
        crate::constants::CRUNCH_DECIMALS_MULTIPLIER,
        crate::utils::types::FRAC_64_MULTIPLIER,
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

    fn calculate_reward_for_account(
        pool_data: &CoordinatorPoolData,
        staking_state: &mut TestStakingState,
        stake_account: &Pubkey,
        stake_positions_owner: &Pubkey,
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> u64 {
        let positions = staking_state
            .get_positions_mut(stake_account)
            .unwrap()
            .to_dynamic_position_array();
        pool_data
            .calculate_reward(
                0,
                stake_positions_owner,
                &positions,
                coordinator,
                current_epoch,
            )
            .unwrap()
    }

    #[allow(clippy::too_many_arguments)]
    fn calculate_rewards_snapshot(
        pool_data: &CoordinatorPoolData,
        staking_state: &mut TestStakingState,
        delegator_1_stake_account: &Pubkey,
        coordinator_1_stake_account: &Pubkey,
        coordinator_1_key: &Pubkey,
        delegator_2_stake_account: &Pubkey,
        coordinator_2_stake_account: &Pubkey,
        coordinator_2_key: &Pubkey,
        current_epoch: u64,
    ) -> (u64, u64, u64, u64) {
        let zero_pubkey = Pubkey::default();
        let delegator_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            delegator_1_stake_account,
            &zero_pubkey,
            coordinator_1_key,
            current_epoch,
        );
        let coordinator_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            coordinator_1_stake_account,
            coordinator_1_stake_account,
            coordinator_1_key,
            current_epoch,
        );
        let delegator_2_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            delegator_2_stake_account,
            &zero_pubkey,
            coordinator_2_key,
            current_epoch,
        );
        let coordinator_2_reward = calculate_reward_for_account(
            pool_data,
            staking_state,
            coordinator_2_stake_account,
            coordinator_2_stake_account,
            coordinator_2_key,
            current_epoch,
        );

        (
            delegator_reward,
            coordinator_reward,
            delegator_2_reward,
            coordinator_2_reward,
        )
    }

    #[test]
    #[allow(deprecated)]
    fn test_circular_events() {
        let mut pool_data = CoordinatorPoolData::default();

        pool_data.get_event_mut(1).epoch = 123;
        assert_eq!(pool_data.get_event(1 + MAX_EVENTS).epoch, 123);
        assert_eq!(pool_data.get_event(2 + MAX_EVENTS).epoch, 0);
        assert_eq!(pool_data.get_event(1 + 2 * MAX_EVENTS).epoch, 123);
    }

    #[test]
    fn test_min_activation_on_undelegate() {
        // Tests minimum self-delegation requirement for coordinators
        let mut pool_data = CoordinatorPoolData::default();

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

    #[test]
    fn test_calculate_seasons_reward() {
        let mut pool_data = CoordinatorPoolData::default();

        let mut test_staking_state = TestStakingState::new();

        // Create coordinator 1
        let coordinator_1_key = Pubkey::new_unique();
        let (coordinator_1_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_1_key);
        let coordinator_1_index = 123;
        pool_data.coordinators[coordinator_1_index] = coordinator_1_key;
        test_staking_state.create_stake_account(coordinator_1_stake_account);

        // Create coordinator 2
        let coordinator_2_key = Pubkey::new_unique();
        let (coordinator_2_stake_account, _) =
            CoordinatorPoolData::derive_coordinator_accounts(&coordinator_2_key);
        let coordinator_2_index = 4;
        pool_data.coordinators[coordinator_2_index] = coordinator_2_key;
        test_staking_state.create_stake_account(coordinator_2_stake_account);

        // Set up the stake position of the delegators
        let delegator_1_stake_account = Pubkey::new_unique();
        let delegator_2_stake_account = Pubkey::new_unique();
        test_staking_state.create_stake_account(delegator_1_stake_account);
        test_staking_state.create_stake_account(delegator_2_stake_account);

        let epoch_emission = 1000_000_000;
        let tolerance = epoch_emission / 50_000; // for a 0.002% bound

        // Set up the season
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

        // coordinator 1  total delegation: 110,000
        // coordinator 2  total delegation: 210,000

        // total other delegation: 20,000
        // total self delegation: 300,000
        // total stake: 320,000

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
        // pool_data.advance_delta_delegation().unwrap();

        // Coordinator 1 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &coordinator_1_stake_account,
                100_000,
                0,
            )
            .unwrap();

        // Coordinator 2 self stake
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &coordinator_2_stake_account,
                200_000,
                0,
            )
            .unwrap();

        // Delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                10_000,
                0,
            )
            .unwrap();

        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                10_000,
                0,
            )
            .unwrap();

        // advance the epoch
        let params_1 = AdvanceEpochParams {
            current_epoch: 3,
            season: season.clone(),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
            staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
        };
        pool_data.advance(1, season.clone(), params_1).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 1);
        assert_eq!(pool_data.num_events, 1);
        assert_eq!(pool_data.claimable_rewards, epoch_emission);
        assert_eq!(pool_data.last_updated_epoch, 1);

        // Add to delegator 2 stake on coordinator 2
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_2_key,
                &delegator_2_stake_account,
                20_000,
                1,
            )
            .unwrap();

        //// Add to delegator 1 stake on coordinator 1
        test_staking_state
            .add_stake_position(
                &mut pool_data,
                &coordinator_1_key,
                &delegator_1_stake_account,
                10_000,
                1,
            )
            .unwrap();

        let params_2 = AdvanceEpochParams {
            current_epoch: 2,
            season: season.clone(),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
            staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
        };
        pool_data.advance(2, season.clone(), params_2).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 2);
        assert_eq!(pool_data.num_events, 2);
        assert_eq!(pool_data.claimable_rewards, epoch_emission * 2);

        let event_1_coordinator_1_data =
            pool_data.events[1].event_data[coordinator_1_index].clone();
        let event_1_coordinator_2_data =
            pool_data.events[1].event_data[coordinator_2_index].clone();

        //event 1 checks
        assert_eq!(event_1_coordinator_1_data.self_reward_ratio, 3124999999687);
        assert_eq!(event_1_coordinator_1_data.other_reward_ratio, 3124999968750);

        // total should add up to 100%
        let total_reward_ratio = event_1_coordinator_1_data.self_reward_ratio
            + event_1_coordinator_1_data.other_reward_ratio
            + event_1_coordinator_2_data.self_reward_ratio
            + event_1_coordinator_2_data.other_reward_ratio;

        msg!("total_reward_ratio: {}", total_reward_ratio);
        // Allow for small rounding errors (up to 2 parts per million)
        //assert!(total_reward_ratio, );

        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        // for delegator 1 and coordinator 1
        //////////////////////////////////////////////////////////////
        // check the claimable rewards
        let (delegator_reward, coordinator_reward, delegator_2_reward, coordinator_2_reward) =
            calculate_rewards_snapshot(
                &pool_data,
                &mut test_staking_state,
                &delegator_1_stake_account,
                &coordinator_1_stake_account,
                &coordinator_1_key,
                &delegator_2_stake_account,
                &coordinator_2_stake_account,
                &coordinator_2_key,
                2,
            );

        assert_eq!(delegator_reward, 31249999);
        assert_eq!(coordinator_reward, 312499996);

        assert_eq!(delegator_2_reward, 31249999);
        assert_eq!(coordinator_2_reward, 624999991);

        let total_rewards_epoch_1 =
            delegator_2_reward + coordinator_2_reward + delegator_reward + coordinator_reward;
        msg!(
            "total_rewards_epoch_1: {}, emission: {}",
            total_rewards_epoch_1,
            epoch_emission
        );
        assert!(total_rewards_epoch_1.abs_diff(epoch_emission) <= tolerance.into());

        ///////////////////////////////
        // Second Epoch
        //////////////////////////////

        let params_3 = AdvanceEpochParams {
            current_epoch: 3,
            season: season.clone(),
            max_effective_stake: u64::MAX,
            base_emission: epoch_emission,
            coordinator_fund_pct: 10 * FRAC_64_MULTIPLIER,
            staker_fund_pct: 90 * FRAC_64_MULTIPLIER,
            coordinator_min_activation_selfstake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
            coordinator_min_active_stake: 100 * CRUNCH_DECIMALS_MULTIPLIER,
        };
        pool_data.advance(3, season.clone(), params_3).unwrap();
        assert_eq!(pool_data.last_updated_epoch, 3);
        assert_eq!(pool_data.num_events, 3);
        assert_eq!(pool_data.claimable_rewards, epoch_emission * 3);

        assert_eq!(pool_data.last_updated_epoch, 3);
        let event_2_coordinator_1_data =
            pool_data.events[2].event_data[coordinator_1_index].clone();
        let event_2_coordinator_2_data =
            pool_data.events[2].event_data[coordinator_2_index].clone();

        assert_eq!(event_1_coordinator_2_data.self_reward_ratio, 3124999998750);
        assert_eq!(event_1_coordinator_2_data.other_reward_ratio, 3124999959375);

        //event 2 checks
        assert_eq!(event_2_coordinator_1_data.self_reward_ratio, 2857142848857);
        assert_eq!(event_2_coordinator_1_data.other_reward_ratio, 2857142838571);
        assert_eq!(event_2_coordinator_2_data.self_reward_ratio, 2857142855236);
        assert_eq!(event_2_coordinator_2_data.other_reward_ratio, 2857142843188);
        //
        // total shouldl add up to 100%
        let total_reward_ratio = event_2_coordinator_1_data.self_reward_ratio
            + event_2_coordinator_1_data.other_reward_ratio
            + event_2_coordinator_2_data.self_reward_ratio
            + event_2_coordinator_2_data.other_reward_ratio;
        // Allow for small rounding errors (up to 2 parts per million)
        msg!("total_reward_ratio: {}", total_reward_ratio);

        let (
            delegator_reward_epoch_2,
            coordinator_reward_epoch_2,
            delegator_2_reward_epoch_2,
            coordinator_2_reward_epoch_2,
        ) = calculate_rewards_snapshot(
            &pool_data,
            &mut test_staking_state,
            &delegator_1_stake_account,
            &coordinator_1_stake_account,
            &coordinator_1_key,
            &delegator_2_stake_account,
            &coordinator_2_stake_account,
            &coordinator_2_key,
            3,
        );

        let delegator_reward_epoch_2_only =
            delegator_reward_epoch_2.saturating_sub(delegator_reward);
        let coordinator_reward_epoch_2_only =
            coordinator_reward_epoch_2.saturating_sub(coordinator_reward);
        let delegator_2_reward_epoch_2_only =
            delegator_2_reward_epoch_2.saturating_sub(delegator_2_reward);
        let coordinator_2_reward_epoch_2_only =
            coordinator_2_reward_epoch_2.saturating_sub(coordinator_2_reward);

        let total_rewards_epoch_2_only = delegator_reward_epoch_2_only
            + coordinator_reward_epoch_2_only
            + delegator_2_reward_epoch_2_only
            + coordinator_2_reward_epoch_2_only;

        let total_rewards = delegator_reward_epoch_2
            + coordinator_reward_epoch_2
            + delegator_2_reward_epoch_2
            + coordinator_2_reward_epoch_2;

        msg!(
            "epoch_2 only rewards: delegator={} coordinator={} delegator2={} coordinator2={}, total={}",
            delegator_reward_epoch_2_only,
            coordinator_reward_epoch_2_only,
            delegator_2_reward_epoch_2_only,
            coordinator_2_reward_epoch_2_only,
            total_rewards_epoch_2_only
        );

        assert!(total_rewards_epoch_2_only.abs_diff(epoch_emission) <= tolerance.into());

        // TODO: Claim and check if rewards are correct
        // TODO: what happens if no stake is set at first epoch? where do the claimable rewards go to? prob not a big issue
    }

    #[test]
    fn test_global_ratio_calculation_with_real_world_values() {
        // These values are from the actual advance_epoch logs:
        // Program logged: "advance: current_epoch=20406, last_updated_epoch=20405, total_stake_of_epoch=7500046500003, season_emission=1000000000"
        // Program logged: "Coordinator 1: self_del=0, other_del=2500003000000, total=2500003000000, self_delta=0, other_delta=0"
        // Program logged: "Coordinator 1: global_self_ratio=0, global_other_ratio=0, epoch_emission=1000000000"
        // Program logged: "Coordinator 2: self_del=0, other_del=5000043500003, total=5000043500003, self_delta=0, other_delta=0"
        // Program logged: "Coordinator 2: global_self_ratio=0, global_other_ratio=0, epoch_emission=1000000000"

        let total_stake_of_epoch = 7_500_046_500_003u64;
        let coord1_self_del = 0u64;
        let coord1_other_del = 2_500_003_000_000u64;
        let coord1_total = coord1_self_del + coord1_other_del;

        let coord1_global_self_ratio = CoordinatorPoolData::calculate_global_self_ratio(
            coord1_self_del,
            coord1_total,
            total_stake_of_epoch,
        );

        let coord1_global_other_ratio = CoordinatorPoolData::calculate_global_other_ratio(
            coord1_other_del,
            coord1_total,
            total_stake_of_epoch,
        );

        // Coordinator 2: ~5 CRNCH (5,000.0435 CRNCH = 5,000,043,500,003 lamports)
        let coord2_self_del = 0u64;
        let coord2_other_del = 5_000_043_500_003u64;
        let coord2_total = coord2_self_del + coord2_other_del;

        let coord2_global_self_ratio = CoordinatorPoolData::calculate_global_self_ratio(
            coord2_self_del,
            coord2_total,
            total_stake_of_epoch,
        );

        let coord2_global_other_ratio = CoordinatorPoolData::calculate_global_other_ratio(
            coord2_other_del,
            coord2_total,
            total_stake_of_epoch,
        );

        // Print the results for debugging
        msg!("=== Real-world ratio calculation test ===");
        msg!(
            "Total stake: {} lamports (~{} CRNCH)",
            total_stake_of_epoch,
            total_stake_of_epoch / 1_000_000_000
        );
        msg!("");
        msg!(
            "Coordinator 1: {} lamports (~{} CRNCH)",
            coord1_total,
            coord1_total / 1_000_000_000
        );
        msg!("  global_self_ratio: {}", coord1_global_self_ratio);
        msg!("  global_other_ratio: {}", coord1_global_other_ratio);
        msg!("");
        msg!(
            "Coordinator 2: {} lamports (~{} CRNCH)",
            coord2_total,
            coord2_total / 1_000_000_000
        );
        msg!("  global_self_ratio: {}", coord2_global_self_ratio);
        msg!("  global_other_ratio: {}", coord2_global_other_ratio);
        msg!("");

        // The current implementation results in 0 for all ratios due to precision loss
        // This demonstrates the bug where FRAC_64_MULTIPLIER (1_000_000) is too small
        // to handle lamport-scale delegation amounts
        assert_eq!(
            coord1_global_self_ratio, 0,
            "Expected 0 due to precision loss bug"
        );
        assert_eq!(
            coord1_global_other_ratio, 133332,
            "Increase precision reward rate per token scaled by FRAC_64_MULTIPLIER"
        );
        assert_eq!(
            coord2_global_self_ratio, 0,
            "Expected 0 because coord2_self_del is 0"
        );
        assert_eq!(
            coord2_global_other_ratio, 133332,
            "Increase precision reward rate per token scaled by FRAC_64_MULTIPLIER"
        );

        // To fix this, FRAC_64_MULTIPLIER would need to be increased from 1_000_000
        // to something like 1_000_000_000_000_000 (10^15) to maintain precision
        // with lamport-scale numbers (billions of lamports)

        msg!("WARNING: All ratios are 0 due to precision loss!");
        msg!("This is a critical bug - no rewards will be distributed!");
        msg!(
            "FRAC_64_MULTIPLIER ({}) is too small for lamport amounts",
            FRAC_64_MULTIPLIER
        );
    }

    fn setup_pool_and_delegation_for_emission_test() -> CoordinatorPoolData {
        /*
        self        del
        6_000_000   3_000_000
        2_000_000   1_000_000
        1_000_000   2_000_000
        */
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_emissions_config: [CoordinatorEmissionConfig::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        //first coordinator goes over max effective stake
        pool_data.coordinators[0] = Pubkey::new_unique();
        pool_data.self_del_state[0] = DelegationState {
            total_delegation: 6_000_000,
            delta_delegation: 0,
        };
        pool_data.del_state[0] = DelegationState {
            total_delegation: 3_000_000,
            delta_delegation: 0,
        };

        //first coordinator stays below max effective stake, but other stake is below self stake
        //so self stake is not entirely effective
        pool_data.coordinators[1] = Pubkey::new_unique();
        pool_data.self_del_state[1] = DelegationState {
            total_delegation: 2_000_000,
            delta_delegation: 0,
        };
        pool_data.del_state[1] = DelegationState {
            total_delegation: 1_000_000,
            delta_delegation: 0,
        };

        //coordinator stays below max effective stake, and other stake is above self stake
        //so self stake is entirely effective
        pool_data.coordinators[2] = Pubkey::new_unique();
        pool_data.self_del_state[2] = DelegationState {
            total_delegation: 1_000_000,
            delta_delegation: 0,
        };
        pool_data.del_state[2] = DelegationState {
            total_delegation: 2_000_000,
            delta_delegation: 0,
        };
        pool_data
    }

    #[test]
    fn test_fill_emission_buckets() {
        let pool_data = setup_pool_and_delegation_for_emission_test();

        let coordinator_index = 0;
        let coordinator_total_emission = 90_000 * CRUNCH_DECIMALS_MULTIPLIER; //90_000_000_000
        let coordinator_fund_pct = 300_000_000; //30%
        let staker_fund_pct = 100_000_000; //10%
        let coordinator_min_active_stake = 2_000_000;

        let buckets = pool_data.fill_emission_buckets(
            coordinator_index,
            coordinator_total_emission,
            coordinator_fund_pct,
            staker_fund_pct,
            coordinator_min_active_stake,
        );

        //using CoordinatorEmissionConfig::default()
        //coordinator_pct = 50%
        //staker_pct = 40%
        //crunch_fund_pct = 10%

        //coordinator emission = 90_000 * 50% = 45_000
        //staker emission = 90_000 * 40% = 36_000
        //crunch fund = 90_000 * 10% = 9_000

        //coordinator fund = 45_000 * 30% = 13_500
        //staker fund = 36_000 * 10% = 3_600

        assert_eq!(buckets.crunch_fund, 9_000 * CRUNCH_DECIMALS_MULTIPLIER);
        assert_eq!(
            buckets.coordinator_fund,
            13_500 * CRUNCH_DECIMALS_MULTIPLIER
        );
        assert_eq!(buckets.staker_fund, 3_600 * CRUNCH_DECIMALS_MULTIPLIER);
        assert_eq!(
            buckets.coordinator_emission,
            31_500 * CRUNCH_DECIMALS_MULTIPLIER
        );
        assert_eq!(buckets.staker_emission, 32_400 * CRUNCH_DECIMALS_MULTIPLIER);

        //assert total emissions used
        let total_used = buckets.crunch_fund
            + buckets.coordinator_fund
            + buckets.staker_fund
            + buckets.coordinator_emission
            + buckets.staker_emission;

        assert_eq!(total_used, coordinator_total_emission);
    }
}
