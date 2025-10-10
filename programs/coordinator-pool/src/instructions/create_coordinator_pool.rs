use anchor_lang::prelude::*;

use crate::constants::*;
use crate::state::coordinator_pool::CoordinatorPoolData;
use staking::constants::STAKING_CONFIG_SEED;

#[derive(Accounts)]
pub struct CreateCoordinatorStakingPoolAccount<'info> {
    pub signer: Signer<'info>,
    /// CHECK : The publisher will be checked against data in the coordinator_pool_data
    pub publisher: AccountInfo<'info>,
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
    ctx: Context<SetPublisherStakeAccount>,
) -> Result<()> {
    let signer = &ctx.accounts.signer;
    let publisher = &ctx.accounts.publisher;
    let coordinator_pool_data = &mut ctx.accounts.coordinator_pool_data.load_mut()?;
    let pool_config = &ctx.accounts.pool_config;

    let publisher_target = TargetWithParameters::IntegrityPool {
        publisher: publisher.key(),
    };

    let publisher_index = coordinator_pool_data.get_publisher_index(publisher.key)?;

    if coordinator_pool_data.publisher_stake_accounts[publisher_index] == Pubkey::default() {
        require!(
            signer.key() == publisher.key() || signer.key() == pool_config.reward_program_authority,
            IntegrityPoolError::PublisherOrRewardAuthorityNeedsToSign
        );
    } else if let Some(current_stake_account_positions) =
        &ctx.accounts.current_stake_account_positions_option
    {
        // current stake account should be the publisher's stake account
        require_eq!(
            current_stake_account_positions.key(),
            coordinator_pool_data.publisher_stake_accounts[publisher_index],
            IntegrityPoolError::PublisherStakeAccountMismatch
        );
        let current_stake_account = DynamicPositionArray::load(current_stake_account_positions)?;

        // current stake account should be undelegated
        require!(
            !current_stake_account.has_target_with_parameters_exposure(publisher_target)?,
            IntegrityPoolError::CurrentStakeAccountShouldBeUndelegated
        );
        require_eq!(
            signer.key(),
            current_stake_account.owner()?,
            IntegrityPoolError::StakeAccountOwnerNeedsToSign
        );
    } else {
        return Err(ErrorCode::AccountNotEnoughKeys.into());
    }

    if let Some(new_stake_account_positions) = &ctx.accounts.new_stake_account_positions_option {
        let new_stake_account = DynamicPositionArray::load(new_stake_account_positions)?;

        // new stake account should be undelegated
        require!(
            !new_stake_account.has_target_with_parameters_exposure(publisher_target)?,
            IntegrityPoolError::NewStakeAccountShouldBeUndelegated
        );

        coordinator_pool_data.publisher_stake_accounts[publisher_index] =
            new_stake_account_positions.key();
    } else {
        coordinator_pool_data.publisher_stake_accounts[publisher_index] = Pubkey::default();
    }
    Ok(())
}
