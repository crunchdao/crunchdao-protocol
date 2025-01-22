use anchor_lang::prelude::*;

use crate::{state::{Crunch, CoordinatorConfig}, CrunchState};
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};
use crate::constants::*;


#[error_code]
pub enum ErrorCode {
    #[msg("Crunch rewards are not distributed yet")]
    CrunchNotDistributed,
    #[msg("Only Crunch Authority can withdraw USDC")]
    OnlyAdminCanWithdrawUsdcTheCrunch,
}

#[derive(Accounts)]
pub struct WithdrawUsdcFromCrunch<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, CoordinatorConfig>,

    #[account( 
        mut,
        token::mint = usdc_mint, 
        token::authority = reward_vault_authority,
    )]
    pub reward_vault: Account<'info, TokenAccount>,
    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,
    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = usdc_mint,
        token::authority = signer // TODO: this needs to change to the coordinator wallet
    )]
    pub user_ata: Account<'info, TokenAccount>, // TODO: this needs to change to the coordinator wallet

    #[account()]
    pub crunch: Account<'info, Crunch>,
    
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>
}

pub fn withdraw_usdc_from_crunch(
    ctx: Context<WithdrawUsdcFromCrunch>,
    amount: u32
) -> Result<()> {
    // Not all rewards might be payed out. Then there should be a way to withdraw the remaining rewards.
    // This should deposit back into the coodinators wallet
    let crunch = &ctx.accounts.crunch.key();
    if ctx.accounts.crunch.state != CrunchState::Distributed {
        return Err(ErrorCode::CrunchNotDistributed.into());
    }

    if ctx.accounts.signer.key() != ctx.accounts.crunch.authority {
        return Err(ErrorCode::OnlyAdminCanWithdrawUsdcTheCrunch.into());
    }

    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(), 
        crunch.as_ref(), 
        &[ctx.accounts.crunch.reward_vault_authority_bump]];

    let signer = &[&seeds[..]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.reward_vault.to_account_info(),
        to: ctx.accounts.user_ata.to_account_info(), // TODO: this needs to change to the coordinator wallet
        authority: ctx.accounts.reward_vault_authority.to_account_info(),
        mint: ctx.accounts.usdc_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();

    let decimals = ctx.accounts.usdc_mint.decimals;

    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);

    token::transfer_checked(cpi_ctx, amount as u64, decimals)?;

    Ok(())
}