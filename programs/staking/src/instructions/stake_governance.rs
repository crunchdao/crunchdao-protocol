use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount, Mint};

use crate::state::{StakingPoolGovernance, StakingAccount, StakingPositions, TargetWithParameters, StakingConfig};
use crate::constants::{STAKING_CONFIG_SEED, STAKING_POOL_GOVERNANCE_SEED, DEPOSIT_SEED, 
  STAKING_POSITIONS_SEED, DISCRIMINATOR, DEPOSIT_AUTHORITY_SEED};
use crate::errors::ErrorCode;
use crate::utils::clock::get_current_epoch;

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

pub fn stake_governance(ctx: Context<StakeGovernanceContext>, amount: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool_governance = &mut ctx.accounts.staking_pool_governance;
    let user_deposit_token_account = &ctx.accounts.user_deposit_token_account;

    // check if the staker has enough funds in the deposit account to cover the current positions + the new stake
    require!(user_deposit_token_account.amount >= (amount + staking_positions.total_crnch_staked), ErrorCode::InsufficientCRNCHTokens);

    let current_epoch = get_current_epoch()?;
    let shares = staking_pool_governance.add_stake(staking_account.key(), amount);
    staking_positions.add_stake(staking_pool_governance.key(), current_epoch, amount, shares, TargetWithParameters::Governance);

    Ok(())
}

