use anchor_lang::prelude::*;

use crate::constants::{
    ANCHOR_DISCRIMINATOR, CONFIG_SEED, MAX_BURN_MARGIN_PERCENTAGE, MAX_FOUNDATION_MARGIN_PERCENTAGE,
};
use crate::errors::ErrorCode;
use crate::state::CoordinatorConfig;

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = ANCHOR_DISCRIMINATOR + CoordinatorConfig::INIT_SPACE,
        seeds = [CONFIG_SEED.as_bytes()], 
        bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn init_config(ctx: Context<InitConfig>, config: CoordinatorConfig) -> Result<()> {
    require!(
        config.burn_margin_percentage <= MAX_BURN_MARGIN_PERCENTAGE,
        ErrorCode::InvalidBurnMarginPercentage
    );
    require!(
        config.foundation_margin_percentage <= MAX_FOUNDATION_MARGIN_PERCENTAGE,
        ErrorCode::InvalidFoundationMarginPercentage
    );

    let config_account = &mut ctx.accounts.config;
    config_account.bump = ctx.bumps.config;
    config_account.coordinator_admin_authority = config.coordinator_admin_authority;
    config_account.usdc_mint = config.usdc_mint;
    config_account.foundation_margin_percentage = config.foundation_margin_percentage;
    config_account.burn_margin_percentage = config.burn_margin_percentage;
    config_account.foundation_wallet = config.foundation_wallet;
    config_account.burn_wallet = config.burn_wallet;
    config_account.claim_expiry_seconds = config.claim_expiry_seconds;
    Ok(())
}
