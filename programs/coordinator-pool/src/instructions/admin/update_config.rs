#![allow(unused_variables)]
#![allow(unused_imports)]

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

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

    #[account(
        token::mint = crnch_mint,
        constraint = slash_custody.mint == pool_config.crnch_mint @ CoordinatorPoolError::InvalidMint,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    #[account(
        constraint = crnch_mint.key() == pool_config.crnch_mint @ CoordinatorPoolError::InvalidMint,
    )]
    pub crnch_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
}

pub fn update_base_emission(ctx: Context<UpdateConfig>, base_emission: u64) -> Result<()> {
    require!(
        base_emission <= MAX_BASE_EMISSION,
        CoordinatorPoolError::BaseEmissionTooHigh
    );
    ctx.accounts.pool_config.base_emission = base_emission;
    Ok(())
}

pub fn update_coordinator_min_activation_selfstake(
    ctx: Context<UpdateConfig>,
    coordinator_min_activation_selfstake: u64,
) -> Result<()> {
    ctx.accounts
        .pool_config
        .coordinator_min_activation_selfstake = coordinator_min_activation_selfstake;
    Ok(())
}

pub fn update_coordinator_min_active_stake(
    ctx: Context<UpdateConfig>,
    coordinator_min_active_stake: u64,
) -> Result<()> {
    ctx.accounts.pool_config.coordinator_min_active_stake = coordinator_min_active_stake;
    Ok(())
}

pub fn update_coordinator_max_effective_stake(
    ctx: Context<UpdateConfig>,
    coordinator_max_effective_stake: u64,
) -> Result<()> {
    ctx.accounts.pool_config.coordinator_max_effective_stake = coordinator_max_effective_stake;
    Ok(())
}

pub fn update_coordinator_fund_pct(
    ctx: Context<UpdateConfig>,
    coordinator_fund_pct: u64,
) -> Result<()> {
    ctx.accounts.pool_config.coordinator_fund_pct = coordinator_fund_pct;
    Ok(())
}

pub fn update_staker_fund_pct(ctx: Context<UpdateConfig>, staker_fund_pct: u64) -> Result<()> {
    ctx.accounts.pool_config.staker_fund_pct = staker_fund_pct;
    Ok(())
}

pub fn update_slash_custody(ctx: Context<UpdateConfig>) -> Result<()> {
    let pool_config = &mut ctx.accounts.pool_config;

    pool_config.slash_custody = ctx.accounts.slash_custody.key();
    Ok(())
}

pub fn update_max_delegator_slash_ratio(
    ctx: Context<UpdateConfig>,
    max_delegator_slash_ratio: u64,
) -> Result<()> {
    require!(
        max_delegator_slash_ratio <= 1_000_000,
        CoordinatorPoolError::InvalidMaxDelegatorSlashRatio
    );
    ctx.accounts.pool_config.max_delegator_slash_ratio = max_delegator_slash_ratio;
    Ok(())
}
