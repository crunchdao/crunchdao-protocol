use anchor_lang::prelude::*;
use staking::state::StakingPositions;

use crate::constants::*;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use crate::utils::clock::get_current_epoch;
use staking::constants::STAKING_CONFIG_SEED;
use staking::program::Staking;
use staking::state::StakingConfig;

#[derive(Accounts)]
#[instruction(amount: u64)]
pub struct Delegate<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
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

    #[account(
        constraint = staking_admin_authority.key() == config_account.staking_admin_authority
    )]
    pub staking_admin_authority: Signer<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        seeds = [staking::constants::STAKING_ACCOUNT_SEED.as_bytes(), signer.key().as_ref()],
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

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
}

pub fn delegate(ctx: Context<Delegate>, amount: u64) -> Result<()> {
    let signer = ctx.accounts.signer.clone();
    let pool_config = &ctx.accounts.pool_config;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let config_account = ctx.accounts.config_account.to_account_info();
    let staking_program = &ctx.accounts.staking_program;
    let stake_account_positions = ctx.accounts.stake_account_positions.clone();
    let stake_account = ctx.accounts.stake_account.clone();
    let system_program = ctx.accounts.system_program.to_account_info();
    let staking_admin_authority = ctx.accounts.staking_admin_authority.to_account_info();

    let target_with_parameters = staking::state::TargetWithParameters::Coordinator {
        coordinator: coordinator.key(),
    };

    // TODO: add create position CPI here
    let cpi_accounts = staking::cpi::accounts::CreatePosition {
        user_key: signer.to_account_info(),
        config: config_account,
        stake_account: stake_account,
        stake_account_positions: stake_account_positions,
        target_account: None,
        pool_authority: Some(staking_admin_authority),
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
        //&ctx.accounts.stake_account_positions.key(),
        amount,
        get_current_epoch()?,
    )?;

    Ok(())
}
