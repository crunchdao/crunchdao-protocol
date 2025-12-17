use anchor_lang::prelude::*;
use shared::coordinator::CoordinatorCrunches;

use crate::constants::CONFIG_SEED;
use crate::errors::ErrorCode;
use crate::state::CoordinatorConfig;

#[derive(Accounts)]
pub struct SetCoordinatorCrunches<'info> {
    #[account(
        constraint = signer.key() == config.coordinator_admin_authority @ ErrorCode::OnlyAdminAllowed
    )]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator_crunches: Account<'info, CoordinatorCrunches>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,
}

/// Set crunches for a coordinator
///
/// This admin instruction allows:
/// - Setting set_coordinator_crunches to empty vec to clear a completed/cancelled crunch
/// - Setting set_coordinator_crunches to list of currenct crunches for testing
///
/// Primary use case: Clearing last_crunch after crunch completion/cancellation
pub fn set_coordinator_crunches(
    ctx: Context<SetCoordinatorCrunches>,
    crunches: Vec<Pubkey>,
) -> Result<()> {
    let coordinator_crunches = &mut ctx.accounts.coordinator_crunches;
    coordinator_crunches.crunches = crunches.clone();

    msg!(
        "Set coordinator crunch for coordinator {} to {:?}",
        coordinator_crunches.coordinator.key(),
        crunches.len()
    );

    Ok(())
}
