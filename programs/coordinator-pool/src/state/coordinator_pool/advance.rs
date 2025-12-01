use {
    crate::{constants::MAX_COORDINATORS, errors::CoordinatorPoolError, state::season::Season},
    anchor_lang::prelude::*,
    std::{cmp::min, convert::TryInto},
};

use super::CoordinatorPoolData;
use super::DelegationState;

pub struct AdvancedEpochParams {
    pub current_epoch: u64,
    pub season: Season,
    pub max_effective_stake: u64,
}

impl CoordinatorPoolData {
    fn calculate_tes_and_ces(&self, max_effective_stake: u64) -> (u64, [u64; MAX_COORDINATORS]) {
        let mut ces_per_coordinator = [0_u64; MAX_COORDINATORS];
        let mut tes = 0;

        for coordinator_index in 0..MAX_COORDINATORS {
            if self.coordinators[coordinator_index] == Pubkey::default() {
                continue;
            }

            let self_stake = self.self_del_state[coordinator_index].total_delegation;
            let other_stake = self.del_state[coordinator_index].total_delegation;
            ces_per_coordinator[coordinator_index] = min(
                max_effective_stake,
                other_stake + min(self_stake, other_stake),
            );
            tes += ces_per_coordinator[coordinator_index];
        }

        (tes, ces_per_coordinator)
    }

    pub fn advance(&mut self, params: AdvancedEpochParams) -> Result<()> {
        let current_epoch = params.current_epoch;
        let season = params.season;
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = 1; //for now we just do one epoch for simplicitycurrent_epoch - self.last_updated_epoch;
        let (tes, ces) = self.calculate_tes_and_ces(params.max_effective_stake);

        // Now fold the delta_delegation into the total_delegation for the next epoch
        self.advance_delta_delegation()?;

        self.claimable_rewards += season.epoch_emission;
        self.num_events += epochs_passed;
        self.last_updated_epoch = current_epoch;

        Ok(())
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
}
