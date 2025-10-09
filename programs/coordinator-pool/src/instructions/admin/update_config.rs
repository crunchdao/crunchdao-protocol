use anchor_lang::prelude::*;

use crate::errors::StakingPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*,
    state::staking_pool::{CoordinatorPoolConfig, StakingPoolData},
};

#[derive(Accounts)]
pub struct UpdateY<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [STAKING_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ StakingPoolError::InvalidRewardProgramAuthority,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn update_y(ctx: Context<UpdateY>, y: frac64) -> Result<()> {
    require_gte!(FRAC_64_MULTIPLIER / 100, y, StakingPoolError::InvalidY);

    ctx.accounts.pool_config.y = y;
    Ok(())
}

#[derive(Accounts)]
pub struct UpdateRewardProgramAuthority<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [STAKING_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ StakingPoolError::InvalidRewardProgramAuthority,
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
