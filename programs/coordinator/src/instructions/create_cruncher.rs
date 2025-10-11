use anchor_lang::prelude::*;

use crate::{
    constants::{ANCHOR_DISCRIMINATOR, CRUNCHER_SEED, MAX_CRUNCHER_NAME_LENGTH},
    errors::ErrorCode,
    state::Cruncher,
};

#[derive(Accounts)]
#[instruction(name: String)]
pub struct CreateCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        init,
        payer = payer, 
        space = ANCHOR_DISCRIMINATOR + Cruncher::INIT_SPACE,
        seeds = [CRUNCHER_SEED.as_bytes(), signer.key().as_ref()],
        bump,
    )]
    pub cruncher: Account<'info, Cruncher>,
    pub system_program: Program<'info, System>,
}

pub fn create_cruncher(ctx: Context<CreateCruncher>, name: String) -> Result<()> {
    require!(
        name.len() <= MAX_CRUNCHER_NAME_LENGTH as usize,
        ErrorCode::NameTooLong
    );

    let cruncher = &mut ctx.accounts.cruncher;
    cruncher.bump = ctx.bumps.cruncher;
    cruncher.name = name;
    cruncher.owner = ctx.accounts.signer.key();
    cruncher.wallet = ctx.accounts.signer.key();
    msg!("Created Cruncher: {}", cruncher.name);
    Ok(())
}
