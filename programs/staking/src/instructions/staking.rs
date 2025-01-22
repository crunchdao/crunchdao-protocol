use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use anchor_spl::token::{Token, TokenAccount};

////////////////////////////////////////////////////////////
/// Set Coordinator Stake Account
///
/// This created the staking account for the coordinator,
/// creates the staking pool for it and makes sure the rights
///  are correcly managed
////////////////////////////////////////////////////////////
#[derive(Accounts)]
pub struct SetCoordinatorStakeAccount<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account()]
    pub staking_account: Account<'info, StakingAccount>,
}

pub fn set_coordinator_stake_account(
    ctx: Context<SetCoordinatorStakeAccount>,
    coordinator_pda: Pubkey,
) -> Result<()> {
    //let signer = &ctx.accounts.signer;
    let staking_account = &mut ctx.accounts.staking_account;

    // TODO: we need to do some checks here. this function should only be called by admin for now
    staking_account.coordinator_key = coordinator_pda;
    Ok(())
}

////////////////////////////////////////////////////////////
/// Stake
////////////////////////////////////////////////////////////
#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct Stake<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
      init_if_needed,
      payer = signer,
      space = DISCRIMINATOR + StakingPositions::INIT_SPACE,
      seeds = [
        STAKING_POSITIONS_SEED.as_bytes(),
        signer.key().as_ref()
      ],
      bump
    )]
    pub staking_positions: Box<Account<'info, StakingPositions>>,

    #[account(
      mut,
      seeds = [
        STAKING_POOL_SEED.as_bytes(),
        coordinator.key().as_ref()
      ],
      bump = staking_pool.bump,
    )]
    pub staking_pool: Box<Account<'info, StakingPool>>,

    #[account(
      seeds = [
        DEPOSIT_SEED.as_bytes(),
        signer.key().as_ref(),
      ],
      bump 
    )]
    pub staker_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn stake(ctx: Context<Stake>, _coordinator: Pubkey, amount: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool = &mut ctx.accounts.staking_pool;
    let staker_token_account = &ctx.accounts.staker_token_account;

    // check if the staker has enough funds
    if staker_token_account.amount > (amount + staking_positions.total_crnch_staked) {
      return Err(ErrorCode::InsufficientCRNCHTokens.into());
    }

    let shares = staking_pool.add_stake(staking_account.key(), amount);
    staking_positions.add_stake(staking_pool.key(), amount, shares);

    Ok(())
}

////////////////////////////////////////////////////////////
/// Unstake
////////////////////////////////////////////////////////////
#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct Unstake<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
      mut,
      seeds = [
        STAKING_POSITIONS_SEED.as_bytes(),
        signer.key().as_ref()
      ],
      bump //= staking_positions.bump,
    )]
    pub staking_positions: Box<Account<'info, StakingPositions>>,

    #[account(
      mut,
      seeds = [
        STAKING_POOL_SEED.as_bytes(),
        coordinator.key().as_ref()
      ],
      bump = staking_pool.bump,
    )]
    pub staking_pool: Box<Account<'info, StakingPool>>,

    #[account(
      seeds = [
        DEPOSIT_SEED.as_bytes(),
        signer.key().as_ref(),
      ],
      bump 
    )]
    pub staker_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn unstake(ctx: Context<Unstake>, _coordinator: Pubkey, amount_shares: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool = &mut ctx.accounts.staking_pool;
    //let staker_token_account = &ctx.accounts.staker_token_account;

    let current_shares = staking_pool.get_shares_of_stake_account(staking_account.key());
    // check if the staker has enough funds. Let's error for now, but we could do a full liquidation 
    // instead of erroring
    if amount_shares > current_shares {
      return Err(ErrorCode::InsufficientShares.into());
    }

    let crnch_freed = staking_pool.remove_stake(staking_account.key(), amount_shares);
    let crnch_freed_from_positions = staking_positions.remove_stake(staking_pool.key(), amount_shares);

    // check if we need to pay or take some crnch form the staker
    if crnch_freed > crnch_freed_from_positions {
      // we need to pay the staker
      let crnch_to_pay = crnch_freed - crnch_freed_from_positions;
      msg!("Paying staker {} CRNCH", crnch_to_pay);
    } else if crnch_freed < crnch_freed_from_positions {
      // we need to take some crnch from the staker
      let crnch_to_take = crnch_freed_from_positions - crnch_freed;
      msg!("Staker needs to pay {} CRNCH", crnch_to_take);
    } else {
      msg!("Staker exited at same price as when they entered, no CRNCH paid or taken");
    }

    Ok(())
}
