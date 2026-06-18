use anchor_lang::prelude::*;

use crate::constants::CRUNCH_AUTHORITY_SEED;
use crate::errors::ErrorCode;
use crate::{
    constants::{COORDINATOR_SEED, CRUNCH_SEED},
    Coordinator, Crunch,
};
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, Transfer};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct RescueFunds<'info> {
    /// CHECK: authority is verified via has_one = coordinator constraint on the crunch account
    #[account(mut)]
    pub signer: AccountInfo<'info>,

    #[account(
        seeds = [COORDINATOR_SEED.as_bytes(), signer.key().as_ref()],
        bump = coordinator.bump,
    )]
    pub coordinator: Account<'info, Coordinator>,

    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        has_one = reward_vault,
        has_one = coordinator @ ErrorCode::OnlyCoordinatorCanRescueFunds,
    )]
    pub crunch: Account<'info, Crunch>,

    /// CHECK: This AccountInfo is safe because it's a checked PDA
    #[account(
        seeds = [CRUNCH_AUTHORITY_SEED.as_bytes(), crunch.key().as_ref()],
        bump = crunch.reward_vault_authority_bump
    )]
    pub reward_vault_authority: AccountInfo<'info>, // numinous_v12:J5duvei...

    #[account(
        mut,
        associated_token::mint = usdc_mint,
        associated_token::authority = reward_vault_authority,
    )]
    pub stray_token_account: Account<'info, TokenAccount>, // numinous_v12:Bc8z8y...

    #[account(
        mut,
        address = crunch.reward_vault,
    )]
    pub reward_vault: Account<'info, TokenAccount>, // numinous_v12:C2t3gw...

    pub usdc_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

pub fn rescue_funds(ctx: Context<RescueFunds>, close_stray_account: bool) -> Result<()> {
    require!(
        ctx.accounts.stray_token_account.key() != ctx.accounts.crunch.reward_vault,
        ErrorCode::CannotRescueIntoSelf
    );

    let amount = ctx.accounts.stray_token_account.amount;

    let crunch_key = ctx.accounts.crunch.key();
    let seeds = &[
        CRUNCH_AUTHORITY_SEED.as_bytes(),
        crunch_key.as_ref(),
        &[ctx.accounts.crunch.reward_vault_authority_bump],
    ];
    let signer_seeds = &[&seeds[..]];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.stray_token_account.to_account_info(),
                to: ctx.accounts.reward_vault.to_account_info(),
                authority: ctx.accounts.reward_vault_authority.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    if close_stray_account {
        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            CloseAccount {
                account: ctx.accounts.stray_token_account.to_account_info(),
                destination: ctx.accounts.signer.to_account_info(),
                authority: ctx.accounts.reward_vault_authority.to_account_info(),
            },
            signer_seeds,
        ))?;
    }

    Ok(())
}
