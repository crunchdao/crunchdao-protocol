use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::{Coordinator, CoordinatorState};

use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::utils::utils::require_crunch_from_coordinator;

#[derive(Accounts)]
pub struct SetCrunchFundConfig<'info> {
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ CoordinatorPoolError::OnlyApprovedCoordinatorsAllowed,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(mut)]
    pub pool_data: AccountLoader<'info, CoordinatorPoolData>,
}

pub fn set_crunch_fund_config(
    ctx: Context<SetCrunchFundConfig>,
    cruncher_pct: u64,
    dataprovider_pct: u64,
    compute_provider_pct: u64,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.signer.key())?;

    let coordinator = ctx.accounts.signer.key();

    let mut pool_data = ctx.accounts.pool_data.load_mut()?;
    let crunch = ctx.accounts.crunch.key();

    // set_crunch_fund_config validates that percentages sum to 100%
    pool_data.set_crunch_fund_config(
        &coordinator,
        &crunch,
        cruncher_pct,
        dataprovider_pct,
        compute_provider_pct,
    )?;

    msg!(
        "Set crunch emission config for coordinator {} crunch={}, cruncher_pct={}, dataprovider_pct={}, compute_provider_pct={}",
        coordinator,
        crunch,
        cruncher_pct,
        dataprovider_pct,
        compute_provider_pct
    );

    Ok(())
}
