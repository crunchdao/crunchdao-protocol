use anchor_lang::prelude::*;

use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::utils::utils::require_crunch_from_coordinator;

#[derive(Accounts)]
pub struct SetCrunchFundConfig<'info> {
    pub coordinator: Signer<'info>,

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
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    let coordinator = ctx.accounts.coordinator.key();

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
