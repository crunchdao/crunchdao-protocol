use anchor_lang::prelude::*;

use crate::constants::{COORDINATOR_SEED, CRUNCH_SEED};
use crate::events::CrunchEnded;
use crate::state::{Coordinator, CoordinatorState, Crunch};
use crate::CrunchState;
use crate::errors::ErrorCode;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct EndCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), coordinator.key().as_ref(), crunch_name.as_bytes()], 
        bump = crunch.bump)]
    pub crunch: Account<'info, Crunch>,
    pub system_program: Program<'info, System>
}

pub fn end_crunch(ctx: Context<EndCrunch>) -> Result<()> {

    let crunch = &mut ctx.accounts.crunch;
    let coordinator = &ctx.accounts.coordinator;
    require!(crunch.state == CrunchState::Started, ErrorCode::InvalidCrunchStateToEnd);
    require!(crunch.owner == coordinator.key(), ErrorCode::OnlyAdminCanEndTheCrunch);
    
    crunch.state = CrunchState::Ended;

    emit!(CrunchEnded {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}