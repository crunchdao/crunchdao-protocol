use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;

#[derive(Accounts)]
#[instruction(target_with_parameters: TargetWithParameters, amount : u64)]
pub struct ClosePosition<'info> {
    // Native payer:
    #[account(mut)]
    pub user_key: Signer<'info>,

    // Stake program accounts:
    #[account(mut)]
    pub stake_account_positions: Account<'info, StakingPositions>,

    #[account(mut, 
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(), stake_account_positions.key().as_ref()
        ], 
        bump = stake_account.bump, 
        has_one = user_key
    )]
    pub stake_account: Account<'info, StakingAccount>,
    
    #[account(
        seeds = [DEPOSIT_SEED.as_bytes(), stake_account.user_key.key().as_ref()],
        bump = stake_account.authority_bump,
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,

    #[account(seeds = [STAKING_CONFIG_SEED.as_bytes()], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,
    
    // Target account :
    #[account(
        mut,
        seeds = [TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        bump = target_account.bump)]
    pub target_account: Option<Account<'info, target::TargetMetadata>>,
    pub pool_authority: Option<Signer<'info>>,
    pub system_program: Program<'info, System>,
}

pub fn close_position(
    _ctx: Context<ClosePosition>,
    _index: u8,
    amount: u64,
    _target_with_parameters: TargetWithParameters,
) -> Result<()> {
    if amount == 0 {
        return Err(error!(ErrorCode::ClosePositionWithZero));
    }
    msg!("close position amount: {}", amount);
/*
    let i: usize = index.into();
    let stake_account_positions =
        &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_account_positions)?;
    let config = &ctx.accounts.config;
    let current_epoch = get_current_epoch(config)?;
    let maybe_target_account = &mut ctx.accounts.target_account;

    if target_with_parameters == TargetWithParameters::Voting {
        require!(
            maybe_target_account.is_some(),
            ErrorCode::MissingTargetAccount,
        )
    }

    if let TargetWithParameters::IntegrityPool { .. } = target_with_parameters {
        require!(
            maybe_target_account.is_none(),
            ErrorCode::UnexpectedTargetAccount
        );
        require!(
            ctx.accounts
                .pool_authority
                .as_ref()
                .map_or(false, |x| x.key() == config.pool_authority),
            ErrorCode::InvalidPoolAuthority
        )
    }
    let mut current_position: StakingPosition = stake_account_positions
        .read_position(i)?
        .ok_or_else(|| error!(ErrorCode::PositionNotInUse))?;

    if current_position.target_with_parameters != target_with_parameters {
        return Err(error!(ErrorCode::WrongTarget));
    }

    let original_amount = current_position.amount;

    let remaining_amount = current_position
        .amount
        .checked_sub(amount)
        .ok_or_else(|| error!(ErrorCode::AmountBiggerThanPosition))?;

    match current_position.get_current_position(current_epoch)? {
        PositionState::LOCKED => {
            // If remaining amount is 0 keep only 1 position
            if remaining_amount == 0 {
                current_position.unlocking_start = Some(current_epoch + 1);
                stake_account_positions.write_position(i, &current_position)?;
                // Otherwise leave remaining amount in the current position and
                // create another position with the rest. The newly created position
                // will unlock after unlocking_duration epochs.

                assert_eq!(
                    original_amount,
                    stake_account_positions
                        .read_position(i)?
                        .ok_or_else(|| error!(ErrorCode::PositionNotInUse))?
                        .amount
                );
            } else {
                current_position.amount = remaining_amount;
                stake_account_positions.write_position(i, &current_position)?;

                let j = stake_account_positions
                    .reserve_new_index(&mut ctx.accounts.stake_account_metadata.next_index)?;
                stake_account_positions.write_position(
                    j,
                    &StakingPosition {
                        crnch_staked: amount,
                        target_with_parameters: current_position.target_with_parameters,
                        //activation_epoch: current_position.activation_epoch,
                        epoch_created: current_epoch,
                        //unlocking_start: Some(current_epoch + 1),
                        shares_acquired: amount, 
                    },
                )?;

                assert_ne!(i, j);
                assert_eq!(
                    original_amount,
                    stake_account_positions
                        .read_position(i)?
                        .ok_or_else(|| error!(ErrorCode::PositionNotInUse))?
                        .amount
                        .checked_add(
                            stake_account_positions
                                .read_position(j)?
                                .ok_or_else(|| error!(ErrorCode::PositionNotInUse))?
                                .amount
                        )
                        .ok_or_else(|| error!(ErrorCode::GenericOverflow))?
                );
            }

            if let Some(target_account) = maybe_target_account {
                target_account.add_unlocking(amount, current_epoch)?;
            }
        }
        PositionState::LOCKING => {
            if remaining_amount == 0 {
                stake_account_positions
                    .make_none(i, &mut ctx.accounts.stake_account_metadata.next_index)?;
            } else {
                current_position.amount = remaining_amount;
                stake_account_positions.write_position(i, &current_position)?;
            }
            if let Some(target_account) = maybe_target_account {
                target_account.add_unlocking(amount, current_epoch)?;
            }
        }
        //PositionState::UNLOCKING | PositionState::PREUNLOCKING | PositionState::UNLOCKED => {
        //    return Err(error!(ErrorCode::AlreadyUnlocking));
        //}
    }

    stake_account_positions.adjust_rent_if_needed(&ctx.accounts.user_key.key())?;
 */
    Ok(())
}
