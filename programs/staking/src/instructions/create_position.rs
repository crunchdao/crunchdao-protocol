use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;

#[derive(Accounts)]
#[instruction(target_with_parameters: TargetWithParameters, amount : u64)]
pub struct CreatePosition<'info> {
    // Native payer:
    #[account(mut)]
    pub user_key: Signer<'info>, // TODO: had to rename it to match below

    // Stake program accounts:
    #[account(mut, 
        seeds = [
            STAKING_POSITIONS_SEED.as_bytes(), 
            stake_account.key().as_ref()
        ], 
        bump = stake_account_positions.bump
    )]
    pub stake_account_positions: Account<'info, StakingPositions>,
    
    #[account(mut, 
        seeds = [
            STAKING_ACCOUNT_SEED.as_bytes(), 
            stake_account_positions.key().as_ref()
        ], 
        bump = stake_account.bump, has_one = user_key // TODO: had to add this to match below
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        seeds = [DEPOSIT_SEED.as_bytes(), stake_account.user_key.as_ref()],
        bump = stake_account.authority_bump,
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,

    #[account(seeds = [STAKING_CONFIG_SEED.as_bytes()], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,
    // Target account :
    #[account(
        mut,
        seeds = [
            TARGET_SEED.as_bytes(), 
            VOTER_RECORD_SEED.as_bytes()
        ], // TODO: check VOTER_RECORD_SEED?
        bump = target_account.bump)]
    pub target_account: Option<Account<'info, TargetMetadata>>,

    pub pool_authority: Option<Signer<'info>>,
    pub system_program: Program<'info, System>,
}

/// Creates a position
/// Looks for the first available place in the array, fails if array is full
/// Computes risk and fails if new positions exceed risk limit
pub fn create_position(
    ctx: Context<CreatePosition>,
    target_with_parameters: TargetWithParameters,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Err(error!(ErrorCode::CreateEmptyPosition));
    }

    // TODO: Should we check that target is legitimate?
    // I don't think anyone has anything to gain from adding a position to a fake target
    let stake_account_positions =
        &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_account_positions)?;
    let stake_account_custody = &ctx.accounts.stake_account_custody;
    let config = &ctx.accounts.config;
    let current_epoch = get_current_epoch()?;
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

    ctx.accounts
        .stake_account_metadata
        .check_is_llc_member(&config.agreement_hash)?;

    let new_position = Position {
        amount,
        target_with_parameters,
        activation_epoch: current_epoch + 1,
        unlocking_start: None,
    };

    let i = stake_account_positions
        .reserve_new_index(&mut ctx.accounts.stake_account_metadata.next_index)?;
    stake_account_positions.write_position(i, &new_position)?;

    if let Some(target_account) = maybe_target_account {
        target_account.add_locking(amount, current_epoch)?;
    }

    stake_account_positions.adjust_rent_if_needed(&ctx.accounts.owner)?;

    Ok(())
}
