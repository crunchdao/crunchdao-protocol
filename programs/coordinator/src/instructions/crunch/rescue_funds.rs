use anchor_lang::prelude::*;

use crate::errors::ErrorCode;
use crate::{constants::CRUNCH_SEED, Crunch};
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, Transfer};

#[derive(Accounts)]
#[instruction(crunch_name: String)]
pub struct RescueFunds<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch_name.as_bytes()],
        bump = crunch.bump,
        has_one = reward_vault
    )]
    pub crunch: Account<'info, Crunch>,

    /// CHECK: The crunch PDA itself, acts as authority of the stray ATA
    #[account(
        seeds = [CRUNCH_SEED.as_bytes(), crunch.name.as_bytes()],
        bump = crunch.bump,
    )]
    pub crunch_authority: AccountInfo<'info>, // J5duvei...

    #[account(
        mut,
        associated_token::mint = usdc_mint,
        associated_token::authority = crunch_authority,
    )]
    pub stray_token_account: Account<'info, TokenAccount>, // C2t3gw...

    #[account(
        mut,
        address = crunch.reward_vault,
    )]
    pub reward_vault: Account<'info, TokenAccount>, // Bc8z8y...

    pub usdc_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

pub fn rescue_funds(ctx: Context<RescueFunds>, close_stray_account: bool) -> Result<()> {
    require!(
        ctx.accounts.stray_token_account.key() != ctx.accounts.crunch.reward_vault,
        ErrorCode::CannotRescueIntoSelf
    );

    let amount = ctx.accounts.stray_token_account.amount;

    let crunch_name = ctx.accounts.crunch.name.clone();
    let seeds = &[
        CRUNCH_SEED.as_bytes(),
        crunch_name.as_bytes(),
        &[ctx.accounts.crunch.bump],
    ];
    let signer_seeds = &[&seeds[..]];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.stray_token_account.to_account_info(),
                to: ctx.accounts.reward_vault.to_account_info(),
                authority: ctx.accounts.crunch_authority.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
    )?;

    if close_stray_account {
        // close the stray account to recover SOL rent

        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            CloseAccount {
                account: ctx.accounts.stray_token_account.to_account_info(),
                destination: ctx.accounts.signer.to_account_info(),
                authority: ctx.accounts.crunch_authority.to_account_info(),
            },
            signer_seeds,
        ))?;
    }

    Ok(())
}
