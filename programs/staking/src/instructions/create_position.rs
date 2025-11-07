use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use crate::{constants::*, utils};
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
            STAKING_ACCOUNT_SEED.as_bytes(),
            user_key.key().as_ref()
        ],
        bump = stake_account.bump,
        has_one = user_key // TODO: had to add this to match below
    )]
    pub stake_account: Account<'info, StakingAccount>,

    #[account(
        mut,
        owner = crate::ID,
        address = Pubkey::create_with_seed(
            &user_key.key(),
            "staking-positions",
            &crate::ID
        ).unwrap()
    )]
    pub stake_positions: AccountLoader<'info, PositionData>,

    #[account(
        mut,
        seeds = [TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        bump = target_account.bump)]
    pub target_account: Option<Account<'info, target::TargetMetadata>>,

    #[account(
        seeds = [DEPOSIT_SEED.as_bytes(), user_key.key().as_ref()],
        bump,
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,

    #[account(seeds = [STAKING_CONFIG_SEED.as_bytes()], bump = config.bump)]
    pub config: Account<'info, StakingConfig>,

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

    let stake_account_custody = &ctx.accounts.stake_account_custody;
    let current_epoch = get_current_epoch()?;

    // I don't think anyone has anything to gain from adding a position to a fake target

    let config = &ctx.accounts.config;
    let stake_positions = &mut DynamicPositionArray::load_mut(&ctx.accounts.stake_positions)?;

    //only accept Coordinator targets for now
    require!(
        matches!(
            target_with_parameters,
            TargetWithParameters::CoordinatorPool { .. }
        ),
        ErrorCode::OnlyCoordinatorTargetAccountSupported
    );

    if let TargetWithParameters::CoordinatorPool { .. } = target_with_parameters {
        // Ensure the provided pool authority matches the config
        require!(
            ctx.accounts
                .pool_authority
                .as_ref()
                .map_or(false, |x| x.key() == config.pool_authority),
            ErrorCode::InvalidPoolAuthority
        )
    }

    /* Check if the user is a member of the LLC, this verifies that a user has signed the DAO LLC (Limited Liability Company) agreement before they can perform certain actions.
    ignore this for now, we might need something similar at some point

    ctx.accounts
        .stake_account_metadata
        .check_is_llc_member(&config.agreement_hash)?;
    */

    //1:1 for now, later we might have a more complex formula
    //if we want to bring it back the bonding curve, should probably be at the pool program side
    let shares = amount;
    let new_position = Position {
        amount,
        target_with_parameters,
        activation_epoch: current_epoch + 1,
        unlocking_start: None,
    };

    let i = stake_positions.reserve_new_index(&mut ctx.accounts.stake_account.next_index)?;
    stake_positions.write_position(i, &new_position)?;
    stake_positions.adjust_rent_if_needed(&ctx.accounts.user_key)?;

    utils::risk::validate(
        &stake_positions,
        stake_account_custody.amount,
        current_epoch,
    )?;
    msg!(
        "Created position of {} shares ({} amount) at index {} for stake account {}",
        shares,
        amount,
        i,
        ctx.accounts.stake_account.key()
    );
    Ok(())
}
