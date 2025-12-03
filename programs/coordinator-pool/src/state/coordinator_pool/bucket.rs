use crate::{types::FRAC_64_MULTIPLIER, utils::utils::ratio_scaled};

use {
    crate::{constants::MAX_COORDINATORS, errors::CoordinatorPoolError},
    anchor_lang::prelude::*,
    std::cmp::min,
};

use super::CoordinatorPoolData;

pub struct EmissionBuckets {
    pub coordinator_fund: u64,
    pub staker_fund: u64,
    pub crunch_fund: u64,
    pub coordinator_emission: u64,
    pub staker_emission: u64,
}

impl CoordinatorPoolData {
    pub(super) fn calculate_tes_and_ces(
        &self,
        max_effective_stake: u64,
    ) -> (u64, Box<[u64; MAX_COORDINATORS]>) {
        let mut ces_per_coordinator = Box::new([0_u64; MAX_COORDINATORS]);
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

    pub(super) fn calculate_coordinator_total_emission(
        &self,
        coordinator_index: usize,
        coordinator_min_activation_selfstake: u64,
        coordinator_min_active_stake: u64,
        tes: u64,
        ces: &[u64; MAX_COORDINATORS],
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

    pub(super) fn fill_emission_buckets(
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
}

#[cfg(test)]
mod tests {
    use super::super::advance::tests::setup_pool_and_delegation;
    use crate::types::CRUNCH_DECIMALS_MULTIPLIER;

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
            &ces,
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
            &ces,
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
            &ces,
            base_emission,
            season_emission,
        );
        //over min activation self stake, and active coordinator
        assert_eq!(
            emission_for_coordinator_0,
            133333333200 //300_000 * 4/9
        );
    }

    #[test]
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

        //assert total emissions used
        let total_used = buckets.crunch_fund
            + buckets.coordinator_fund
            + buckets.staker_fund
            + buckets.coordinator_emission
            + buckets.staker_emission;

        assert_eq!(total_used, coordinator_total_emission);
    }
}
