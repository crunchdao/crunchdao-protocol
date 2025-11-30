use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, TokenAccount};

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;

#[derive(Accounts)]
pub struct UpdateSlashCustody<'info> {
    #[account(
        constraint = reward_program_authority.key() == pool_config.reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority
    )]
    pub reward_program_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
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
}

pub fn update_slash_custody(ctx: Context<UpdateSlashCustody>) -> Result<()> {
    let pool_config = &mut ctx.accounts.pool_config;

    pool_config.slash_custody = ctx.accounts.slash_custody.key();

    msg!("Updated slash custody to: {}", pool_config.slash_custody);

    Ok(())
}
