use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{CoordinatorConfig, Crunch};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct ResetCrunchCrunchers<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = coordinator_config.bump,
        constraint = coordinator_config.coordinator_admin_authority == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub coordinator_config: Account<'info, CoordinatorConfig>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch: Account<'info, Crunch>,
}

pub fn reset_crunch_crunchers(
    ctx: Context<ResetCrunchCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    crunch.crunchers.clear();
    Ok(())
}
