use anchor_lang::prelude::*;

use crate::constants::{COORDINATOR_SEED, CRUNCH_SEED};
use crate::errors::ErrorCode;
use crate::events::CrunchEnded;
use crate::state::{Coordinator, CoordinatorState, Crunch};
use crate::CrunchState;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct EndCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::InvalidCrunchStateToEnd
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump,
        has_one = coordinator
    )]
    pub crunch: Account<'info, Crunch>,
    pub system_program: Program<'info, System>,
}

pub fn end_crunch(ctx: Context<EndCrunch>) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    crunch.state = CrunchState::Ended;

    emit!(CrunchEnded {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}
