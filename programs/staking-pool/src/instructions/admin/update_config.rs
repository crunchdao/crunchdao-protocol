use anchor_lang::prelude::*;

use crate::errors::StakingPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*,
    state::staking_pool::{StakingPoolConfig, StakingPoolData},
};

pub fn update_y(ctx: Context<UpdateY>, y: frac64) -> Result<()> {
    require_gte!(FRAC_64_MULTIPLIER / 100, y, IntegrityPoolError::InvalidY);

    ctx.accounts.pool_config.y = y;
    Ok(())
}

pub fn update_reward_program_authority(
    ctx: Context<UpdateRewardProgramAuthority>,
    reward_program_authority: Pubkey,
) -> Result<()> {
    ctx.accounts.pool_config.reward_program_authority = reward_program_authority;
    Ok(())
}

pub fn update_delegation_fee(
    ctx: Context<UpdateDelegationFee>,
    delegation_fee: frac64,
) -> Result<()> {
    let pool_data = &mut ctx.accounts.pool_data.load_mut()?;

    require_gte!(
        FRAC_64_MULTIPLIER,
        delegation_fee,
        IntegrityPoolError::InvalidDelegationFee
    );

    for publisher_index in 0..MAX_PUBLISHERS {
        pool_data.delegation_fees[publisher_index] = delegation_fee;
    }

    Ok(())
}
