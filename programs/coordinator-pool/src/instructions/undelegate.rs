#![allow(unused)]

use crate::errors::CoordinatorPoolError;
use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use staking::constants::STAKING_ACCOUNT_SEED;
use staking::constants::STAKING_CONFIG_SEED;
use staking::program::Staking;

#[derive(Accounts)]
#[instruction(position_index: u8, amount: u64)]
pub struct Undelegate<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    /// CHECK : The publisher will be checked against data in the pool_data
    pub coordinator: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(mut)]
    pub stake_account_positions: AccountInfo<'info>,
    //TODO: use this --- pub stake_account_positions: AccountLoader<'info, staking::state::positions::PositionData>,
    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), stake_account_positions.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_metadata: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [staking::constants::STAKING_ACCOUNT_SEED.as_bytes(), stake_account_positions.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_custody: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,

    pub system_program: Program<'info, System>,
}

pub fn undelegate(ctx: Context<Undelegate>, position_index: u8, amount: u64) -> Result<()> {
    let owner = ctx.accounts.owner.clone();
    let pool_config = &ctx.accounts.pool_config;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let config_account = ctx.accounts.config_account.clone();
    let staking_program = &ctx.accounts.staking_program;
    let stake_account_metadata = ctx.accounts.stake_account_metadata.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();

    /*
    let stake_account_positions =
        &DynamicPositionArray::load(&ctx.accounts.stake_account_positions)?;
    let system_program = ctx.accounts.system_program.to_account_info();

    // update publisher accounting
    let position = stake_account_positions
        .read_position(position_index.into())?
        .ok_or(CoordinatorPoolError::ThisCodeShouldBeUnreachable)?;

    let position_state = position.get_current_position(get_current_epoch()?)?;
    coordinator_pool_data.remove_delegation(
        publisher.key,
        &ctx.accounts.stake_account_positions.key(),
        amount,
        position_state,
        get_current_epoch()?,
    )?;

    //cpi
    let target_with_parameters = staking::state::positions::TargetWithParameters::IntegrityPool {
        publisher: publisher.key(),
    };*/

    // TODO: add CPI here
    /*let cpi_accounts = staking::cpi::accounts::ClosePosition {
           owner: owner.to_account_info(),
           config: config_account.clone(),
           stake_account_positions: ctx.accounts.stake_account_positions.to_account_info(),
           stake_account_metadata: stake_account_metadata.clone(),
           stake_account_custody: stake_account_custody.clone(),
           target_account: None,
           pool_authority: Some(pool_config.to_account_info()),
           system_program,
       };

       let signer_seeds: &[&[&[u8]]] = &[&[POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
       let cpi_ctx =
           CpiContext::new(staking_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

       staking::cpi::close_position(cpi_ctx, position_index, amount, target_with_parameters)?;
    */
    Ok(())
}
