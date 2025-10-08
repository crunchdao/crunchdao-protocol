use {
    super::event::{CoordinatorEventData, Event},
    crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        errors::StakingPoolError,
        utils::{
            clock::time_to_epoch,
            types::{frac64, BoolArray, FRAC_64_MULTIPLIER_U128},
        },
    },
    anchor_lang::prelude::*,
    borsh::BorshSchema,
    bytemuck::{Pod, Zeroable},
    //publisher_caps::{PublisherCaps, MAX_CAPS},
    //staking::state::positions::{PositionState, TargetWithParameters}, TODO: add back later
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
    pub fn from_delegation_data(
        self_delegation: u64,
        other_delegation: u64,
        coordinator_cap: u64,
    ) -> Self {
        let self_eligible_delegation = min(coordinator_cap, self_delegation);
        let other_eligible_delegation =
            min(coordinator_cap - self_eligible_delegation, other_delegation);
        Self {
            self_delegation,
            other_delegation,
            self_eligible_delegation,
            other_eligible_delegation,
        }
    }

    pub fn get_reward_ratios(&self) -> Result<RewardRatios> {
        let self_reward_ratio: frac64 = (FRAC_64_MULTIPLIER_U128
            * u128::from(self.self_eligible_delegation))
        .checked_div(u128::from(self.self_delegation))
        .unwrap_or(0)
        .try_into()?;
        let other_reward_ratio: frac64 = (FRAC_64_MULTIPLIER_U128
            * u128::from(self.other_eligible_delegation))
        .checked_div(u128::from(self.other_delegation))
        .unwrap_or(0)
        .try_into()?;
        Ok(RewardRatios {
            self_reward_ratio,
            other_reward_ratio,
        })
    }

    pub fn get_total_eligible_delegation(&self) -> u64 {
        self.self_eligible_delegation + self.other_eligible_delegation
    }
}

#[account(zero_copy)]
#[repr(C)]
pub struct StakingPoolData {
    pub last_updated_epoch: u64,
    pub claimable_rewards: u64, /* an upper bound on the number of claimable rewards,
                                 * those are rewards that have been computed but not
                                 * withdrawn from the pool_reward_custody */
    pub coordinators: [Pubkey; MAX_COORDINATORS],
    pub coordinator_stake_accounts: [Pubkey; MAX_COORDINATORS],
    pub del_state: [DelegationState; MAX_COORDINATORS],
    pub self_del_state: [DelegationState; MAX_COORDINATORS],
    pub events: [Event; MAX_EVENTS],
    pub num_events: u64,
}

impl StakingPoolData {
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
        // positions: &staking::state::positions::DynamicPositionArray, TODO: add back later
        coordinator: &Pubkey,
        current_epoch: u64,
    ) -> Result<(frac64, frac64)> {
        Ok((0, 0))
    }

    pub fn advance(
        &mut self,
        // publisher_caps: &PublisherCaps, TODO: add back later
        y: frac64,
        current_epoch: u64,
        pool_reward_custody_balance: u64,
    ) -> Result<()> {
        Ok(())
    }

    pub fn create_reward_events_for_coordinator(
        &mut self,
        epoch_from: u64,
        epoch_to: u64,
        coordinator_index: usize,
        reward_ratios: RewardRatios,
    ) -> Result<()> {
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
            return err!(StakingPoolError::InvalidCoordinator);
        }

        for i in 0..MAX_COORDINATORS {
            if self.coordinators[i] == *coordinator {
                return Ok(i);
            }
        }
        err!(StakingPoolError::CoordinatorNotFound)
    }

    pub fn add_delegation(
        &mut self,
        coordinator: &Pubkey,
        stake_account_positions_key: &Pubkey,
        amount: u64,
        current_epoch: u64,
    ) -> Result<()> {
        let index = self.get_coordinator_index(coordinator)?;
        self.assert_up_to_date(current_epoch)?;

        let amount_i64: i64 = amount.try_into()?;

        if stake_account_positions_key == &self.coordinator_stake_accounts[index] {
            self.self_del_state[index].delta_delegation += amount_i64;
        } else {
            self.del_state[index].delta_delegation += amount_i64;
        }
        Ok(())
    }

    pub fn remove_delegation(
        &mut self,
        coordinator: &Pubkey,
        stake_account_positions_key: &Pubkey,
        amount: u64,
        // position_state: PositionState, TODO: add back later
        current_epoch: u64,
    ) -> Result<()> {
        Ok(())
    }

    pub fn assert_up_to_date(&self, current_epoch: u64) -> Result<()> {
        require_eq!(
            self.last_updated_epoch,
            current_epoch,
            StakingPoolError::OutdatedCoordinatorAccounting
        );
        Ok(())
    }
}

#[account]
#[derive(BorshSchema)]
pub struct StakingPoolConfig {
    pub pool_data: Pubkey,
    pub reward_program_authority: Pubkey,
    pub pyth_token_mint: Pubkey,
    pub y: frac64,
    pub slash_custody: Pubkey,
}

impl StakingPoolConfig {
    pub const LEN: usize = 1000;
}
