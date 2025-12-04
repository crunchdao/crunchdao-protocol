use anchor_lang::prelude::*;

use crate::{
    errors::CoordinatorPoolError,
    state::coordinator_pool::{AdvanceEpochParams, CoordinatorPoolData},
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

/// Calculate emission bucket for a single coordinator
/// This approach avoids large heap allocations by processing one coordinator at a time
pub fn calculate_coordinator_emission_bucket(
    coordinator_pool_data: &CoordinatorPoolData,
    coordinator_index: usize,
    base_total_effective_stake: u64,
    coordinator_effective_stake: u64,
    season_total_effective_stake: u64,
    season_emission: u64,
    params: &AdvanceEpochParams,
) -> Option<EmissionBuckets> {
    if coordinator_pool_data.coordinators[coordinator_index] == Pubkey::default() {
        return None;
    }

    let is_active = coordinator_pool_data.is_active_coordinator(
        coordinator_index,
        params.coordinator_min_active_stake,
        params.coordinator_min_activation_selfstake,
    );

    // Calculate base emission only if coordinator is active
    let base_emission = if is_active {
        calculate_coordinator_emission(
            base_total_effective_stake,
            coordinator_effective_stake,
            params.base_emission,
        )
    } else {
        0
    };

    // Calculate season emission proportionally based on effective stake
    // Don't process the season if there is no effective stake, no emission etc as
    // that means there is no active season.
    let season_emission = if is_active
        && season_total_effective_stake > 0
        && coordinator_effective_stake > 0
        && season_emission > 0
    {
        calculate_coordinator_emission(
            season_total_effective_stake,
            coordinator_effective_stake,
            season_emission,
        )
    } else {
        0
    };

    let total_emission = base_emission + season_emission;
    msg!(
        "Coordinator {}: total_emission={}",
        coordinator_index,
        total_emission
    );
    if total_emission == 0 {
        return None;
    }

    let emissions_config = coordinator_pool_data.coordinator_emissions_config[coordinator_index];

    Some(fill_emission_buckets(
        is_active,
        total_emission,
        params.coordinator_fund_pct,
        params.staker_fund_pct,
        emissions_config.staker_pct,
        emissions_config.coordinator_pct,
        emissions_config.crunch_fund_pct,
    ))
}

pub fn calculate_coordinator_emission(tes: u64, ces: u64, emission: u64) -> u64 {
    let coordinator_ratio = ratio_scaled(ces, tes) as u64;
    (emission as u128 * coordinator_ratio as u128 / FRAC_64_MULTIPLIER as u128) as u64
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
    use crate::constants::{CRUNCH_DECIMALS_MULTIPLIER, MAX_COORDINATORS, MAX_EVENTS};
    use crate::state::coordinator_pool::{
        CoordinatorEmissionConfig, CoordinatorPoolData, DelegationState,
    };
    use crate::state::event::Event;
    use crate::state::fund_budget::FundBudget;
    use anchor_lang::prelude::Pubkey;

    #[test]
    fn test_fill_emission_buckets() {
        let coordinator_total_emission = 90_000 * CRUNCH_DECIMALS_MULTIPLIER; //90_000_000_000
        let coordinator_fund_pct = 300_000_000; //30%
        let staker_fund_pct = 100_000_000; //10%

        let coordinator_pct = CoordinatorEmissionConfig::default().coordinator_pct; // 50%
        let staker_pct = CoordinatorEmissionConfig::default().staker_pct; // 40%
        let crunch_fund_pct = CoordinatorEmissionConfig::default().crunch_fund_pct; // 10%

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
