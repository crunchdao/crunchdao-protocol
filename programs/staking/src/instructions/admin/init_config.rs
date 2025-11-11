use anchor_lang::prelude::*;

use crate::constants::{ANCHOR_DISCRIMINATOR, STAKING_CONFIG_SEED};
use crate::state::StakingConfig;

#[derive(Accounts)]
pub struct InitStakingConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init,
        payer = signer,
        space = ANCHOR_DISCRIMINATOR + StakingConfig::INIT_SPACE,
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
    )]
    pub config: Account<'info, StakingConfig>,
    pub system_program: Program<'info, System>,
}

pub fn init_config(ctx: Context<InitStakingConfig>, config: StakingConfig) -> Result<()> {
    let staking_config = &mut ctx.accounts.config;
    staking_config.bump = ctx.bumps.config;
    staking_config.crnch_mint = config.crnch_mint;
    staking_config.staking_admin_authority = config.staking_admin_authority;
    staking_config.proposed_staking_admin_authority = None;
    staking_config.pool_authority = config.pool_authority;
    staking_config.crnch_governance_realm = config.crnch_governance_realm;
    Ok(())
}
