use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use shared::coordinator::Coordinator;
use staking::constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED};
use staking::program::Staking;
use staking::state::StakingConfig;

#[derive(Accounts)]
#[instruction(amount: u64)]
pub struct Delegate<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    /// CHECK: Cross-program account owned by coordinator program (shared::ID).
    /// Owner and discriminator validated manually in instruction logic.
    pub coordinator: UncheckedAccount<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config_account.bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: Account<'info, StakingConfig>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(mut)]
    pub stake_positions: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(
        seeds = [staking::constants::DEPOSIT_SEED.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_custody: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
}

pub fn delegate(ctx: Context<Delegate>, amount: u64) -> Result<()> {
    let signer = ctx.accounts.signer.clone();
    let pool_config = &ctx.accounts.pool_config;
    let coordinator_account_info = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    require_keys_eq!(
        ctx.accounts.config_account.pool_authority,
        pool_config.key(),
        CoordinatorPoolError::InvalidPoolDataAccount
    );

    // Validate coordinator account owner (must be owned by coordinator program)
    require_keys_eq!(
        *coordinator_account_info.owner,
        shared::ID,
        CoordinatorPoolError::InvalidCoordinator
    );

    // Deserialize coordinator account (skip discriminator from different program)
    let data = coordinator_account_info.try_borrow_data()?;
    let mut data_slice: &[u8] = &data[8..];
    let coordinator = Coordinator::deserialize(&mut data_slice)?;

    let config_account = ctx.accounts.config_account.to_account_info();
    let staking_program = &ctx.accounts.staking_program;
    let stake_positions = ctx.accounts.stake_positions.clone();
    let stake_account = ctx.accounts.stake_account.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();
    let system_program = ctx.accounts.system_program.to_account_info();

    let target_with_parameters = staking::state::TargetWithParameters::CoordinatorPool {
        coordinator: coordinator_account_info.key(),
    };

    // TODO: add create position CPI here
    let cpi_accounts = staking::cpi::accounts::CreatePosition {
        user_key: signer.to_account_info(),
        config: config_account,
        stake_account: stake_account,
        stake_account_custody: stake_account_custody,
        stake_positions: stake_positions,
        target_account: None,
        pool_authority: Some(pool_config.to_account_info()),
        system_program,
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
    let cpi_ctx =
        CpiContext::new(staking_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    staking::cpi::create_position(cpi_ctx, target_with_parameters, amount)?;

    // update publisher accounting
    coordinator_pool_data.add_delegation(
        &coordinator.owner,
        &ctx.accounts.stake_account.key(),
        amount,
    )?;

    Ok(())
}
