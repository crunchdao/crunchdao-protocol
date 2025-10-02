use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount};

use crate::state::{StakingPoolGovernance, StakingAccount, StakingPositions, StakeTarget};
use crate::constants::{STAKING_POOL_GOVERNANCE_SEED, DEPOSIT_SEED, STAKING_POSITIONS_SEED, DISCRIMINATOR};
use crate::errors::ErrorCode;

#[derive(Accounts)]
pub struct StakeGovernanceContext<'info> {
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
        STAKING_POOL_GOVERNANCE_SEED.as_bytes()
      ],
      bump = staking_pool_governance.bump,
    )]
    pub staking_pool_governance: Box<Account<'info, StakingPoolGovernance>>,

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

pub fn stake_governance(ctx: Context<StakeGovernanceContext>, amount: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool_governance = &mut ctx.accounts.staking_pool_governance;
    let staker_token_account = &ctx.accounts.staker_token_account;

    // SECURITY VULNERABILITY - CRITICAL: Inverted Balance Validation Logic
    // ATTACK VECTOR: The condition is inverted - it errors when the user HAS enough funds
    // instead of when they DON'T have enough funds. This prevents legitimate staking.
    // REMEDY: Fix the condition logic:
    // Change from: if staker_token_account.amount > (amount + staking_positions.total_crnch_staked)
    // To:          if staker_token_account.amount < amount
    // This ensures users can only stake tokens they actually have.
    
    // check if the staker has enough funds
    if staker_token_account.amount > (amount + staking_positions.total_crnch_staked) {
      return Err(ErrorCode::InsufficientCRNCHTokens.into());
    }
    // SECURITY VULNERABILITY - CRITICAL: Missing Token Transfer in Staking
    // ATTACK VECTOR: Similar to unstaking, this updates staking records without
    // actually transferring tokens from user to pool vault.
    // REMEDY: Add token transfer from user's token account to pool vault:
    // 1. Use anchor_spl::token::transfer() to move `amount` tokens
    // 2. Verify transfer succeeded before updating staking records
    // 3. Only update staking_pool and staking_positions after successful transfer

    let shares = staking_pool_governance.add_stake(staking_account.key(), amount);
    staking_positions.add_stake(staking_pool_governance.key(), amount, shares, StakeTarget::Governance);

    Ok(())
}

