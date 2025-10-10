use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::coordinator_pool::CoordinatorPoolData;
use staking::constants::STAKING_CONFIG_SEED;

#[derive(Accounts)]
pub struct CreateCoordinatorStakingPoolAccount<'info> {
    pub signer: Signer<'info>,
    /// CHECK : The coordinator will be checked against data in the coordinator_pool_data
    pub coordinator: AccountInfo<'info>,
    #[account(mut)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,
    #[account(seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump, has_one = coordinator_pool_data)]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,
    pub new_stake_account_positions_option:
        Option<AccountLoader<'info, staking::state::positions::PositionData>>,
    pub current_stake_account_positions_option:
        Option<AccountLoader<'info, staking::state::positions::PositionData>>,
}

pub fn create_coordinator_staking_pool_account(
    ctx: Context<CreateCoordinatorStakingPoolAccount>,
) -> Result<()> {
    let signer = &ctx.accounts.signer;
    let coordinator = &ctx.accounts.coordinator;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let pool_config = &ctx.accounts.pool_config;

    let coordinator_target = TargetWithParameters::IntegrityPool {
        coordinator: coordinator.key(),
    };

    let coordinator_index = coordinator_pool_data.get_coordinator_index(coordinator.key)?;

    // if coordinator stake account is empty, check if admin or coordinator is signer
    if coordinator_pool_data.coordinator_stake_accounts[coordinator_index] == Pubkey::default() {
        require!(
            signer.key() == coordinator.key()
                || signer.key() == pool_config.reward_program_authority,
            CoordinatorPoolError::CoordinatorOrRewardAuthorityNeedsToSign
        );
    // if coordinator stake account is not empty, check if the current stake account is the coordinator's stake account
    } else if let Some(current_stake_account_positions) =
        &ctx.accounts.current_stake_account_positions_option
    {
        // current stake account should be the coordinator's stake account
        require_eq!(
            current_stake_account_positions.key(),
            coordinator_pool_data.coordinator_stake_accounts[coordinator_index],
            CoordinatorPoolError::CoordinatorStakeAccountMismatch
        );
        let current_stake_account = DynamicPositionArray::load(current_stake_account_positions)?;

        // current stake account should be undelegated
        require!(
            !current_stake_account.has_target_with_parameters_exposure(coordinator_target)?,
            CoordinatorPoolError::CurrentStakeAccountShouldBeUndelegated
        );
        require_eq!(
            signer.key(),
            current_stake_account.owner()?,
            CoordinatorPoolError::StakeAccountOwnerNeedsToSign
        );
    } else {
        return Err(ErrorCode::AccountNotEnoughKeys.into());
    }

    // if new stake account positions are provided, check if the new stake account is undelegated
    if let Some(new_stake_account_positions) = &ctx.accounts.new_stake_account_positions_option {
        let new_stake_account = DynamicPositionArray::load(new_stake_account_positions)?;

        // new stake account should be undelegated
        require!(
            !new_stake_account.has_target_with_parameters_exposure(coordinator_target)?,
            CoordinatorPoolError::NewStakeAccountShouldBeUndelegated
        );

        coordinator_pool_data.coordinator_stake_accounts[coordinator_index] =
            new_stake_account_positions.key();
    } else {
        coordinator_pool_data.coordinator_stake_accounts[coordinator_index] = Pubkey::default();
    }
    Ok(())
}
