use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use anchor_spl::token::{Token, TokenAccount};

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
        signer.key().as_ref() // TODO: this is maybe not correct, we need to use the staking account key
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

