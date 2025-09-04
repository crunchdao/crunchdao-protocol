use anchor_lang::prelude::*;
use crate::constants::{CONFIG_SEED, MAX_BURN_MARGIN_PERCENTAGE, MAX_FOUNDATION_MARGIN_PERCENTAGE};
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

pub fn propose_coordinator_authority(ctx: Context<UpdateCoordinatorConfig>, proposed_admin: Pubkey) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the authority
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);

  config_account.proposed_coordinator_admin_authority = Some(proposed_admin);
  
  Ok(())
}

pub fn accept_coordinator_authority(ctx: Context<UpdateCoordinatorConfig>) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  let signer = &ctx.accounts.signer.key();
  
  require!(config_account.proposed_coordinator_admin_authority.is_some(), ErrorCode::NoProposedAdmin);
  require!(config_account.proposed_coordinator_admin_authority.unwrap() == *signer, ErrorCode::OnlyProposedAdminCanAccept);

  config_account.coordinator_admin_authority = *signer;
  config_account.proposed_coordinator_admin_authority = None;
  Ok(())
}


pub fn update_burn_margin_percentage(ctx: Context<UpdateCoordinatorConfig>, burn_margin_percentage: u8) -> Result<()> {
  require!(burn_margin_percentage <= MAX_BURN_MARGIN_PERCENTAGE, ErrorCode::InvalidBurnMarginPercentage);
  
  // SECURITY VULNERABILITY - CRITICAL: Missing Multisig Requirements for Economic Parameters
  // ATTACK VECTOR: Single admin key can modify critical economic parameters that affect
  // protocol revenue distribution and token burn rates without additional oversight.
  // REMEDY: Implement multisig validation for all economic parameter updates:
  // 1. Add multisig signature requirements for burn/foundation margin changes
  // 2. Consider implementing time-delays for critical parameter changes
  // 3. Add event logging for parameter changes for transparency
  
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.burn_margin_percentage = burn_margin_percentage;
  Ok(())
}

pub fn update_foundation_margin_percentage(ctx: Context<UpdateCoordinatorConfig>, foundation_margin_percentage: u8) -> Result<()> {
  require!(foundation_margin_percentage <= MAX_FOUNDATION_MARGIN_PERCENTAGE, ErrorCode::InvalidFoundationMarginPercentage);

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

pub fn update_claim_expiry_seconds(ctx: Context<UpdateCoordinatorConfig>, claim_expiry_seconds: u32) -> Result<()> {
  let config_account = &mut ctx.accounts.config;
  // only the current admin can update the usdc mint
  require!(*ctx.accounts.signer.key == config_account.coordinator_admin_authority, ErrorCode::OnlyAdminAllowed);
  config_account.claim_expiry_seconds = claim_expiry_seconds;
  Ok(())
}