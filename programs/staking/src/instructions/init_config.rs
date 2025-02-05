use anchor_lang::prelude::*;

use crate::state::StakingConfig;
use crate::constants::*;


////////////////////////////////////////////////////////////
/// Initialise Staking configuration
/// 
/// This instruction is used to initialise the staking configuration
////////////////////////////////////////////////////////////

#[derive(Accounts)]
pub struct InitStakingConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = DISCRIMINATOR + StakingConfig::INIT_SPACE,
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
  Ok(())
}

