use anchor_lang::prelude::*;

use crate::state::StakingConfig;
use crate::constants::*;
use crate::errors::ErrorCode;

////////////////////////////////////////////////////////////
/// Initialise Staking configuration
/// 
/// This instruction is used to initialise the staking configuration
////////////////////////////////////////////////////////////

#[derive(Accounts)]
pub struct UpdateConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut, 
        seeds = [STAKING_CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,
    pub system_program: Program<'info, System>,
}

pub fn update_config(ctx: Context<UpdateConfig>, config: StakingConfig) -> Result<()> {
  let staking_config = &mut ctx.accounts.config;
  require!(*ctx.accounts.signer.key == staking_config.staking_admin_authority, ErrorCode::OnlyAdminCanUpdateConfig);
  staking_config.crnch_mint = config.crnch_mint;

  // We might want to break this out into a separate instruction
  if config.staking_admin_authority != Pubkey::default() {
    staking_config.staking_admin_authority = config.staking_admin_authority;
  }
  
  Ok(())
}

