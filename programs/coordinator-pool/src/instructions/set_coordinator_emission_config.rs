use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};

use crate::constants::{
    COORDINATOR_POOL_CONFIG, EMISSION_PCT_COORDINATOR_MAX, EMISSION_PCT_COORDINATOR_MIN,
    EMISSION_PCT_CRUNCH_MAX, EMISSION_PCT_CRUNCH_MIN, EMISSION_PCT_STAKER_MAX,
    EMISSION_PCT_STAKER_MIN, SEASONS_SEED,
};
use crate::errors::CoordinatorPoolError;
use crate::get_current_epoch;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::{CoordinatorEmissionConfig, CoordinatorPoolData};
use crate::state::season::Seasons;
use crate::utils::types::FRAC_64_MULTIPLIER;

#[derive(Accounts)]
pub struct SetCoordinatorEmissionConfig<'info> {
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,
}

pub fn set_coordinator_emission_config(
    ctx: Context<SetCoordinatorEmissionConfig>,
    coordinator_pct: u64,
    staker_pct: u64,
    crunch_fund_pct: u64,
) -> Result<()> {
    let coordinator = ctx.accounts.signer.key();
    let seasons = &ctx.accounts.seasons;

    // Load pool data once with mutable access
    let mut pool_data = ctx.accounts.coordinator_pool_data.load_mut()?;

    let coordinator_index = pool_data.get_coordinator_index(&coordinator)?;
    let current_epoch = get_current_epoch()?;
    pool_data.assert_up_to_date(current_epoch)?;

    // Check if there's an active season, and if so, ensure it's not locked
    if let Some(active_season) = seasons.get_active_season(current_epoch) {
        require!(
            !active_season
                .coordinators
                .contains(&(coordinator_index as u64)),
            CoordinatorPoolError::SeasonIsLocked
        );
    }

    // Validate that the sum of percentages equals 100%
    let total_pct = coordinator_pct
        .checked_add(staker_pct)
        .ok_or(CoordinatorPoolError::GenericOverflow)?
        .checked_add(crunch_fund_pct)
        .ok_or(CoordinatorPoolError::GenericOverflow)?;

    require!(
        total_pct == FRAC_64_MULTIPLIER,
        CoordinatorPoolError::InvalidEmissionConfig
    );

    const PERCENT_TO_FRAC_64: u64 = FRAC_64_MULTIPLIER / 100;

    let coordinator_min = EMISSION_PCT_COORDINATOR_MIN as u64 * PERCENT_TO_FRAC_64;
    let coordinator_max = EMISSION_PCT_COORDINATOR_MAX as u64 * PERCENT_TO_FRAC_64;
    require!(
        coordinator_pct >= coordinator_min && coordinator_pct <= coordinator_max,
        CoordinatorPoolError::InvalidEmissionConfig
    );

    let staker_min = EMISSION_PCT_STAKER_MIN as u64 * PERCENT_TO_FRAC_64;
    let staker_max = EMISSION_PCT_STAKER_MAX as u64 * PERCENT_TO_FRAC_64;
    require!(
        staker_pct >= staker_min && staker_pct <= staker_max,
        CoordinatorPoolError::InvalidEmissionConfig
    );

    let crunch_min = EMISSION_PCT_CRUNCH_MIN as u64 * PERCENT_TO_FRAC_64;
    let crunch_max = EMISSION_PCT_CRUNCH_MAX as u64 * PERCENT_TO_FRAC_64;
    require!(
        crunch_fund_pct >= crunch_min && crunch_fund_pct <= crunch_max,
        CoordinatorPoolError::InvalidEmissionConfig
    );

    // Find the coordinator's index in the pool
    let coordinator_index = pool_data.get_coordinator_index(&coordinator)?;

    // Update the coordinator's emission config
    pool_data.coordinator_emissions_config[coordinator_index] = CoordinatorEmissionConfig {
        coordinator_pct,
        staker_pct,
        crunch_fund_pct,
    };

    msg!(
        "Updated emission config for coordinator at index {}: coordinator_pct={}, staker_pct={}, crunch_fund_pct={}",
        coordinator_index,
        coordinator_pct,
        staker_pct,
        crunch_fund_pct
    );

    Ok(())
}
