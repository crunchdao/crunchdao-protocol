use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils;
use crate::utils::get_current_epoch;

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = staking_config.bump,
    )]
    pub staking_config: Account<'info, StakingConfig>,

    #[account(
        mut,
        owner = crate::ID,
        address = Pubkey::create_with_seed(
            &payer.key(),
            STAKING_POSITIONS_SEED,
            &crate::ID
        ).unwrap()
    )]
    pub stake_positions: AccountLoader<'info, PositionData>,

    /// CHECK: This is the CRNCH mint
    #[account(address = staking_config.crnch_mint)]
    pub crunch_mint: Account<'info, Mint>,

    /// CHECK authority of the user deposit account  
    #[account(seeds = [
      DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.key().as_ref()],
      bump = staking_account.authority_bump)]
    pub deposit_authority: AccountInfo<'info>,

    #[account(
      mut,
      token::mint = crunch_mint,
      token::authority = deposit_authority
    )]
    pub user_deposit: Account<'info, TokenAccount>,

    #[account(
      mut,
      token::mint = crunch_mint,
      token::authority = payer
    )]
    pub user_wallet: Account<'info, TokenAccount>,

    #[account(
      seeds = [STAKING_ACCOUNT_SEED.as_bytes(), payer.key().as_ref()],
      bump,
    )]
    pub staking_account: Account<'info, StakingAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    let staking_account = &ctx.accounts.staking_account.key();
    let stake_positions = &DynamicPositionArray::load(&ctx.accounts.stake_positions)?;
    let user_deposit = &ctx.accounts.user_deposit;

    let remaining_balance = user_deposit
        .amount
        .checked_sub(amount)
        .ok_or_else(|| error!(ErrorCode::InsufficientWithdrawableBalance))?;

    let current_epoch = get_current_epoch()?;
    if utils::risk::validate(stake_positions, remaining_balance, current_epoch).is_err() {
        return Err(error!(ErrorCode::InsufficientWithdrawableBalance));
    }

    let seeds = &[
        DEPOSIT_AUTHORITY_SEED.as_bytes().as_ref(),
        staking_account.as_ref(),
        &[ctx.accounts.staking_account.authority_bump],
    ];

    let signer = &[&seeds[..]];
    let cpi_accounts = TransferChecked {
        from: ctx.accounts.user_deposit.to_account_info(),
        to: ctx.accounts.user_wallet.to_account_info(),
        authority: ctx.accounts.deposit_authority.to_account_info(),
        mint: ctx.accounts.crunch_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount, ctx.accounts.crunch_mint.decimals)?;

    ctx.accounts.user_deposit.reload()?;

    if utils::risk::validate(
        stake_positions,
        ctx.accounts.user_deposit.amount,
        current_epoch,
    )
    .is_err()
    {
        return Err(error!(ErrorCode::InsufficientWithdrawableBalance));
    }

    Ok(())
}
