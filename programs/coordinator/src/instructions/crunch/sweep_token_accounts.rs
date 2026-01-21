use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::{Coordinator, CoordinatorConfig, CoordinatorState, Crunch};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct SweepTokenAccounts<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(seeds = [CONFIG_SEED.as_bytes()], bump = config.bump,)]
    pub config: Account<'info, CoordinatorConfig>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    #[account(mut,
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        has_one = reward_vault,
        has_one = coordinator
    )]
    pub crunch: Account<'info, Crunch>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = reward_vault_authority
    )]
    pub reward_vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = config.usdc_mint,
        token::authority = reward_vault_authority
    )]
    pub source_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn sweep_token_accounts(ctx: Context<SweepTokenAccounts>, _crunch_name: String) -> Result<()> {
    let crunch_key = ctx.accounts.crunch.key();
    let reward_vault_authority_bump = ctx.accounts.crunch.reward_vault_authority_bump;
    let decimals = ctx.accounts.usdc_mint.decimals;

    let amount_to_transfer = ctx.accounts.source_token_account.amount;

    require_neq!(
        amount_to_transfer,
        0,
        ErrorCode::SweepTokenAccountsInvalidTokenAccount
    );

    require_keys_neq!(
        ctx.accounts.source_token_account.key(),
        ctx.accounts.reward_vault.key(),
        ErrorCode::SweepTokenAccountsInvalidTokenAccount
    );

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.source_token_account.to_account_info(),
        to: ctx.accounts.reward_vault.to_account_info(),
        authority: ctx.accounts.reward_vault_authority.to_account_info(),
        mint: ctx.accounts.usdc_mint.to_account_info(),
    };

    let signer_seeds: &[&[&[u8]]] = &[&[
        CRUNCH_AUTHORITY_SEED.as_bytes(),
        crunch_key.as_ref(),
        &[reward_vault_authority_bump],
    ]];

    let transfer_ctx = CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        cpi_accounts,
        signer_seeds,
    );

    anchor_spl::token::transfer_checked(transfer_ctx, amount_to_transfer, decimals)?;

    msg!(
        "Recovered {} tokens from {} to {}",
        amount_to_transfer,
        ctx.accounts.source_token_account.key(),
        ctx.accounts.reward_vault.key()
    );

    Ok(())
}
