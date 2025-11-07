use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::CoordinatorPoolConfig;

#[derive(Accounts)]
pub struct ProposeRewardAuthority<'info> {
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

#[derive(Accounts)]
pub struct AcceptRewardAuthority<'info> {
    pub proposed_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn propose_reward_program_authority(
    ctx: Context<ProposeRewardAuthority>,
    proposed_authority: Pubkey,
) -> Result<()> {
    let pool_config = &mut ctx.accounts.pool_config;

    pool_config.proposed_reward_program_authority = Some(proposed_authority);

    Ok(())
}

pub fn accept_reward_program_authority(ctx: Context<AcceptRewardAuthority>) -> Result<()> {
    let pool_config = &mut ctx.accounts.pool_config;
    let signer = &ctx.accounts.proposed_authority.key();

    require!(
        pool_config.proposed_reward_program_authority.is_some(),
        CoordinatorPoolError::NoProposedRewardAuthority
    );
    require!(
        pool_config.proposed_reward_program_authority.unwrap() == *signer,
        CoordinatorPoolError::OnlyProposedRewardAuthorityCanAccept
    );

    pool_config.reward_program_authority = *signer;
    pool_config.proposed_reward_program_authority = None;

    Ok(())
}
