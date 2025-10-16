use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use crate::state::season::Seasons;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct LockSeason<'info> {
    #[account(
        constraint = signer.key() == pool_config.reward_program_authority @ CoordinatorPoolError::StakingAdminAuthorityRequired
    )]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account()]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        mut,
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,
}

pub fn lock_season(ctx: Context<LockSeason>, season_index: u64) -> Result<()> {
    let seasons = &mut ctx.accounts.seasons;
    let pool_data = ctx.accounts.coordinator_pool_data.load()?;

    // Validate season_index is within bounds
    let season_index_usize: usize = season_index
        .try_into()
        .map_err(|_| CoordinatorPoolError::InvalidSeasonIndex)?;

    require!(
        season_index_usize < seasons.seasons.len(),
        CoordinatorPoolError::InvalidSeasonIndex
    );

    // Get mutable reference to the season
    let season = &mut seasons.seasons[season_index_usize];

    // Check if season is already locked
    require!(
        season.coordinators.is_empty(),
        CoordinatorPoolError::SeasonAlreadyLocked
    );

    // Collect all non-default coordinators from the pool
    let mut coordinators = Vec::new();
    for i in 0..MAX_COORDINATORS {
        if pool_data.coordinators[i] != Pubkey::default() {
            coordinators.push(pool_data.coordinators[i]);
        }
    }

    // Check if we have any coordinators to lock
    require!(
        !coordinators.is_empty(),
        CoordinatorPoolError::NoCoordinatorsToLock
    );

    // Check if the number of coordinators exceeds the season's max capacity (20)
    require!(
        coordinators.len() <= 20,
        CoordinatorPoolError::TooManyCoordinatorsForSeason
    );

    // Lock the coordinators to the season
    season.coordinators = coordinators;

    msg!(
        "Locked season {} with {} coordinators",
        season_index,
        season.coordinators.len()
    );

    Ok(())
}
