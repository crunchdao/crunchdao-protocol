use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::events::CruncherMarginsPaidout;
use crate::state::{CoordinatorState, Crunch};
use crate::{CoordinatorConfig, CrunchState, Coordinator};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct PayoutMargin<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
        constraint = coordinator.state == CoordinatorState::Approved @ ErrorCode::OnlyApprovedCoordinatorsAllowed
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(mut, 
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()], 
        bump = crunch.bump, 
        has_one = reward_vault,
        has_one = coordinator,
        constraint = crunch.state == CrunchState::Ended @ ErrorCode::InvalidCrunchStateToPayoutMargin
    )]
    pub crunch: Account<'info, Crunch>,

    #[account( mut, token::mint = usdc_mint, token::authority = config.foundation_wallet)]
    pub foundation_wallet_ata: Account<'info, TokenAccount>,

    #[account( mut, token::mint = usdc_mint, token::authority = config.burn_wallet)]
    /// CHECK: This AccountInfo is safe, is not used
    pub burn_wallet_ata: Account<'info, TokenAccount>,

    #[account(seeds = [CONFIG_SEED.as_bytes()], bump = config.bump,)]
    pub config: Account<'info, CoordinatorConfig>,

    #[account( mut, token::mint = usdc_mint, token::authority = reward_vault_authority)]
    pub reward_vault: Account<'info, TokenAccount>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()], bump = crunch.reward_vault_authority_bump)]
    pub reward_vault_authority: AccountInfo<'info>,

    /// CHECK: This is the USDC mint
    #[account(address = config.usdc_mint)]
    pub usdc_mint: Account<'info, Mint>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

fn execute_payout<'info>(
    token_program: &Program<'info, Token>,
    reward_vault: &Account<'info, TokenAccount>,
    reward_vault_authority: &AccountInfo<'info>,
    usdc_mint: &Account<'info, Mint>,
    to_wallet: &Account<'info, TokenAccount>,
    amount: u64,
    decimals: u8,
    signer: &[&[&[u8]]],
) -> Result<()> {
    let cpi_accounts = TransferChecked {
        from: reward_vault.to_account_info(),
        to: to_wallet.to_account_info(),
        authority: reward_vault_authority.to_account_info(),
        mint: usdc_mint.to_account_info(),
    };

    let cpi_ctx =
        CpiContext::new_with_signer(token_program.to_account_info(), cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount, decimals)?;
    Ok(())
}

pub fn payout_margin(ctx: Context<PayoutMargin>) -> Result<()> {
    
    let cruncher = &ctx.accounts.crunch;
    let config = &ctx.accounts.config;

    
    let crunch_key = &ctx.accounts.crunch.key();
    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(),
        crunch_key.as_ref(),
        &[ctx.accounts.crunch.reward_vault_authority_bump],
    ];
    let signer = &[&seeds[..]];
    let decimals = ctx.accounts.usdc_mint.decimals;

    let foundation_wallet = &ctx.accounts.foundation_wallet_ata;
    let foundation_margin_amount = cruncher
        .calculate_foundation_payout(cruncher.payout_amount, config.foundation_margin_percentage);
    execute_payout(
        &ctx.accounts.token_program,
        &ctx.accounts.reward_vault,
        &ctx.accounts.reward_vault_authority,
        &ctx.accounts.usdc_mint,
        foundation_wallet,
        foundation_margin_amount as u64,
        decimals,
        signer,
    )?;
    msg!(
        "Transferred {} USDC to foundation account {}",
        foundation_margin_amount,
        foundation_wallet.key()
    );
    let burn_wallet = &ctx.accounts.burn_wallet_ata;
    let burn_margin_amount =
        cruncher.calculate_burn_payout(cruncher.payout_amount, config.burn_margin_percentage);
    execute_payout(
        &ctx.accounts.token_program,
        &ctx.accounts.reward_vault,
        &ctx.accounts.reward_vault_authority,
        &ctx.accounts.usdc_mint,
        burn_wallet,
        burn_margin_amount as u64,
        decimals,
        signer,
    )?;
    msg!(
        "Transferred {} USDC to burn account {}",
        burn_margin_amount,
        burn_wallet.key()
    );

    ctx.accounts.crunch.state = CrunchState::MarginPaidout;

    emit!(CruncherMarginsPaidout {
        cruncher_pubkey: ctx.accounts.crunch.key()
    });

    Ok(())
}
