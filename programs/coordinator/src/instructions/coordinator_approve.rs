
use anchor_lang::prelude::*;

use crate::state::{Coordinator, CoordinatorState, CoordinatorConfig};
use crate::constants::{COORDINATOR_SEED, CONFIG_SEED};
use crate::errors::ErrorCode;

#[derive(Accounts)]
#[instruction(coordinator_pubkey: Pubkey)]
pub struct ApproveCoordinator<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    
    #[account(
        mut,
        seeds = [COORDINATOR_SEED.as_bytes(), coordinator_pubkey.as_ref()],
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

pub fn approve_coordinator(ctx: Context<ApproveCoordinator>, _coordinator_pubkey: Pubkey) -> Result<()> {
    require!(ctx.accounts.signer.key() == ctx.accounts.config.coordinator_admin_authority, ErrorCode::OnlyOwnerCanApproveCoordinator);
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.state = CoordinatorState::Approved;
    Ok(())
}