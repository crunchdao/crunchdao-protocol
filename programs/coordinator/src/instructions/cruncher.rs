use anchor_lang::prelude::*;

use crate::state::Cruncher;

pub fn create_cruncher(
    ctx: Context<CreateCruncher>,
    slug: String,
    name: String,
    description: String,
) -> Result<()> {
    let cruncher = &mut ctx.accounts.cruncher;
    cruncher.slug = slug;
    cruncher.name = name;
    cruncher.description = description;
    msg!("Created Cruncher: {}", cruncher.name);
    Ok(())
}

#[derive(Accounts)]
#[instruction(slug: String, name: String, description: String)]
pub struct CreateCruncher<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,
    #[account(
        init, 
        payer = signer, 
        space = 8 + Cruncher::INIT_SPACE,
        seeds = [slug.as_bytes()],
        bump,
    )]
    pub cruncher: Account<'info, Cruncher>,
    pub system_program: Program<'info, System>
}