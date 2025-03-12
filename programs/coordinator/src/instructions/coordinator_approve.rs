use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, COORDINATOR_SEED};
use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig, CoordinatorState};

#[derive(Accounts)]
pub struct ApproveCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED.as_bytes(), coordinator_authority.key().as_ref()],
        bump = coordinator.bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    /// CHECK: This is the authority of the coordinator, we don't need to load it
    #[account()]
    pub coordinator_authority: AccountInfo<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
    pub system_program: Program<'info, System>,
}

pub fn approve_coordinator(ctx: Context<ApproveCoordinator>) -> Result<()> {
    require!(
        ctx.accounts.signer.key() == ctx.accounts.config.coordinator_admin_authority,
        ErrorCode::OnlyAdminCanApproveCoordinator
    );
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.state = CoordinatorState::Approved;
    Ok(())
}
