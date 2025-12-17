#![allow(unused)]

use crate::errors::CoordinatorPoolError;
use anchor_lang::prelude::*;
use shared::constants::COORDINATOR_CRUNCHES_SEED;
use shared::coordinator::{Coordinator, CoordinatorCrunches};

use crate::constants::*;
use crate::state::config::CoordinatorPoolConfig;
use crate::state::coordinator_pool::CoordinatorPoolData;
use crate::utils::clock::get_current_epoch;
use staking::constants::{DEPOSIT_SEED, STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED};
use staking::program::Staking;

#[derive(Accounts)]
#[instruction(position_index: u8, amount: u64)]
pub struct Undelegate<'info> {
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

    #[account(owner = shared::ID)]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [COORDINATOR_CRUNCHES_SEED.as_bytes(), coordinator.key().as_ref()],
        bump,
        seeds::program = shared::ID,
    )]
    pub coordinator_crunches: Account<'info, CoordinatorCrunches>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(mut)]
    pub stake_positions: AccountInfo<'info>,

    //TODO: use this --- pub stake_account_positions: AccountLoader<'info, staking::state::positions::PositionData>,
    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), signer.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [DEPOSIT_SEED.as_bytes(), signer.key().as_ref()], // TODO: not sure if we can pin it to signer here.
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_custody: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
}

pub fn undelegate(ctx: Context<Undelegate>, position_index: u8, amount: u64) -> Result<()> {
    let signer = ctx.accounts.signer.clone();
    let pool_config = &ctx.accounts.pool_config;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_crunches = &ctx.accounts.coordinator_crunches;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let config_account = ctx.accounts.config_account.clone();
    let staking_program = &ctx.accounts.staking_program;
    let stake_account = ctx.accounts.stake_account.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();
    let stake_positions = ctx.accounts.stake_positions.clone();
    let system_program = ctx.accounts.system_program.to_account_info();

    // update coordinator accounting
    let position = stake_positions;

    coordinator_pool_data.remove_delegation(
        &coordinator.owner,
        &ctx.accounts.stake_account.key(),
        amount,
        pool_config.coordinator_min_activation_selfstake,
        coordinator_crunches.crunches.len() > 0,
    )?;

    //cpi
    let target_with_parameters = staking::state::TargetWithParameters::CoordinatorPool {
        coordinator: coordinator.owner,
    };

    // TODO: add CPI here
    let cpi_accounts = staking::cpi::accounts::ClosePosition {
        user_key: signer.to_account_info(),
        config: config_account.clone(),
        stake_positions: ctx.accounts.stake_positions.to_account_info(),
        stake_account: stake_account.clone(),
        //stake_account_custody: stake_account_custody.clone(),
        target_account: None,
        pool_authority: Some(pool_config.to_account_info()),
        system_program,
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
    let cpi_ctx =
        CpiContext::new(staking_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    staking::cpi::close_position(cpi_ctx, position_index, target_with_parameters, amount)?;

    Ok(())
}
