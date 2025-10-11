use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use crate::utils::clock::get_current_epoch;
use staking::constants::STAKING_CONFIG_SEED;
use staking::program::Staking;
use staking::state::StakingAccount;

#[derive(Accounts)]
#[instruction(amount: u64)]
pub struct Delegate<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    /// CHECK : The coordinator will be checked against data in the pool_data
    pub coordinator: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(mut)]
    pub stake_account_positions: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        mut,
        // TODO: THIS IS WRONG: should link to proper staking account, but uses positions key instead. is unchecked, so works for now.
        seeds = [staking::constants::STAKING_ACCOUNT_SEED.as_bytes(), stake_account_positions.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_metadata: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it's a checked PDA
    #[account(
        // TODO: THIS IS WRONG: was CUSTODY_SEED, should link to our depost_seed account
        seeds = [staking::constants::STAKING_ACCOUNT_SEED.as_bytes(), stake_account_positions.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account_custody: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,
    pub system_program: Program<'info, System>,
}

pub fn delegate(ctx: Context<Delegate>, amount: u64) -> Result<()> {
    let owner = ctx.accounts.owner.clone();
    let pool_config = &ctx.accounts.pool_config;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;

    let config_account = ctx.accounts.config_account.clone();
    let staking_program = &ctx.accounts.staking_program;
    let stake_account_positions = ctx.accounts.stake_account_positions.clone();
    let stake_account = ctx.accounts.stake_account_metadata.clone();
    let stake_account_custody = ctx.accounts.stake_account_custody.clone();
    let system_program = ctx.accounts.system_program.to_account_info();

    let target_with_parameters = staking::state::TargetWithParameters::StakingPool {
        staking_pool: coordinator.key(), // TODO: we need to update staking_pool to coordinator_pool
    };

    /*
       // TODO: add create position CPI here
       let cpi_accounts = staking::cpi::accounts::CreatePosition {
           config: config_account,
           stake_account_positions,
           stake_account,
           stake_account_custody,
           owner: owner.to_account_info(),
           target_account: None,
           pool_authority: Some(pool_config.to_account_info()),
           system_program,
       };

       let signer_seeds: &[&[&[u8]]] = &[&[POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
       let cpi_ctx =
           CpiContext::new(staking_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

       staking::cpi::create_position(cpi_ctx, target_with_parameters, amount)?;
    */
    // update publisher accounting
    coordinator_pool_data.add_delegation(
        coordinator.key,
        //&ctx.accounts.stake_account_positions.key(),
        amount,
        get_current_epoch()?,
    )?;

    Ok(())
}
