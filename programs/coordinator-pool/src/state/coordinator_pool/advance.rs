use shared::coordinator;

use crate::{types::FRAC_64_MULTIPLIER, utils::utils::ratio_scaled};

use {
    crate::{constants::MAX_COORDINATORS, errors::CoordinatorPoolError, state::season::Season},
    anchor_lang::prelude::*,
    std::{cmp::min, convert::TryInto},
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

    fn calculate_base_emission_shares(
        &self,
        tes: u64,
        ces: u64,
        base_emission: u64,
        coordinator_fund_pct: u64,
        staker_fund_pct: u64,
    ) -> (u64, u64) {
        let coordinator_ratio = ratio_scaled(ces, tes) as u64;
        let coordinator_base_emission =
            (base_emission as u128 * coordinator_ratio as u128 / FRAC_64_MULTIPLIER as u128) as u64;

        let base_coordinator_share = (coordinator_base_emission as u128
            * coordinator_fund_pct as u128
            / FRAC_64_MULTIPLIER as u128) as u64;
        let base_staker_share = (coordinator_base_emission as u128 * staker_fund_pct as u128
            / FRAC_64_MULTIPLIER as u128) as u64;

        (base_coordinator_share, base_staker_share)
    }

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

            let (base_coordinator_share, base_staker_share) = self.calculate_base_emission_shares(
                tes,
                ces[coordinator_index],
                params.base_emission,
                params.coordinator_fund_pct,
                params.staker_fund_pct,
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
mod tests {
    use super::*;
    use crate::{
        constants::{MAX_COORDINATORS, MAX_EVENTS},
        state::event::Event,
        types::CRUNCH_DECIMALS_MULTIPLIER,
    };

    fn setup_pool_and_delegation() -> CoordinatorPoolData {
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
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
    fn test_calculate_tes_and_ces() {
        let pool_data = setup_pool_and_delegation();
        let (tes, ces) = pool_data.calculate_tes_and_ces(4_000_000);
        assert_eq!(ces[0], 4_000_000);
        assert_eq!(ces[1], 2_000_000);
        assert_eq!(ces[2], 3_000_000);
        assert_eq!(tes, 9_000_000);
    }

    #[test]
    fn test_base_emmision_partition() {
        let pool_data = setup_pool_and_delegation();
        // 10% = 0.1 * FRAC_64_MULTIPLIER = 100_000_000
        // 50% = 0.5 * FRAC_64_MULTIPLIER = 500_000_000
        let (coordinator_base_emission, staker_base_emission) = pool_data
            .calculate_base_emission_shares(
                8_000_000,
                4_000_000,
                100_000 * CRUNCH_DECIMALS_MULTIPLIER,
                100_000_000, // 10%
                500_000_000, // 50%
            );
        assert_eq!(coordinator_base_emission, 5_000 * CRUNCH_DECIMALS_MULTIPLIER);
        assert_eq!(staker_base_emission, 25_000 * CRUNCH_DECIMALS_MULTIPLIER);
    }
}
