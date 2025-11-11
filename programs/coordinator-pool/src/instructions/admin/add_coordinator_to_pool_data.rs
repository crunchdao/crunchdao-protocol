use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
};
use staking::constants::STAKING_CONFIG_SEED;

#[derive(Accounts)]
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

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,
}

pub fn add_coordinator_to_pool_data(
    ctx: Context<AddCoordinatorToPoolData>,
    coordinator: Pubkey,
) -> Result<()> {
    require!(
        coordinator != Pubkey::default(),
        CoordinatorPoolError::InvalidCoordinator
    );

    let mut coordinator_pool_config = ctx.accounts.coordinator_pool_data.load_mut()?;

    // Check if coordinator already exists
    for i in 0..MAX_COORDINATORS {
        if coordinator_pool_config.coordinators[i] == coordinator {
            return err!(CoordinatorPoolError::CoordinatorAlreadyExists);
        }
    }

    // Find first empty slot (Pubkey::default() represents empty)
    for i in 0..MAX_COORDINATORS {
        if coordinator_pool_config.coordinators[i] == Pubkey::default() {
            coordinator_pool_config.coordinators[i] = coordinator;
            msg!("Added coordinator {} at index {}", coordinator, i);
            return Ok(());
        }
    }

    // No empty slot found
    err!(CoordinatorPoolError::TooManyCoordinator)
}
