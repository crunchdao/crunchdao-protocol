use anchor_lang::prelude::*;

use crate::constants::{
    DEPOSIT_AUTHORITY_SEED, STAKING_CONFIG_SEED, ANCHOR_DISCRIMINATOR, STAKING_ACCOUNT_SEED, STAKING_POOL_GOVERNANCE_SEED,
};
use crate::errors::ErrorCode;
use crate::state::{StakingAccount, StakingPoolGovernance, StakingConfig};

#[derive(Accounts)]
pub struct CreateStakingGovernancePoolContext<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account( 
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(
        init,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), payer.key().as_ref()],
        bump,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + StakingAccount::INIT_SPACE,
    )]
    pub staking_account: Account<'info, StakingAccount>,

    /// CHECK not used
    #[account(seeds = [
        DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.key().as_ref()],
        bump)]
    pub deposit_authority: AccountInfo<'info>,

    #[account(
      init,
      payer = payer,
      space = ANCHOR_DISCRIMINATOR + StakingPoolGovernance::INIT_SPACE,
      seeds = [STAKING_POOL_GOVERNANCE_SEED.as_bytes()],
      bump
    )]
    pub staking_pool: Account<'info, StakingPoolGovernance>,

    // TODO: add a token account for the staking pool
    pub system_program: Program<'info, System>,
}

pub fn create_staking_governance_pool(
    ctx: Context<CreateStakingGovernancePoolContext>,
) -> Result<()> {
    
    require!(
        ctx.accounts.config.staking_admin_authority == ctx.accounts.payer.key(),
        ErrorCode::OnlyAdminCanUpdateConfig
    );
    let staking_pool = &mut ctx.accounts.staking_pool;

    staking_pool.bump = ctx.bumps.staking_pool;
    staking_pool.total_staked = 0;
    staking_pool.total_shares = 0;
    msg!("Created staking the governance pool {}", staking_pool.key());
    Ok(())
}
