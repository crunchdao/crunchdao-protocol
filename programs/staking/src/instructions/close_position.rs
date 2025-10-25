use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(target_with_parameters: TargetWithParameters, amount : u64)]
pub struct ClosePosition<'info> {
    // Native payer:
    #[account(mut)]
    pub user_key: Signer<'info>,

    // Stake program accounts:
    #[account(mut)]
    pub stake_account_positions: Account<'info, StakingPositions>,

    #[account(
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(),
            user_key.key().as_ref()
        ],
        bump = stake_account.bump,
        has_one = user_key
    )]
    pub stake_account: Account<'info, StakingAccount>,

    //#[account(
    //    seeds = [DEPOSIT_SEED.as_bytes(), stake_account.user_key.key().as_ref()],
    //    bump = stake_account.authority_bump,
    //)]
    //pub stake_account_custody: Account<'info, TokenAccount>,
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
    ctx: Context<ClosePosition>,
    index: u8,
    amount: u64,
    target_with_parameters: TargetWithParameters,
) -> Result<()> {
    if amount == 0 {
        return Err(error!(ErrorCode::ClosePositionWithZero));
    }
    msg!("close position amount: {}", amount);

    let i: usize = index.into();
    let stake_account_positions = &mut ctx.accounts.stake_account_positions;
    let config = &ctx.accounts.config;
    let current_epoch = get_current_epoch()?;
    let maybe_target_account = &mut ctx.accounts.target_account;

    if target_with_parameters == TargetWithParameters::Voting {
        require!(
            maybe_target_account.is_some(),
            ErrorCode::MissingTargetAccount,
        )
    }

    if let TargetWithParameters::CoordinatorPool { .. } = target_with_parameters {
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
    let current_position: StakingPosition = stake_account_positions.positions[i].clone();

    if current_position.target_with_parameters != target_with_parameters {
        return Err(error!(ErrorCode::WrongTarget));
    }

    let remaining_amount = current_position
        .crnch_staked
        .checked_sub(amount)
        .ok_or_else(|| error!(ErrorCode::AmountBiggerThanPosition))?;

    match current_position.get_position_state_at_epoch(current_epoch)? {
        PositionState::LOCKED => {
            // If position is locked set unlocking_start epoch to current epoch
            stake_account_positions.positions[i].unlocking_start = Some(current_epoch);
        }
        PositionState::LOCKING => {
            stake_account_positions.total_crnch_staked =
                stake_account_positions.total_crnch_staked - amount;

            msg!(
                "close locking position at index {} remaining amount: {}",
                i,
                remaining_amount
            );
            if remaining_amount == 0 {
                //remove the position from the array
                stake_account_positions.positions.remove(i);
            } else {
                stake_account_positions.positions[i].crnch_staked = remaining_amount;
            }
        }
        PositionState::UNLOCKED => {}
        PositionState::UNLOCKING => {}
    }

    //stake_account_positions.adjust_rent_if_needed(&ctx.accounts.user_key.key())?;
    Ok(())
}
