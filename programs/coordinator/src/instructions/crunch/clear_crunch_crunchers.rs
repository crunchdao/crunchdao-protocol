use crate::constants::CRUNCH_SEED;
use crate::errors::ErrorCode;
use crate::state::Crunch;
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct ClearCrunchCrunchers<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        constraint = crunch.coordinator == signer.key() @ ErrorCode::OnlyAdminAllowed,
    )]
    pub crunch: Account<'info, Crunch>,
}

pub fn clear_crunch_crunchers(
    ctx: Context<ClearCrunchCrunchers>,
    _crunch_name: String,
) -> Result<()> {
    let crunch = &mut ctx.accounts.crunch;
    crunch.crunchers.clear();
    Ok(())
}
