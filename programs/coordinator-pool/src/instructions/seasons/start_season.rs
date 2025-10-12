use crate::constants::*;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CreateSeason<'info> {
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [SEASONS_SEED.as_bytes()],
        bump = seasons.bump
    )]
    pub seasons: Account<'info, Seasons>,
}

pub fn create_season(
    ctx: Context<CreateSeason>,
    start_epoch: u64,
    end_epoch: u64,
    epoch_emission: u64,
) -> Result<()> {
}
