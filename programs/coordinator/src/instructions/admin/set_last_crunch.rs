use anchor_lang::prelude::*;

use crate::constants::CONFIG_SEED;
use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig};

#[derive(Accounts)]
pub struct SetLastCrunch<'info> {
    #[account(
        constraint = signer.key() == config.coordinator_admin_authority @ ErrorCode::OnlyAdminAllowed
    )]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
}

/// Set or clear the last_crunch field on a coordinator account
///
/// This admin instruction allows:
/// - Setting last_crunch to None to clear a completed/cancelled crunch
/// - Setting last_crunch to Some(crunch_key) for administrative corrections
///
/// Primary use case: Clearing last_crunch after crunch completion/cancellation
pub fn set_last_crunch(ctx: Context<SetLastCrunch>, crunch_pubkey: Option<Pubkey>) -> Result<()> {
    let coordinator = &mut ctx.accounts.coordinator;
    coordinator.last_crunch = crunch_pubkey;

    msg!(
        "Set last_crunch for coordinator {} to {:?}",
        coordinator.key(),
        crunch_pubkey
    );

    Ok(())
}
