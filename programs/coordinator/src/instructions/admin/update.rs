use anchor_lang::prelude::*;
use crate::constants::CONFIG_SEED;
use crate::errors::ErrorCode; 
use crate::state::CoordinatorConfig;
#[derive(Accounts)]
pub struct UpdateCoordinatorConfig<'info> {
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

pub fn update_coordinator_authority(ctx: Context<UpdateCoordinatorConfig>, pub_key: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the authority
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.coordinator_admin_authority = pub_key;
  Ok(())
}

pub fn update_coordinator_usdc_mint(ctx: Context<UpdateCoordinatorConfig>, usdc_mint: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.usdc_mint = usdc_mint;
  Ok(())
}

pub fn update_burn_margin_percentage(ctx: Context<UpdateCoordinatorConfig>, burn_margin_percentage: u8) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.burn_margin_percentage = burn_margin_percentage;
  Ok(())
}

pub fn update_foundation_margin_percentage(ctx: Context<UpdateCoordinatorConfig>, foundation_margin_percentage: u8) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.foundation_margin_percentage = foundation_margin_percentage;
  Ok(())
}

pub fn update_foundation_wallet(ctx: Context<UpdateCoordinatorConfig>, foundation_wallet: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.foundation_wallet = foundation_wallet;
  Ok(())
}

pub fn update_burn_wallet(ctx: Context<UpdateCoordinatorConfig>, burn_wallet: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.burn_wallet = burn_wallet;
  Ok(())
}