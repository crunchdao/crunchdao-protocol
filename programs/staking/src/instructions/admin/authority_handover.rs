use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::StakingConfig;

#[derive(Accounts)]
pub struct UpdateAuthority<'info> {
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

pub fn propose_staking_admin_authority(
    ctx: Context<UpdateAuthority>,
    proposed_admin: Pubkey,
) -> Result<()> {
    let config_account = &mut ctx.accounts.config;
    // only the current admin can propose a new authority
    require!(
        *ctx.accounts.signer.key == config_account.staking_admin_authority,
        ErrorCode::OnlyAdminAllowed
    );

    config_account.proposed_staking_admin_authority = Some(proposed_admin);

    Ok(())
}

pub fn accept_staking_admin_authority(ctx: Context<UpdateAuthority>) -> Result<()> {
    let config_account = &mut ctx.accounts.config;
    let signer = &ctx.accounts.signer.key();

    require!(
        config_account.proposed_staking_admin_authority.is_some(),
        ErrorCode::NoProposedAdmin
    );
    require!(
        config_account.proposed_staking_admin_authority.unwrap() == *signer,
        ErrorCode::OnlyProposedAdminCanAccept
    );

    config_account.staking_admin_authority = *signer;
    config_account.proposed_staking_admin_authority = None;
    Ok(())
}
