use anchor_lang::prelude::*;

use crate::constants::{COORDINATOR_POOL_CONFIG, SEASONS_SEED};
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::{CoordinatorEmissionConfig, CoordinatorPoolData};
use crate::state::season::Seasons;
use crate::utils::types::FRAC_64_MULTIPLIER;

#[derive(Accounts)]
pub struct UpdateCoordinatorEmissionConfig<'info> {
    pub coordinator: Signer<'info>,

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

pub fn update_coordinator_emission_config(
    ctx: Context<UpdateCoordinatorEmissionConfig>,
    coordinator_pct: u64,
    staker_pct: u64,
    crunch_fund_pct: u64,
) -> Result<()> {
    let coordinator = ctx.accounts.coordinator.key();
    let seasons = &ctx.accounts.seasons;

    // Load pool data once with mutable access
    let mut pool_data = ctx.accounts.coordinator_pool_data.load_mut()?;
    let coordinator_index = pool_data.get_coordinator_index(&coordinator)?;

    // Check if there's an active season, and if so, ensure it's not locked
    if let Some(active_season) = seasons.get_active_season(pool_data.last_updated_epoch) {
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
