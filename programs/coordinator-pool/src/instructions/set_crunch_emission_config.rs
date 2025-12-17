use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::{CoordinatorPoolData, CrunchEmissionConfig};
use crate::utils::utils::require_crunch_from_coordinator;

#[derive(Accounts)]
pub struct SetCrunchEmissionConfig<'info> {
    pub coordinator: Signer<'info>,

    /// CHECK: Manual deserialization to extract and verify coordinator field
    #[account()]
    pub crunch: UncheckedAccount<'info>,

    #[account(mut)]
    pub pool_data: AccountLoader<'info, CoordinatorPoolData>,
}

pub fn set_crunch_emission_config(
    ctx: Context<SetCrunchEmissionConfig>,
    cruncher_emission_amount: u64,
    dataprovider_emission_amount: u64,
    compute_provider_emission_amount: u64,
) -> Result<()> {
    require_crunch_from_coordinator(&ctx.accounts.crunch, &ctx.accounts.coordinator.key())?;

    require!(
        cruncher_emission_amount <= crate::constants::MAX_CRUNCH_EMISSION,
        CoordinatorPoolError::CrunchEmissionAmountExceedsMax
    );

    require!(
        dataprovider_emission_amount <= crate::constants::MAX_CRUNCH_EMISSION,
        CoordinatorPoolError::CrunchEmissionAmountExceedsMax
    );

    require!(
        compute_provider_emission_amount <= crate::constants::MAX_CRUNCH_EMISSION,
        CoordinatorPoolError::CrunchEmissionAmountExceedsMax
    );

    let coordinator = ctx.accounts.coordinator.key();

    let mut pool_data = ctx.accounts.pool_data.load_mut()?;
    let crunch = ctx.accounts.crunch.key();
    pool_data.set_crunch_emission_config(
        &coordinator,
        &crunch,
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount,
    )?;

    msg!(
        "Set crunch emission config for coordinator {} crunch={}, cruncher={}, dataprovider={}, compute_provider={}",
        coordinator,
        crunch,
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount
    );

    Ok(())
}
