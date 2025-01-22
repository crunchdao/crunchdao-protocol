use anchor_lang::prelude::*;

use crate::events::CrunchEnded;
use crate::state::Crunch;
use crate::CrunchState;

#[error_code]
pub enum ErrorCode {
    #[msg("Only Crunch Authority can end a crunch")]
    OnlyAdminCanEndTheCrunch,
    #[msg("Crunch is not in the started state")]
    InvalidCrunchState,
}

#[derive(Accounts)]
pub struct EndCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(mut)]
    pub crunch: Account<'info, Crunch>,
    pub system_program: Program<'info, System>
}

pub fn end_crunch(ctx: Context<EndCrunch>) -> Result<()> {

    let crunch = &mut ctx.accounts.crunch;
    if crunch.state != CrunchState::Started {
        return Err(ErrorCode::InvalidCrunchState.into());
    }

    if ctx.accounts.signer.key() != crunch.authority {
        return Err(ErrorCode::OnlyAdminCanEndTheCrunch.into());
    }

    crunch.state = CrunchState::Ended;

    emit!(CrunchEnded {
        crunch_pubkey: crunch.key()
    });

    Ok(())
}