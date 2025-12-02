use crate::{
    state::{coordinator_pool::CoordinatorEmissionConfig, season},
    types::FRAC_64_MULTIPLIER,
    utils::utils::ratio_scaled,
};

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

    fn calculate_coordinator_emission(&self, tes: u64, ces: u64, emission: u64) -> u64 {
        let coordinator_ratio = ratio_scaled(ces, tes) as u64;
        let coordinator_emission =
            (emission as u128 * coordinator_ratio as u128 / FRAC_64_MULTIPLIER as u128) as u64;
        coordinator_emission
    }

    fn is_active_coordinator(
        &self,
        coordinator_index: usize,
        coordinator_min_active_stake: u64,
    ) -> bool {
        let delegated_stake = self.del_state[coordinator_index].total_delegation;
        delegated_stake > coordinator_min_active_stake
    }

    fn calculate_coordinator_total_emission(
        &self,
        coordinator_index: usize,
        coordinator_min_activation_selfstake: u64,
        coordinator_min_active_stake: u64,
        tes: u64,
        ces: [u64; MAX_COORDINATORS],
        base_emission: u64,
        season_emission: u64,
    ) -> u64 {
        let self_stake = self.self_del_state[coordinator_index].total_delegation;
        if self_stake < coordinator_min_activation_selfstake {
            return 0;
        }

        let mut total_emission =
            self.calculate_coordinator_emission(tes, ces[coordinator_index], base_emission);

        if self.is_active_coordinator(coordinator_index, coordinator_min_active_stake) {
            let coordinator_season_stake =
                self.calculate_coordinator_emission(tes, ces[coordinator_index], season_emission);
            total_emission += coordinator_season_stake;
        }
        total_emission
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
    fn test_calculate_tes_and_ces() {
        let pool_data = setup_pool_and_delegation();
        let (tes, ces) = pool_data.calculate_tes_and_ces(4_000_000);
        assert_eq!(ces[0], 4_000_000);
        assert_eq!(ces[1], 2_000_000);
        assert_eq!(ces[2], 3_000_000);
        assert_eq!(tes, 9_000_000);
    }

    #[test]
    fn test_calculate_coordinator_emission() {
        let pool_data = setup_pool_and_delegation();
        // 10% = 0.1 * FRAC_64_MULTIPLIER = 100_000_000
        // 50% = 0.5 * FRAC_64_MULTIPLIER = 500_000_000
        let coordinator_emission = pool_data.calculate_coordinator_emission(
            8_000_000,
            4_000_000,
            100_000 * CRUNCH_DECIMALS_MULTIPLIER,
        );
        assert_eq!(coordinator_emission, 50_000 * CRUNCH_DECIMALS_MULTIPLIER);
    }

    #[test]
    fn test_is_active_coordinator() {
        let pool_data = setup_pool_and_delegation();
        let coordinator_min_active_stake = 2_000_000;
        assert!(pool_data.is_active_coordinator(0, coordinator_min_active_stake));
        assert!(!pool_data.is_active_coordinator(1, coordinator_min_active_stake));
    }

    #[test]
    fn test_calculate_coordinator_total_emission() {
        let pool_data = setup_pool_and_delegation();

        let coordinator_min_activation_self_stake = 2_000_000;
        let coordinator_min_active_stake = 2_000_000;
        let (tes, ces) = pool_data.calculate_tes_and_ces(4_000_000);

        let base_emission = 100_000 * CRUNCH_DECIMALS_MULTIPLIER;
        let season_emission = 200_000 * CRUNCH_DECIMALS_MULTIPLIER;

        let emission_for_coordinator_2 = pool_data.calculate_coordinator_total_emission(
            2,
            coordinator_min_activation_self_stake,
            coordinator_min_active_stake,
            tes,
            ces,
            base_emission,
            season_emission,
        );

        //below coordinator_min_activation_self_stake, so should be 0
        assert_eq!(emission_for_coordinator_2, 0);

        let emission_for_coordinator_1 = pool_data.calculate_coordinator_total_emission(
            1,
            coordinator_min_activation_self_stake,
            coordinator_min_active_stake,
            tes,
            ces,
            base_emission,
            season_emission,
        );
        //over min activation self stake but not active coordinator
        //only base emission
        assert_eq!(emission_for_coordinator_1, 22222222200); //100_000 * 2/9

        let emission_for_coordinator_0 = pool_data.calculate_coordinator_total_emission(
            0,
            coordinator_min_activation_self_stake,
            coordinator_min_active_stake,
            tes,
            ces,
            base_emission,
            season_emission,
        );
        //over min activation self stake, and active coordinator
        assert_eq!(
            emission_for_coordinator_0,
            133333333200 //300_000 * 4/9
        );
    }

    fn test_fill_emission_buckets() {
        let pool_data = setup_pool_and_delegation();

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
    }
}
