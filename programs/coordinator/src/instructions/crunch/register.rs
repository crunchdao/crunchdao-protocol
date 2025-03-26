
use anchor_lang::prelude::*;

use crate::{constants::{ANCHOR_DISCRIMINATOR, CRUNCHER_SEED, MAX_CRUNCHER_NAME_LENGTH}, state::CrunchState, Crunch, Cruncher};
use crate::errors::ErrorCode;

#[derive(Accounts)]
pub struct RegisterCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init_if_needed,
        payer = payer, 
        space = ANCHOR_DISCRIMINATOR + Cruncher::INIT_SPACE,
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub cruncher: Account<'info, Cruncher>,

    #[account(mut,
        constraint = crunch.state == CrunchState::Started @ ErrorCode::CrunchMustBeStarted
    )]
    pub crunch: Account<'info, Crunch>,
    
    pub system_program: Program<'info, System>,
}

pub fn register_cruncher(ctx: Context<RegisterCruncher>,  name: String) -> Result<()> {
    require!(name.len() <= MAX_CRUNCHER_NAME_LENGTH as usize, ErrorCode::NameTooLong);

    let cruncher = &mut ctx.accounts.cruncher;
    let crunch = &mut ctx.accounts.crunch;
    
    if !crunch.crunchers.contains(&cruncher.key()) {
        crunch.crunchers.push(cruncher.key());
        msg!("Registered Cruncher with crunch: {}", crunch.name);
    }

    if !cruncher.initialized {
        cruncher.bump = ctx.bumps.cruncher;
        cruncher.name = name;
        cruncher.owner = ctx.accounts.signer.key();
        cruncher.wallet = ctx.accounts.signer.key();
        cruncher.initialized = true;
        msg!("Created: {}", cruncher.name);
    }
    Ok(())
}
