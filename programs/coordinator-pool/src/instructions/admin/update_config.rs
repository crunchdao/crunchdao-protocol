use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*,
    state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData},
};

#[derive(Accounts)]
pub struct UpdateY<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn update_y(ctx: Context<UpdateY>, y: frac64) -> Result<()> {
    require_gte!(FRAC_64_MULTIPLIER / 100, y, CoordinatorPoolError::InvalidY);

    ctx.accounts.pool_config.y = y;
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateRewardProgramAuthority<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn update_reward_program_authority(
    ctx: Context<UpdateRewardProgramAuthority>,
    reward_program_authority: Pubkey,
) -> Result<()> {
    ctx.accounts.pool_config.reward_program_authority = reward_program_authority;
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateCoordinatorPoolAccount<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(mut, zero)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    pub system_program: Program<'info, System>,
}

pub fn update_coordinator_pool_account(
    ctx: Context<UpdateCoordinatorPoolAccount>,
) -> Result<()> {
    ctx.accounts.pool_config.coordinator_pool_data = ctx.accounts.coordinator_pool_data.key();

    let mut coordinator_pool_data = ctx.accounts.coordinator_pool_data.load_init()?;
    coordinator_pool_data.last_updated_epoch = get_current_epoch()? - 1;

    Ok(())
}
