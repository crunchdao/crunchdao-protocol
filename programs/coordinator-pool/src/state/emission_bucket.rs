use {anchor_lang::prelude::*, std::cmp::min};

use crate::{
    constants::MAX_COORDINATORS,
    errors::CoordinatorPoolError,
    state::coordinator_pool::{AdvanceEpochParams, CoordinatorPoolData},
    state::season::Season,
    types::FRAC_64_MULTIPLIER,
    utils::utils::ratio_scaled,
};

#[derive(Copy, Clone)]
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

pub fn calculate_coordinator_emission_buckets(
    coordinator_pool_data: &CoordinatorPoolData,
    params: &AdvanceEpochParams,
    season: &Season,
) -> [Option<EmissionBuckets>; MAX_COORDINATORS] {
    let mut coordinator_emissions: [Option<EmissionBuckets>; MAX_COORDINATORS] =
        [None; MAX_COORDINATORS];

    let coordinator_base_emissions = calculate_base_emission(
        coordinator_pool_data,
        params.max_effective_stake,
        params.coordinator_min_active_stake,
        params.base_emission,
    );

    // now get the season emissions
    let coordinator_season_emissions = calculate_season_emission(
        coordinator_pool_data,
        params.max_effective_stake,
        params.coordinator_min_active_stake,
        season,
    );

    // combine into total emissions per coordinator
    let mut coordinator_total_emissions = [0_u64; MAX_COORDINATORS];
    for coordinator_index in 0..MAX_COORDINATORS {
        coordinator_total_emissions[coordinator_index] = coordinator_base_emissions
            [coordinator_index]
            + coordinator_season_emissions[coordinator_index];
    }

    for coordinator_index in 0..MAX_COORDINATORS {
        if (coordinator_total_emissions[coordinator_index] == 0) {
            continue;
        }

        let emissions_config =
            coordinator_pool_data.coordinator_emissions_config[coordinator_index];

        coordinator_emissions[coordinator_index] = Some(fill_emission_buckets(
            true,
            coordinator_total_emissions[coordinator_index],
            params.coordinator_fund_pct,
            params.staker_fund_pct,
            emissions_config.staker_pct,
            emissions_config.coordinator_pct,
            emissions_config.crunch_fund_pct,
        ));
    }
    coordinator_emissions
}

pub fn calculate_base_emission(
    coordinator_pool_data: &CoordinatorPoolData,
    max_effective_stake: u64,
    min_active_stake: u64,
    base_emission: u64,
) -> [u64; MAX_COORDINATORS] {
    let (tes, ces) = calculate_tes_and_ces(coordinator_pool_data, max_effective_stake);
    let mut coordinator_emissions = [0_u64; MAX_COORDINATORS];
    for coordinator_index in 0..MAX_COORDINATORS {
        // skip if coordinator is not set
        if coordinator_pool_data.coordinators[coordinator_index] == Pubkey::default() {
            continue;
        }
        // don't emit to inactive coordinators
        if !coordinator_pool_data.is_active_coordinator(coordinator_index, min_active_stake) {
            continue;
        }
        coordinator_emissions[coordinator_index] =
            calculate_coordinator_emission(tes, ces[coordinator_index], base_emission);
    }
    return coordinator_emissions;
}

pub fn calculate_season_emission(
    coordinator_pool_data: &CoordinatorPoolData,
    max_effective_stake: u64,
    min_active_stake: u64,
    season: &Season,
) -> [u64; MAX_COORDINATORS] {
    let mut coordinator_emissions = [0_u64; MAX_COORDINATORS];
    for coordinator_index in 0..MAX_COORDINATORS {
        if coordinator_pool_data.coordinators[coordinator_index] == Pubkey::default() {
            continue;
        }
    }
    return coordinator_emissions;
}
pub fn calculate_coordinator_emission(tes: u64, ces: u64, emission: u64) -> u64 {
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
    let base_emission_for_coordinator = calculate_coordinator_emission(tes, ces, base_emission);

    let mut season_emission_for_coordinator = 0;
    if is_active_coordinator {
        season_emission_for_coordinator = calculate_coordinator_emission(tes, ces, season_emission);
    }
    base_emission_for_coordinator + season_emission_for_coordinator
}

pub fn fill_emission_buckets(
    is_active_coordinator: bool,
    coordinator_total_emission: u64,
    coordinator_fund_pct: u64,
    staker_fund_pct: u64,
    staker_pct: u64,
    coordinator_pct: u64,
    crunch_fund_pct: u64,
) -> EmissionBuckets {
    //partition emissions according to coordinator config
    let staker_emission =
        coordinator_total_emission as u128 * staker_pct as u128 / FRAC_64_MULTIPLIER as u128;

    let coordinator_emission =
        coordinator_total_emission as u128 * coordinator_pct as u128 / FRAC_64_MULTIPLIER as u128;

    //this is DAO governed percentage of coordinator and staker emissions
    let coordinator_fund =
        coordinator_emission as u128 * coordinator_fund_pct as u128 / FRAC_64_MULTIPLIER as u128;

    let staker_fund =
        staker_emission as u128 * staker_fund_pct as u128 / FRAC_64_MULTIPLIER as u128;

    let coordinator_emission = coordinator_emission
        .checked_sub(coordinator_fund)
        .ok_or_else(|| error!(CoordinatorPoolError::GenericUnderflow));
    let staker_emission = staker_emission
        .checked_sub(staker_fund)
        .ok_or_else(|| error!(CoordinatorPoolError::GenericUnderflow));

    if !is_active_coordinator {
        return EmissionBuckets {
            coordinator_fund: 0,
            staker_fund: 0,
            crunch_fund: 0,
            coordinator_emission: coordinator_emission.unwrap() as u64,
            staker_emission: staker_emission.unwrap() as u64,
        };
    }

    //and partition to crunch fund
    let crunch_fund =
        coordinator_total_emission as u128 * crunch_fund_pct as u128 / FRAC_64_MULTIPLIER as u128;

    EmissionBuckets {
        coordinator_fund: coordinator_fund as u64,
        staker_fund: staker_fund as u64,
        crunch_fund: crunch_fund as u64,
        coordinator_emission: coordinator_emission.unwrap() as u64,
        staker_emission: staker_emission.unwrap() as u64,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::{CRUNCH_DECIMALS_MULTIPLIER, MAX_EVENTS};
    use crate::state::coordinator_pool::{
        CoordinatorEmissionConfig, CoordinatorPoolData, DelegationState,
    };
    use crate::state::event::Event;
    use crate::state::fund_budget::FundBudget;
    use anchor_lang::prelude::Pubkey;

    fn setup_pool_and_delegation_for_emission_test() -> CoordinatorPoolData {
        let mut pool_data = CoordinatorPoolData {
            last_updated_epoch: 0,
            claimable_rewards: 0,
            coordinators: [Pubkey::default(); MAX_COORDINATORS],
            del_state: [DelegationState::default(); MAX_COORDINATORS],
            self_del_state: [DelegationState::default(); MAX_COORDINATORS],
            coordinator_emissions_config: [CoordinatorEmissionConfig::default(); MAX_COORDINATORS],
            fund_budget: [FundBudget::default(); MAX_COORDINATORS],
            events: [Event::default(); MAX_EVENTS],
            num_events: 0,
        };

        // First coordinator goes over max effective stake
        // self=4M, other=4M -> CES=min(max_effective_stake=4M, other + min(self, other))
        // CES = min(4M, 4M + min(4M, 4M)) = min(4M, 8M) = 4M (capped at max_effective_stake)
        pool_data.coordinators[0] = Pubkey::new_unique();
        pool_data.self_del_state[0].total_delegation = 4_000_000;
        pool_data.del_state[0].total_delegation = 4_000_000;

        // First coordinator stays below max effective stake, but other stake is below self stake
        // so self stake is not entirely effective
        // self=3M, other=1M -> CES = min(4M, 1M + min(3M, 1M)) = min(4M, 2M) = 2M
        pool_data.coordinators[1] = Pubkey::new_unique();
        pool_data.self_del_state[1].total_delegation = 3_000_000;
        pool_data.del_state[1].total_delegation = 1_000_000;

        // Third coordinator: self stake is below other stake, so self stake is entirely effective
        // self=1M, other=2M -> CES = min(4M, 2M + min(1M, 2M)) = min(4M, 3M) = 3M
        pool_data.coordinators[2] = Pubkey::new_unique();
        pool_data.self_del_state[2].total_delegation = 1_000_000;
        pool_data.del_state[2].total_delegation = 2_000_000;

        pool_data
    }

    #[test]
    fn test_calculate_tes_and_ces() {
        let pool_data = setup_pool_and_delegation_for_emission_test();
        let (tes, ces) = calculate_tes_and_ces(&pool_data, 4_000_000);
        assert_eq!(ces[0], 4_000_000);
        assert_eq!(ces[1], 2_000_000);
        assert_eq!(ces[2], 3_000_000);
        assert_eq!(tes, 9_000_000);
    }

    #[test]
    fn test_calculate_coordinator_emission() {
        let pool_data = setup_pool_and_delegation_for_emission_test();
        let (tes, ces) = calculate_tes_and_ces(&pool_data, 4_000_000);
        // Coordinator 0 has CES=4M, TES=9M, so ratio is 4/9
        // Emission for coordinator 0 should be: 100_000 * (4/9) ≈ 44,444 CRNCH
        let coordinator_emission =
            calculate_coordinator_emission(tes, ces[0], 100_000 * CRUNCH_DECIMALS_MULTIPLIER);
        assert_eq!(coordinator_emission, 44444444400);
    }

    #[test]
    fn test_calculate_coordinator_total_emission() {
        let pool_data = setup_pool_and_delegation_for_emission_test();

        let coordinator_min_activation_self_stake = 2_000_000;
        let coordinator_min_active_stake = 2_000_000;
        let (tes, ces) = calculate_tes_and_ces(&pool_data, 4_000_000);

        let base_emission = 100_000 * CRUNCH_DECIMALS_MULTIPLIER;
        let season_emission = 200_000 * CRUNCH_DECIMALS_MULTIPLIER;

        // Coordinator 2: self_stake=1M (below min_activation_self_stake=2M)
        let is_active_2 = pool_data.del_state[2].total_delegation > coordinator_min_active_stake;
        let emission_for_coordinator_2 = if pool_data.self_del_state[2].total_delegation
            < coordinator_min_activation_self_stake
        {
            0
        } else {
            calculate_coordinator_total_emission(
                is_active_2,
                tes,
                ces[2],
                base_emission,
                season_emission,
            )
        };

        //below coordinator_min_activation_self_stake, so should be 0
        assert_eq!(emission_for_coordinator_2, 0);

        // Coordinator 1: self_stake=3M (above min), but not active (other_stake=1M < min_active=2M)
        let is_active_1 = pool_data.del_state[1].total_delegation > coordinator_min_active_stake;
        let emission_for_coordinator_1 = calculate_coordinator_total_emission(
            is_active_1,
            tes,
            ces[1],
            base_emission,
            season_emission,
        );
        //over min activation self stake but not active coordinator
        //only base emission
        assert_eq!(emission_for_coordinator_1, 22222222200); //100_000 * 2/9

        // Coordinator 0: self_stake=4M (above min), and active (other_stake=4M > min_active=2M)
        let is_active_0 = pool_data.del_state[0].total_delegation > coordinator_min_active_stake;
        let emission_for_coordinator_0 = calculate_coordinator_total_emission(
            is_active_0,
            tes,
            ces[0],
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
        let pool_data = setup_pool_and_delegation_for_emission_test();

        let coordinator_index = 0;
        let coordinator_total_emission = 90_000 * CRUNCH_DECIMALS_MULTIPLIER; //90_000_000_000
        let coordinator_fund_pct = 300_000_000; //30%
        let staker_fund_pct = 100_000_000; //10%
        let coordinator_min_active_stake = 2_000_000;

        let staker_pct = CoordinatorEmissionConfig::default().staker_pct;
        let coordinator_pct = CoordinatorEmissionConfig::default().coordinator_pct;
        let crunch_fund_pct = CoordinatorEmissionConfig::default().crunch_fund_pct;

        let buckets = fill_emission_buckets(
            true,
            coordinator_total_emission,
            coordinator_fund_pct,
            staker_fund_pct,
            staker_pct,
            coordinator_pct,
            crunch_fund_pct,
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
