use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use crate::utils::clock::get_current_epoch;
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

    /// CHECK : The coordinator will be checked against data in the pool_data
    pub coordinator: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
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
    #[account(
        mut,
        seeds = [
            staking::constants::STAKING_POSITIONS_SEED.as_bytes(),
            stake_account.key().as_ref()
        ],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_positions: AccountInfo<'info>,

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
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    require_keys_eq!(
        ctx.accounts.config_account.pool_authority,
        pool_config.key(),
        CoordinatorPoolError::InvalidPoolDataAccount
    );

    // Validate coordinator exists before performing CPI - maybe we should have a dedicated function for checking this
    let _coordinator_index = coordinator_pool_data.get_coordinator_index(&coordinator.key())?;

    let config_account = ctx.accounts.config_account.to_account_info();
    let staking_program = &ctx.accounts.staking_program;
    let stake_account_positions = ctx.accounts.stake_account_positions.clone();
    let stake_account = ctx.accounts.stake_account.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();
    let system_program = ctx.accounts.system_program.to_account_info();

    let target_with_parameters = staking::state::TargetWithParameters::CoordinatorPool {
        coordinator: coordinator.key(),
    };

    // Create Staking Position via CPI
    let cpi_accounts = staking::cpi::accounts::CreatePosition {
        user_key: signer.to_account_info(),
        config: config_account,
        stake_account: stake_account,
        stake_account_custody: stake_account_custody,
        stake_account_positions: stake_account_positions,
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
        coordinator.key,
        &ctx.accounts.stake_account.key(),
        amount,
        get_current_epoch()?,
    )?;

    Ok(())
}
