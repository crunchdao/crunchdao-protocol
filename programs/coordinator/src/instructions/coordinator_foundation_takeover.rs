use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, COORDINATOR_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig, Crunch};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct CoordinatorFoundationTakeover<'info> {

    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump)]
    pub crunch: Account<'info, Crunch>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED.as_bytes(), config.coordinator_admin_authority.key().as_ref()],
        bump = coordinator.bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,

    pub system_program: Program<'info, System>,
}

pub fn coordinator_foundation_takeover(ctx: Context<CoordinatorFoundationTakeover>) -> Result<()> {
    require!(
        ctx.accounts.signer.key() == ctx.accounts.config.coordinator_admin_authority,
        ErrorCode::OnlyAdminCanManageCoordinator
    );

    let crunch = &mut ctx.accounts.crunch;
    crunch.coordinator = ctx.accounts.coordinator.key();
    Ok(())
}
