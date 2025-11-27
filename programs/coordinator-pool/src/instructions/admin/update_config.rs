#![allow(unused_variables)]
#![allow(unused_imports)]

use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
};

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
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

pub fn update_y(ctx: Context<UpdateConfig>, y: frac64) -> Result<()> {
    require_gte!(FRAC_64_MULTIPLIER / 100, y, CoordinatorPoolError::InvalidY);

    ctx.accounts.pool_config.y = y;
    Ok(())
}

pub fn update_coordinator_min_activation_amount(
    ctx: Context<UpdateConfig>,
    coordinator_min_activation_amount: u64,
) -> Result<()> {
    ctx.accounts.pool_config.coordinator_min_activation_amount = coordinator_min_activation_amount;
    Ok(())
}
