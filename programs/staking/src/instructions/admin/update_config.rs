use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::StakingConfig;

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
    require!(
        *ctx.accounts.signer.key == staking_config.staking_admin_authority,
        ErrorCode::OnlyAdminCanUpdateConfig
    );

    //do we want to keep these comments?
    //point 3 was done already

    // SECURITY VULNERABILITY - CRITICAL: Missing Multisig Requirements for Admin Operations
    // ATTACK VECTOR: Single admin key can update critical protocol configuration including
    // changing the mint address and transferring admin authority without any additional validation.
    // REMEDY: Implement multisig requirements for sensitive config updates:
    // 1. Add multisig validation for mint changes and authority transfers
    // 2. Consider time-delays for critical parameter changes
    // 3. Separate authority transfer into propose/accept pattern like coordinator program

    staking_config.crnch_mint = config.crnch_mint;

    // We might want to break this out into a separate instruction
    if config.staking_admin_authority != Pubkey::default() {
        staking_config.staking_admin_authority = config.staking_admin_authority;
    }

    if config.pool_authority != Pubkey::default() {
        staking_config.pool_authority = config.pool_authority;
    }

    Ok(())
}
