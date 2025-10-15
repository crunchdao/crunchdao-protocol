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
        },
    },
    anchor_lang::prelude::*,
    borsh::BorshSchema,
    bytemuck::{Pod, Zeroable},
    staking::state::{PositionState, TargetWithParameters},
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

    pub fn get_event_mut(&mut self, index: usize) -> &mut Event {
        // unwrap is safe because index is always in bounds
        self.events.get_mut(index % MAX_EVENTS).unwrap()
    }

    pub fn get_event(&self, index: usize) -> &Event {
        // unwrap is safe because index is always in bounds
        self.events.get(index % MAX_EVENTS).unwrap()
    }

    // calculate the reward in pyth with decimals
    // returns (delegator_reward, publisher_reward)
    pub fn calculate_reward(
        &self,
        from_epoch: u64,
        stake_account_positions_key: &Pubkey,
        positions: &staking::state::StakingPositions, // TODO: @borisnieuwenhuis here we need to add the positions array
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> Result<(frac64, frac64)> {
        self.assert_up_to_date(current_epoch)?;
        /*
        let coordinator_index = self.get_coordinator_index(coordinator)?;

        let mut delegator_reward: frac64 = 0;
        let mut publisher_reward: frac64 = 0;

        let mut event_amounts = [0_u64; MAX_EVENTS];

        for i in 0..positions.get_position_capacity() {
            let position = match positions.read_position(i)? {
                Some(position) => position,
                None => continue,
            };

            match position.target_with_parameters {
                TargetWithParameters::IntegrityPool {
                    publisher: ref position_publisher,
                } if position_publisher == publisher => {}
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

                match position_state {
                    PositionState::LOCKED | PositionState::PREUNLOCKING => {}
                    PositionState::UNLOCKED | PositionState::LOCKING | PositionState::UNLOCKING => {
                        continue;
                    }
                }
                event_amounts[last_event_index % MAX_EVENTS] += position.amount;
            }
        }

        for (i, amount) in event_amounts.iter().enumerate() {
            let event = self.get_event(i);
            let (delegator_reward_for_event, publisher_reward_for_event) = event.calculate_reward(
                *amount,
                publisher_index,
                &self.publisher_stake_accounts[publisher_index] == stake_account_positions_key,
            )?;

            delegator_reward += delegator_reward_for_event;
            publisher_reward += publisher_reward_for_event;
        }
        */
        //Ok((delegator_reward, publisher_reward))
        Ok((0, 0))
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
        let total_stake: u64 = self.get_total_season_stake(season.clone());

        // Simple initial approach just advances one epoch a time
        // We write one record per coordinator in the season
        for season_coordinator in season.coordinators.iter() {
            let coordinator_index = *season_coordinator as usize;
            let coordinator_self_delegation =
                self.self_del_state[coordinator_index].total_delegation;
            let coordinator_other_delegation = self.del_state[coordinator_index].total_delegation;
            self.create_reward_events_for_coordinator(
                self.last_updated_epoch,
                self.last_updated_epoch + 1,
                coordinator_index,
                coordinator_self_delegation / total_stake,
                coordinator_other_delegation / total_stake,
            )?;
        }

        // Now fold the delta_delegation into the total_delegation for the next epoch
        self.advance_delta_delegation()?;

        self.claimable_rewards += y;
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
    ) -> Result<()> {
        for epoch in epoch_from..epoch_to {
            self.get_event_mut((self.num_events + epoch - self.last_updated_epoch).try_into()?)
                .event_data[coordinator_index] = CoordinatorEventData {
                self_reward_ratio: self_reward_ratio,
                other_reward_ratio: other_reward_ratio,
            };
        }
        Ok(())
    }

    /**
     * Adjusts the rewards to be distributed if the pool reward custody balance is not enough to
     * cover the rewards
     */
    pub fn adjust_rewards_if_needed(
        &self,
        y: u64,
        total_eligible_delegation: u64,
        pool_reward_custody_balance: u64,
    ) -> Result<(u64, u64)> {
        Ok((0, 0))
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
