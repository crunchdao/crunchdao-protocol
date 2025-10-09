use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;
use anchor_spl::token::{Mint, Token, TokenAccount};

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
        staking_account.key().as_ref() 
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
      seeds = [STAKING_CONFIG_SEED.as_bytes()],
      bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    /// CHECK: This is the CRNCH mint
    #[account(address = config.crnch_mint)]
    pub crunch_mint: Account<'info, Mint>,

    /// CHECK not used
    #[account(seeds = [
        DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.key().as_ref()],
        bump)]
    pub deposit_authority: AccountInfo<'info>,

    #[account(
      seeds = [DEPOSIT_SEED.as_bytes(), signer.key().as_ref(),
      ],
      bump,
      token::mint = crunch_mint,
      token::authority = deposit_authority
    )]
    pub user_deposit_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn stake(ctx: Context<Stake>, _coordinator: Pubkey, amount: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool = &mut ctx.accounts.staking_pool;
    let user_deposit_token_account = &ctx.accounts.user_deposit_token_account;

    // check if the staker has enough funds in the deposit account to cover the current positions + the new stake
    require!(user_deposit_token_account.amount >= (amount + staking_positions.total_crnch_staked), ErrorCode::InsufficientCRNCHTokens);

    let current_epoch = get_current_epoch()?;
    let shares = staking_pool.add_stake(staking_account.key(), amount);
    staking_positions.add_stake(staking_pool.key(), current_epoch, amount, shares, TargetWithParameters::CoordinatorPool { coordinator: ctx.accounts.staking_pool.coordinator });

    Ok(())
}

