use anchor_lang::prelude::*;

use crate::constants::{CONFIG_SEED, COORDINATOR_SEED};
use crate::state::{Coordinator, CoordinatorConfig};

#[derive(Accounts)]
pub struct SetLastCrunch<'info> {
    pub signer: Signer<'info>,

    #[account(
        mut,
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
}

pub fn set_last_crunch(ctx: Context<SetLastCrunch>, crunch_pubkey: Option<Pubkey>) -> Result<()> {
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.last_crunch = crunch_pubkey;
    Ok(())
}
