
use anchor_lang::prelude::*;

use crate::{constants::CRUNCHER_SEED, Crunch, Cruncher};

#[derive(Accounts)]
pub struct RegisterCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump = cruncher.bump
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(mut)]
    pub crunch: Account<'info, Crunch>,
    
    pub system_program: Program<'info, System>,
}

pub fn register_cruncher(ctx: Context<RegisterCruncher>) -> Result<()> {
    let cruncher = &mut ctx.accounts.cruncher;
    let crunch = &mut ctx.accounts.crunch;
    if !crunch.crunchers.contains(&cruncher.key()) {
        crunch.crunchers.push(cruncher.key());
    }
    Ok(())
}
