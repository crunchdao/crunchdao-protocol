use anchor_lang::prelude::*;

use crate::state::CoordinatorConfig;
use crate::constants::CONFIG_SEED;

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = 8 + CoordinatorConfig::INIT_SPACE,
        seeds = [CONFIG_SEED.as_bytes()], 
        bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn init_config(ctx: Context<InitConfig>, config: CoordinatorConfig) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  config_account.bump = ctx.bumps.config;
  config_account.coordinator_admin_authority = config.coordinator_admin_authority;
  config_account.usdc_mint = config.usdc_mint;
  config_account.reward_program_authority = config.reward_program_authority;
  config_account.slash_custody = config.slash_custody;
  config_account.foundation_margin_percentage = config.foundation_margin_percentage;
  config_account.burn_margin_percentage = config.burn_margin_percentage;
  config_account.foundation_wallet = config.foundation_wallet;
  config_account.burn_wallet = config.burn_wallet;
  Ok(())
}
