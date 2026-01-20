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

    pub token_program: Program<'info, Token>,
}

pub fn sweep_token_accounts<'info>(
    ctx: Context<'_, '_, 'info, 'info, SweepTokenAccounts<'info>>,
    _crunch_name: String,
) -> Result<()> {
    let reward_vault_authority_key = ctx.accounts.reward_vault_authority.key();
    let destination_mint = ctx.accounts.reward_vault.mint;
    let crunch_key = ctx.accounts.crunch.key();
    let reward_vault_authority_bump = ctx.accounts.crunch.reward_vault_authority_bump;

    let decimals = ctx.accounts.usdc_mint.decimals;

    for source_account_info in ctx.remaining_accounts.iter() {
        // Deserialize and validate that it's a TokenAccount
        let source_token_account = Account::<TokenAccount>::try_from(source_account_info)
            .map_err(|_| ErrorCode::SweepTokenAccountsInvalidTokenAccount)?;

        // Validate that the token account is owned by reward_vault_authority
        require_keys_eq!(
            source_token_account.owner,
            reward_vault_authority_key,
            ErrorCode::SweepTokenAccountsInvalidTokenAccountOwner
        );

        // Validate that it's the same mint as the destination
        require_keys_eq!(
            source_token_account.mint,
            destination_mint,
            ErrorCode::SweepTokenAccountsMintMismatch
        );

        let amount_to_transfer = source_token_account.amount;

        // Skip if no tokens to transfer
        if amount_to_transfer == 0 {
            continue;
        }

        // Skip if the source account is the same as the reward_vault to avoid redundant transfers
        if source_account_info.key() == ctx.accounts.reward_vault.key() {
            continue;
        }
        let cpi_accounts = TransferChecked {
            from: source_account_info.to_account_info(),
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
            source_account_info.key(),
            ctx.accounts.reward_vault.key()
        );
    }
    Ok(())
}
