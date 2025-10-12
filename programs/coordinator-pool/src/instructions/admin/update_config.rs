#![allow(unused_variables)]
#![allow(unused_imports)]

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
