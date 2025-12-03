use crate::{
    state::coordinator_pool::CoordinatorPoolData, types::FRAC_64_MULTIPLIER,
    utils::utils::ratio_scaled,
};

use {
    crate::{constants::MAX_COORDINATORS, errors::CoordinatorPoolError},
    anchor_lang::prelude::*,
    std::cmp::min,
};

pub struct EmissionBuckets {
    pub coordinator_fund: u64,
    pub staker_fund: u64,
    pub crunch_fund: u64,
    pub coordinator_emission: u64,
    pub staker_emission: u64,
}

pub fn calculate_tes_and_ces(
    coordinator_pool_data: &CoordinatorPoolData,
    max_effective_stake: u64,
) -> (u64, [u64; MAX_COORDINATORS]) {
    let mut ces_per_coordinator = [0_u64; MAX_COORDINATORS];
    let mut tes = 0;

    for coordinator_index in 0..MAX_COORDINATORS {
        if coordinator_pool_data.coordinators[coordinator_index] == Pubkey::default() {
            continue;
        }

        let self_stake = coordinator_pool_data.self_del_state[coordinator_index].total_delegation;
        let other_stake = coordinator_pool_data.del_state[coordinator_index].total_delegation;
        ces_per_coordinator[coordinator_index] = min(
            max_effective_stake,
            other_stake + min(self_stake, other_stake),
        );
        tes += ces_per_coordinator[coordinator_index];
    }

    (tes, ces_per_coordinator)
}

fn calculate_coordinator_emission(tes: u64, ces: u64, emission: u64) -> u64 {
    let coordinator_ratio = ratio_scaled(ces, tes) as u64;
    let coordinator_emission =
        (emission as u128 * coordinator_ratio as u128 / FRAC_64_MULTIPLIER as u128) as u64;
    coordinator_emission
}

pub fn calculate_coordinator_total_emission(
    is_active_coordinator: bool,
    tes: u64,
    ces: u64,
    base_emission: u64,
    season_emission: u64,
) -> u64 {
    let mut total_emission = calculate_coordinator_emission(tes, ces, base_emission);

    if is_active_coordinator {
        let coordinator_season_stake = calculate_coordinator_emission(tes, ces, season_emission);
        total_emission += coordinator_season_stake;
    }
    total_emission
}

#[cfg(test)]
mod tests {
    use crate::types::CRUNCH_DECIMALS_MULTIPLIER;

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
