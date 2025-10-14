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
        Ok((0, 0))
    }

    pub fn advance(
        &mut self,
        y: frac64,
        current_epoch: u64,
        pool_reward_custody_balance: u64,
        season: &Season,
    ) -> Result<()> {
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = current_epoch - self.last_updated_epoch;
        let mut i = 0;

        let mut total_eligible_delegation: u64 = 0;

        // Initially we only pay for seasons
        while i < season.coordinators.len() {}

        self.claimable_rewards += adjusted_rewards_to_be_distributed;

        self.num_events += epochs_passed;
        self.last_updated_epoch = current_epoch;
        /*
               while i < MAX_COORDINATORS && self.coordinators[i] != Pubkey::default() {
                   let cap_index = 10000; // TODO: change this to the actual cap index

                   // create the reward event for last_updated_epoch using current del_state before
                   // updating which corresponds to del_state at the last_updated_epoch
                   let eligible_delegation_data = EligibleDelegationData::from_delegation_data(
                       self.self_del_state[i].total_delegation,
                       self.del_state[i].total_delegation,
                   );

                   self.create_reward_events_for_coordinator(
                       self.last_updated_epoch,
                       self.last_updated_epoch + 1,
                       i,
                       eligible_delegation_data.get_reward_ratios()?,
                   )?;
                   total_eligible_delegation += eligible_delegation_data.get_total_eligible_delegation();

                   // update del_state by mergeing delta delegation
                   self.del_state[i] = DelegationState {
                       total_delegation: (TryInto::<i64>::try_into(self.del_state[i].total_delegation)?
                           + self.del_state[i].delta_delegation)
                           .try_into()?,
                       delta_delegation: 0,
                   };

                   // update self_del_state by mergeing self_delta delegation
                   self.self_del_state[i] = DelegationState {
                       total_delegation: (TryInto::<i64>::try_into(
                           self.self_del_state[i].total_delegation,
                       )? + self.self_del_state[i].delta_delegation)
                           .try_into()?,
                       delta_delegation: 0,
                   };

                   // for every event that was missed, create a reward event using del_state after update
                   // which corresponds to the del_state of all the epochs after last_updated_epoch
                   let eligible_delegation_data = EligibleDelegationData::from_delegation_data(
                       self.self_del_state[i].total_delegation,
                       self.del_state[i].total_delegation,
                   );
                   self.create_reward_events_for_coordinator(
                       self.last_updated_epoch + 1,
                       current_epoch,
                       i,
                       eligible_delegation_data.get_reward_ratios()?,
                   )?;
                   total_eligible_delegation +=
                       eligible_delegation_data.get_total_eligible_delegation() * (epochs_passed - 1);
                   i += 1;
               }

               let (adjusted_y, adjusted_rewards_to_be_distributed) = self.adjust_rewards_if_needed(
                   y,
                   total_eligible_delegation,
                   pool_reward_custody_balance,
               )?;
               for epoch in self.last_updated_epoch..current_epoch {
                   let event =
                       self.get_event_mut((self.num_events + epoch - self.last_updated_epoch).try_into()?);
                   event.epoch = epoch;
                   event.y = adjusted_y;
               }
               self.claimable_rewards += adjusted_rewards_to_be_distributed;

               self.num_events += epochs_passed;
               self.last_updated_epoch = current_epoch;
        */
        Ok(())
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        epoch_from: u64,
        epoch_to: u64,
        coordinator_index: usize,
        reward_ratios: RewardRatios,
    ) -> Result<()> {
        for epoch in epoch_from..epoch_to {
            self.get_event_mut((self.num_events + epoch - self.last_updated_epoch).try_into()?)
                .event_data[coordinator_index] = CoordinatorEventData {
                self_reward_ratio: reward_ratios.self_reward_ratio,
                other_reward_ratio: reward_ratios.other_reward_ratio,
                delegation_fee: 0, // TODO: implement delegation fee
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
