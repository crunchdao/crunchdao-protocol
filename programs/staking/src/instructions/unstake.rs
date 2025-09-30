use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use anchor_spl::token::{Token, TokenAccount};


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
        staking_account.key().as_ref()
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
    let current_shares = staking_pool.get_shares_of_stake_account(staking_account.key());
    // check if the staker has enough funds. Let's error for now, but we could do a full liquidation 
    // instead of erroring
    if amount_shares > current_shares {
      return Err(ErrorCode::InsufficientShares.into());
    }

    let crnch_freed = staking_pool.remove_stake(staking_account.key(), amount_shares)?;
    let crnch_freed_from_positions = staking_positions.remove_stake(staking_pool.key(), amount_shares)?;

    // SECURITY VULNERABILITY - CRITICAL: Missing Token Transfers in Unstaking
    // ATTACK VECTOR: Users can call this instruction to update their staking records
    // and account for "unstaking" without actually receiving the tokens back.
    // This allows manipulation of staking balances without corresponding token movements.
    // REMEDY: Add actual token transfer from pool vault to user's token account:
    // 1. Calculate final token amount to transfer based on crnch_freed
    // 2. Use anchor_spl::token::transfer() to move tokens from pool vault to user
    // 3. Verify token transfer succeeded before updating account states
    // 4. Add proper error handling for insufficient pool funds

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
