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

    // Find the coordinator's index in the pool
    let coordinator_index = pool_data.get_coordinator_index(&coordinator)?;

    // Find the crunch index for this coordinator or find an empty slot
    let mut crunch_index: Option<usize> = None;
    let mut empty_slot: Option<usize> = None;

    let crunch = ctx.accounts.crunch.key();
    for i in 0..crate::constants::MAX_CRUNCHES_PER_COORDINATOR {
        let config = pool_data.coordinator_crunch_fund_config[coordinator_index][i];

        // Check if this crunch already exists
        if config.crunch == crunch {
            crunch_index = Some(i);
            break;
        }

        // Keep track of the first empty slot
        if empty_slot.is_none() && config.crunch == Pubkey::default() {
            empty_slot = Some(i);
        }
    }

    // If crunch doesn't exist, use the empty slot
    let index_to_use = if let Some(idx) = crunch_index {
        idx
    } else if let Some(idx) = empty_slot {
        idx
    } else {
        return err!(CoordinatorPoolError::MaxCrunchSlotsReached);
    };

    // Update the coordinator's crunch emission config
    pool_data.coordinator_crunch_fund_config[coordinator_index][index_to_use] =
        CrunchEmissionConfig {
            cruncher_emission_amount,
            dataprovider_emission_amount,
            compute_provider_emission_amount,
            crunch,
        };

    msg!(
        "Set crunch emission config for coordinator at index {} crunch index {}: crunch={}, cruncher={}, dataprovider={}, compute_provider={}",
        coordinator_index,
        index_to_use,
        crunch,
        cruncher_emission_amount,
        dataprovider_emission_amount,
        compute_provider_emission_amount
    );

    Ok(())
}
