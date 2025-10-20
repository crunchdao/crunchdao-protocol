use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use crate::state::season::Seasons;
use crate::utils::clock::get_current_epoch;
use anchor_spl::token::TokenAccount;

#[derive(Accounts)]
pub struct AdvanceEpoch<'info> {
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub coordinator_pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,

    #[account(
        mut,
        associated_token::mint = coordinator_pool_config.crnch_mint,
        associated_token::authority = coordinator_pool_config.key(),
    )]
    pub coordinator_pool_reward_custody: Account<'info, TokenAccount>,
}

pub fn advance_epoch(ctx: Context<AdvanceEpoch>) -> Result<()> {
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let coordinator_pool_config = &ctx.accounts.coordinator_pool_config;
    let seasons = &mut ctx.accounts.seasons;

    // check if there are active seasons and if there are, advance the epoch with that extra information
    let active_season = seasons
        .get_active_season(get_current_epoch()?)
        .ok_or(CoordinatorPoolError::NoActiveSeason)?;

    coordinator_pool_data.advance(
        coordinator_pool_config.y,
        get_current_epoch()?,
        ctx.accounts.coordinator_pool_reward_custody.amount,
        active_season.clone(),
    )?;

    Ok(())
}
