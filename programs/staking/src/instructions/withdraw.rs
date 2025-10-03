use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::state::*;

#[derive(Accounts)]
pub struct Withdraw<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = staking_config.bump,
    )]
    pub staking_config: Account<'info, StakingConfig>,

    /// CHECK: This is the CRNCH mint
    #[account(address = staking_config.crnch_mint)]
    pub crunch_mint: Account<'info, Mint>,

    /// CHECK not used
    #[account(seeds = [
      DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.key().as_ref()],
      bump = staking_account.authority_bump)]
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
    pub staking_account: Account<'info, StakingAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    let staking_account = &ctx.accounts.staking_account.key();

    let seeds = &[
        DEPOSIT_AUTHORITY_SEED.as_bytes().as_ref(),
        staking_account.as_ref(),
        &[ctx.accounts.staking_account.authority_bump],
    ];

    let signer = &[&seeds[..]];

    //TODO check if the user has enough funds in the deposit account to cover the outstanding positions after withdrawal

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.user_deposit.to_account_info(),
        to: ctx.accounts.user_wallet.to_account_info(),
        authority: ctx.accounts.deposit_authority.to_account_info(),
        mint: ctx.accounts.crunch_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount, ctx.accounts.crunch_mint.decimals)?;

    Ok(())
}
