use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::{StakingAccount, StakingConfig};

#[derive(Accounts)]
pub struct MarkStakingAccountAsCoordinator<'info> {
    #[account(
        constraint = signer.key() == config.staking_admin_authority @ ErrorCode::OnlyAdminAllowed
    )]
    pub signer: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    #[account(mut)]
    pub staking_account: Account<'info, StakingAccount>,
}

pub fn mark_staking_account_as_coordinator(
    ctx: Context<MarkStakingAccountAsCoordinator>,
) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;

    // Set coordinator_key to user_key, making this account a coordinator
    staking_account.coordinator_key = staking_account.user_key;

    msg!(
        "Marked staking account {} as coordinator (coordinator_key = user_key = {})",
        staking_account.key(),
        staking_account.user_key
    );

    Ok(())
}
