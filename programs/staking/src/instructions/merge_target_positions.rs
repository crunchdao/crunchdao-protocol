use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::get_current_epoch;

#[derive(Accounts)]
pub struct MergeTargetPositions<'info> {
    /// CHECK : This AccountInfo is safe because it's checked against stake_account_metadata
    #[account(mut)]
    pub user_key: AccountInfo<'info>,

    // Stake program accounts:
    // Stake program accounts:
    #[account(
        mut,
        owner = crate::ID,
        address = Pubkey::create_with_seed(
            &user_key.key(),
            STAKING_POSITIONS_SEED,
            &crate::ID
        ).unwrap()
    )]
    pub stake_positions: AccountLoader<'info, PositionData>,

    // Stake program accounts:
    #[account(mut,
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(),
            user_key.key().as_ref()
        ],
        bump = stake_account.bump,
        has_one = user_key,
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    pub pool_authority: Option<Signer<'info>>,
}

pub fn merge_target_positions(
    ctx: Context<MergeTargetPositions>,
    target_with_parameters: TargetWithParameters,
) -> Result<()> {
    let stake_positions = &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_positions)?;
    let stake_account = &mut ctx.accounts.stake_account;
    let config = &ctx.accounts.config;
    let current_epoch = get_current_epoch()?;

    if let TargetWithParameters::CoordinatorPool { .. } = target_with_parameters {
        require!(
            ctx.accounts
                .pool_authority
                .as_ref()
                .map_or(false, |x| x.key() == config.pool_authority),
            ErrorCode::InvalidPoolAuthority
        )
    }

    stake_positions.merge_target_positions(
        current_epoch,
        &mut stake_account.next_index,
        target_with_parameters,
    )?;

    stake_positions.realloc(&stake_account.next_index)?;
    stake_positions.adjust_rent_if_needed(&ctx.accounts.user_key)?;

    Ok(())
}
