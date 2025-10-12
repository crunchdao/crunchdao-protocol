use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::CoordinatorPoolConfig;
use crate::state::season::{Season, Seasons};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CreateSeason<'info> {
    #[account(
        constraint = signer.key() == pool_config.reward_program_authority @ CoordinatorPoolError::StakingAdminAuthorityRequired
    )]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,
}

pub fn create_season(
    ctx: Context<CreateSeason>,
    start_epoch: u64,
    end_epoch: u64,
    epoch_emission: u64,
) -> Result<()> {
    let seasons = &mut ctx.accounts.seasons;

    // Validate epochs
    require!(
        end_epoch > start_epoch,
        CoordinatorPoolError::InvalidEpochRange
    );

    // Check if we've reached the maximum number of seasons
    require!(
        seasons.seasons.len() < 12,
        CoordinatorPoolError::TooManySeasons
    );

    // Check for overlapping seasons
    for season in seasons.seasons.iter() {
        let overlaps = (start_epoch >= season.start_epoch && start_epoch < season.end_epoch)
            || (end_epoch > season.start_epoch && end_epoch <= season.end_epoch)
            || (start_epoch <= season.start_epoch && end_epoch >= season.end_epoch);

        require!(!overlaps, CoordinatorPoolError::SeasonOverlap);
    }

    // Create new season
    let new_season = Season {
        start_epoch,
        end_epoch,
        epoch_emission,
        coordinators: Vec::new(),
    };

    // Add season to the collection
    seasons.seasons.push(new_season);

    msg!(
        "Created season from epoch {} to epoch {} with emission {}",
        start_epoch,
        end_epoch,
        epoch_emission
    );

    Ok(())
}
