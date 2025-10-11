use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_lang::prelude::*;

#[derive(Accounts)]
#[instruction(target_with_parameters: TargetWithParameters, amount : u64)]
pub struct CreatePosition<'info> {
    // Native payer:
    #[account(mut)]
    pub user_key: Signer<'info>, // TODO: had to rename it to match below

    // Stake program accounts:
    #[account(
        mut, 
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
        mut,
        seeds = [TARGET_SEED.as_bytes(), VOTING_TARGET_SEED.as_bytes()],
        bump = target_account.bump)]
    pub target_account:          Option<Account<'info, target::TargetMetadata>>,
    /*
    Used in risk assesement related to vesting we do not have that at the moment
    #[account(
        seeds = [DEPOSIT_SEED.as_bytes(), stake_account.user_key.as_ref()],
        bump = stake_account.authority_bump,
    )]
    pub stake_account_custody: Account<'info, TokenAccount>,*/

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

    // I don't think anyone has anything to gain from adding a position to a fake target
    let stake_account_positions = &mut ctx.accounts.stake_account_positions;
    let config = &ctx.accounts.config;
    let current_epoch = get_current_epoch()?;

    //only accept Coordinator targets for now
    require!(
        matches!(target_with_parameters, TargetWithParameters::Coordinator { .. }),
        ErrorCode::OnlyCoordinatorTargetAccountSupported
    );

    if let TargetWithParameters::Coordinator { .. } = target_with_parameters {
        //for now we check that the pool authority is the staking admin
        //in pyth they have a dedicated authority for pool management
        require!(
            ctx.accounts
                .pool_authority
                .as_ref()
                .map_or(false, |x| x.key() == config.staking_admin_authority),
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
    stake_account_positions.add_stake(current_epoch, amount, shares, target_with_parameters);


    /*
    
    //TODO
    the dynamic position array way
    let i = stake_account_positions
        .reserve_new_index(&mut ctx.accounts.stake_account.next_index)?;
    stake_account_positions.write_position(i, &new_position)?;


    only for dynamic position array, we might bring it back when using that
    stake_account_positions.adjust_rent_if_needed(&ctx.accounts.owner)?;
    */

    Ok(())
}
