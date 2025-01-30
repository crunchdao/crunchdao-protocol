use anchor_lang::prelude::*;

use crate::state::CoordinatorConfig;
use crate::constants::CONFIG_SEED;
use crate::errors::ErrorCode;



////////////////////////////////////////////////////////////
/// Initialise Coordinator Authority
/// 
/// This instruction is used to initialise the coordinator authority
////////////////////////////////////////////////////////////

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


////////////////////////////////////////////////////////////
/// Update Coordinator Authority
/// 
/// This instruction is used to update the coordinator authority
////////////////////////////////////////////////////////////

#[derive(Accounts)]
pub struct UpdateCoordinatorAuthority<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut, 
        seeds = [CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn update_coordinator_authority(ctx: Context<UpdateCoordinatorAuthority>, pub_key: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;

  // only the current admin can update the authority
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminCanUpdateAuthority);

  config_account.coordinator_admin_authority = pub_key;
  Ok(())
}

#[derive(Accounts)]
pub struct UpdateCoordinatorUSDCMint<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        mut, 
        seeds = [CONFIG_SEED.as_bytes()], 
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn update_coordinator_usdcmint(ctx: Context<UpdateCoordinatorUSDCMint>, usdc_mint: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  config_account.usdc_mint = usdc_mint;
  Ok(())
}