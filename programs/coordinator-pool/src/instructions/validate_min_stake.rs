use crate::{
    constants::COORDINATOR_POOL_CONFIG,
    state::{config::CoordinatorPoolConfig, coordinator_pool::CoordinatorPoolData},
};
use anchor_lang::prelude::*;

#[derive(Accounts)]
pub struct ValidateMinStake<'info> {
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,
}

pub fn validate_min_stake(ctx: Context<ValidateMinStake>, coordinator: Pubkey) -> Result<()> {
    let pool_data = &ctx.accounts.coordinator_pool_data.load()?;
    let coordinator_index = pool_data.get_coordinator_index(&coordinator).unwrap();

    let total_self_delegation = pool_data.self_del_state[coordinator_index].total_delegation;
    let delta_delegation = pool_data.self_del_state[coordinator_index].delta_delegation;

    // Calculate actual self-stake including pending delta
    let actual_self_stake = total_self_delegation
        .checked_add_signed(delta_delegation)
        .ok_or(crate::errors::CoordinatorPoolError::GenericOverflow)?;

    require!(
        actual_self_stake
            >= ctx
                .accounts
                .pool_config
                .coordinator_min_activation_selfstake,
        crate::errors::CoordinatorPoolError::InsufficientSelfStakeForCoordinator
    );
    Ok(())
}
