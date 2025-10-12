use crate::constants::*;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct InitialiseSeasons<'info> {
    pub signer: Signer<'info>,

    #[account(
        init,
        payer = signer,
        seeds = [SEASONS_SEED.as_bytes()],
        bump
    )]
    pub seasons: Account<'info, Seasons>,
}

pub fn initialise_seasons(
    ctx: Context<CreateSeason>,
    start_epoch: u64,
    end_epoch: u64,
    epoch_emission: u64,
) -> Result<()> {
    // TODO: only pool admin can initialise seasons
    Ok(())
}
