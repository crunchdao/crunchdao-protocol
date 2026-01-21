use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_SEED_CONSTANT;
use shared::coordinator::Coordinator;

use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::CoordinatorEmissionConfig;
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
};
use staking::constants::STAKING_CONFIG_SEED;

#[derive(Accounts)]
#[instruction(coordinator_wallet: Pubkey)]
pub struct AddCoordinatorToPoolData<'info> {
    #[account(
        constraint = staking_admin_authority.key() == config_account.staking_admin_authority @ CoordinatorPoolError::StakingAdminAuthorityRequired
    )]
    pub staking_admin_authority: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking::ID,
    )]
    pub config_account: Account<'info, staking::state::StakingConfig>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data @ CoordinatorPoolError::InvalidPoolDataAccount,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account (
        seeds = [COORDINATOR_SEED_CONSTANT.as_bytes(), coordinator_wallet.key().as_ref()],
        bump,
        seeds::program = shared::ID,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,
}

pub fn add_coordinator_to_pool_data(
    ctx: Context<AddCoordinatorToPoolData>,
    coordinator_wallet: Pubkey,
) -> Result<()> {
    require!(
        coordinator_wallet != Pubkey::default(),
        CoordinatorPoolError::InvalidCoordinator
    );

    let coordinator = &ctx.accounts.coordinator;
    require!(
        coordinator.is_approved(),
        CoordinatorPoolError::NeedsApprovedCoordinator,
    );

    let mut coordinator_pool_data = ctx.accounts.coordinator_pool_data.load_mut()?;

    let coordinator_does_not_exist = coordinator_pool_data
        .get_coordinator_index(&coordinator_wallet)
        .is_err();

    let coordinator_index = coordinator_pool_data.add_coordinator(coordinator_wallet)?;

    if coordinator_does_not_exist {
        coordinator_pool_data.coordinator_emissions_config[coordinator_index] =
            CoordinatorEmissionConfig::default();
    }

    Ok(())
}
