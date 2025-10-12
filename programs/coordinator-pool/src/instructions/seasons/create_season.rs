use crate::constants::*;
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct CreateSeason<'info> {
    pub signer: Signer<'info>,
}

pub fn create_season(
    ctx: Context<CreateSeason>,
    start_epoch: u64,
    end_epoch: u64,
    epoch_emission: u64,
) -> Result<()> {
    Ok(())
}
