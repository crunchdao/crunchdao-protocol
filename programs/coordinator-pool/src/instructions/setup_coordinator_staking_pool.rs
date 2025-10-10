use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::CoordinatorPoolError;
use crate::state::coordinator_pool::{CoordinatorPoolConfig, CoordinatorPoolData};
use staking::state::{StakingAccount, TargetWithParameters};

#[derive(Accounts)]
pub struct SetupCoordinatorStakingPoolAccount<'info> {
    pub signer: Signer<'info>,

    #[account()]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(mut)]
    pub pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    pub new_stake_account_positions_option:
        Option<Account<'info, staking::state::StakingPositions>>,

    pub current_stake_account_positions_option:
        Option<Account<'info, staking::state::StakingPositions>>,
}

pub fn setup_coordinator_staking_pool_account(
    ctx: Context<SetupCoordinatorStakingPoolAccount>,
) -> Result<()> {
    let signer = &ctx.accounts.signer;
    let staking_account = &ctx.accounts.staking_account;
    let coordinator_pool_data = &mut ctx.accounts.pool_data.load_mut()?;
    let pool_config = &ctx.accounts.pool_config;

    //TODO, this is not correct the target should be a StakingPool
    let coordinator_target = TargetWithParameters::StakingPool {
        staking_pool: staking_account.key(),
    };

    let coordinator_index =
        coordinator_pool_data.get_coordinator_index(&staking_account.coordinator_key)?; //this should be coordinator_key if the staking account is really a coordinator's staking account

    // if coordinator stake account is empty, check if admin or coordinator is signer
    if coordinator_pool_data.coordinator_stake_accounts[coordinator_index] == Pubkey::default() {
        require!(
            (signer.key() == staking_account.key()
                && staking_account.user_key == staking_account.coordinator_key)
                || signer.key() == pool_config.reward_program_authority,
            CoordinatorPoolError::CoordinatorOrRewardAuthorityNeedsToSign
        );
    // if coordinator stake account is not empty, check if the current stake account is the coordinator's stake account
    } else if let Some(current_stake_account_positions) =
        &ctx.accounts.current_stake_account_positions_option
    {
        // current stake account should be the coordinator's stake account
        require_eq!(
            staking_account.coordinator_key,
            staking_account.user_key,
            CoordinatorPoolError::CoordinatorStakeAccountMismatch
        );

        require_eq!(
            current_stake_account_positions.stake_account_key,
            staking_account.key(),
            CoordinatorPoolError::CoordinatorStakeAccountMismatch
        );

        // current stake account should be undelegated
        require!(
            !current_stake_account_positions
                .has_target_with_parameters_exposure(coordinator_target)?,
            CoordinatorPoolError::CurrentStakeAccountShouldBeUndelegated
        );
    } else {
        return Err(ErrorCode::AccountNotEnoughKeys.into());
    }

    // if new stake account positions are provided, check if the new stake account is undelegated
    if let Some(new_stake_account_positions) = &ctx.accounts.new_stake_account_positions_option {
        // new stake account should be undelegated
        require!(
            !new_stake_account_positions.has_target_with_parameters_exposure(coordinator_target)?,
            CoordinatorPoolError::NewStakeAccountShouldBeUndelegated
        );

        coordinator_pool_data.coordinator_stake_accounts[coordinator_index] =
            new_stake_account_positions.key();
    } else {
        coordinator_pool_data.coordinator_stake_accounts[coordinator_index] = Pubkey::default();
    }
    Ok(())
}
