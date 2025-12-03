use {
    crate::{constants::MAX_COORDINATORS, errors::CoordinatorPoolError, state::season::Season},
    anchor_lang::prelude::*,
    std::convert::TryInto,
};

use super::CoordinatorPoolData;
use super::DelegationState;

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

pub struct EmissionBuckets {
    pub coordinator_fund: u64,
    pub staker_fund: u64,
    pub crunch_fund: u64,
    pub coordinator_emission: u64,
    pub staker_emission: u64,
}

impl CoordinatorPoolData {
    pub fn advance(&mut self, params: AdvanceEpochParams) -> Result<()> {
        let current_epoch = params.current_epoch;
        let season = params.season;
        require_gt!(
            current_epoch,
            self.last_updated_epoch,
            CoordinatorPoolError::PoolDataAlreadyUpToDate
        );

        let epochs_passed = 1; //for now we just do one epoch for simplicitycurrent_epoch - self.last_updated_epoch;
        let (tes, ces) = self.calculate_tes_and_ces(params.max_effective_stake);

        for coordinator_index in 0..MAX_COORDINATORS {
            if self.coordinators[coordinator_index] == Pubkey::default() {
                continue;
            }

            let emission_for_coordinator = self.calculate_coordinator_total_emission(
                coordinator_index,
                params.coordinator_min_activation_selfstake,
                params.coordinator_min_active_stake,
                tes,
                ces,
                params.base_emission,
                season.epoch_emission,
            );
            if emission_for_coordinator == 0 {
                continue;
            }

            let _coordinator_buckets = self.fill_emission_buckets(
                coordinator_index,
                emission_for_coordinator,
                params.coordinator_fund_pct,
                params.staker_fund_pct,
                params.coordinator_min_active_stake,
            );
        }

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

#[cfg(test)]
pub(super) mod tests {

    use super::super::CoordinatorEmissionConfig;
    use super::*;
    use crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        state::event::Event,
    };

    pub fn setup_pool_and_delegation() -> CoordinatorPoolData {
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
}
