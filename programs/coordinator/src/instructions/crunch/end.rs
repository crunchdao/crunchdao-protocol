use anchor_lang::prelude::*;

use crate::constants::COORDINATOR_SEED;
use crate::events::CrunchEnded;
use crate::state::{Coordinator, Crunch};
use crate::CrunchState;
use crate::errors::ErrorCode;

#[derive(Accounts)]
pub struct EndCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut)]
    pub crunch: Account<'info, Crunch>,
    pub system_program: Program<'info, System>
}

pub fn end_crunch(ctx: Context<EndCrunch>) -> Result<()> {

    let crunch = &mut ctx.accounts.crunch;
    require!(crunch.state == CrunchState::Started, ErrorCode::InvalidCrunchStateToEnd);
    require!(crunch.owner == ctx.accounts.coordinator.key(), ErrorCode::OnlyAdminCanEndTheCrunch);

    crunch.state = CrunchState::Ended;

    emit!(CrunchEnded {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}