use anchor_lang::prelude::*;

use crate::constants::{COORDINATOR_POOL_CONFIG, DELEGATION_RECORD};
use crate::state::{
    config::CoordinatorPoolConfig, coordinator_pool::CoordinatorPoolData,
    delegation_record::DelegationRecord,
};
use crate::utils::clock::get_current_epoch;

use staking::constants::{STAKING_ACCOUNT_SEED, STAKING_CONFIG_SEED};
use staking::program::Staking;
use staking::state::StakingConfig;

#[derive(Accounts)]
pub struct MergeDelegationPositions<'info> {
    /// CHECK : This instruction is permissionless, this account will be checked against
    /// stake_account in the CPI
    #[account(mut)]
    pub owner: AccountInfo<'info>,

    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = coordinator_pool_data
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    /// CHECK : The coordinator will be checked against data in the pool_data
    pub coordinator: AccountInfo<'info>,

    #[account(
        seeds = [
            DELEGATION_RECORD.as_bytes(),
            coordinator.key().as_ref(),
            stake_account_positions.key().as_ref()
        ],
        bump,
    )]
    pub delegation_record: Account<'info, DelegationRecord>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config_account.bump,
        seeds::program = staking_program.key(),
    )]
    pub config_account: Account<'info, StakingConfig>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(mut)]
    pub stake_account_positions: AccountInfo<'info>,

    /// CHECK : This AccountInfo is safe because it will checked in staking program
    #[account(
        mut,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), owner.key().as_ref()],
        bump,
        seeds::program = staking_program.key(),
    )]
    pub stake_account: AccountInfo<'info>,

    pub staking_program: Program<'info, Staking>,
}

pub fn merge_delegation_positions(ctx: Context<MergeDelegationPositions>) -> Result<()> {
    let coordinator = ctx.accounts.coordinator.key();
    let pool_data = &mut ctx.accounts.coordinator_pool_data.load()?;
    let delegation_record = &ctx.accounts.delegation_record;

    let owner = ctx.accounts.owner.to_account_info();
    let pool_config = ctx.accounts.pool_config.to_account_info();
    let staking_program = ctx.accounts.staking_program.to_account_info();
    let config_account = ctx.accounts.config_account.to_account_info();
    let stake_account = ctx.accounts.stake_account.to_account_info();
    let stake_account_positions = ctx.accounts.stake_account_positions.to_account_info();

    // assert delegator record is up to date
    delegation_record.assert_up_to_date(get_current_epoch()?)?;

    // check that publisher exists
    pool_data.get_coordinator_index(&coordinator)?;

    let target_with_parameters =
        staking::state::staking_positions::TargetWithParameters::CoordinatorPool { coordinator };

    let cpi_accounts = staking::cpi::accounts::MergeTargetPositions {
        config: config_account,
        stake_positions: stake_account_positions,
        stake_account,
        user_key: owner,
        pool_authority: Some(pool_config),
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];
    let cpi_ctx = CpiContext::new(staking_program, cpi_accounts).with_signer(signer_seeds);
    staking::cpi::merge_target_positions(cpi_ctx, target_with_parameters)?;

    Ok(())
}
