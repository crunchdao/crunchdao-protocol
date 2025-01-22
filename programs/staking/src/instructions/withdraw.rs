use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::state::*;

#[error_code]
pub enum WithdrawError {
    #[msg("Insufficient funds deposited for withdrawal")]
    InsufficientFunds,
}

pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    let payer_key = ctx.accounts.payer.key();
    let seeds = &[
        AUTHORITY_SEED.as_bytes().as_ref(),
        payer_key.as_ref(),
        &[ctx.accounts.user_deposit_metadata.authority_bump],
    ];

    let signer = &[&seeds[..]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.user_deposit.to_account_info(),
        to: ctx.accounts.user_wallet.to_account_info(),
        authority: ctx.accounts.deposit_authority.to_account_info(),
        mint: ctx.accounts.crunch_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();

    let decimals = ctx.accounts.crunch_mint.decimals;

    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

    token::transfer_checked(cpi_ctx, amount, decimals)?;

    Ok(())
}

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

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
      AUTHORITY_SEED.as_bytes(), payer.key.as_ref()],
      bump = user_deposit_metadata.authority_bump)]
    pub deposit_authority: AccountInfo<'info>,

    #[account(
      mut,
      token::mint = crunch_mint,
      token::authority = payer
    )]
    pub user_wallet: Account<'info, TokenAccount>,

    #[account(
      mut,
      token::mint = crunch_mint,
      token::authority = deposit_authority
    )]
    pub user_deposit: Account<'info, TokenAccount>,

    #[account(
      seeds = [STAKING_ACCOUNT_SEED.as_bytes(), payer.key().as_ref()],
      bump,
    )]
    pub user_deposit_metadata: Account<'info, StakingAccount>,

    pub token_program: Program<'info, Token>,
}
