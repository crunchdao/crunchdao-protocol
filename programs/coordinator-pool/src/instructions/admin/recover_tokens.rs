use anchor_lang::prelude::*;
use anchor_spl::token::{Token, TokenAccount, Transfer};

use crate::errors::CoordinatorPoolError;
use crate::{constants::COORDINATOR_POOL_CONFIG, state::config::CoordinatorPoolConfig};

#[derive(Accounts)]
pub struct RecoverTokens<'info> {
    pub reward_program_authority: Signer<'info>,

    #[account(
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()],
        bump,
        has_one = reward_program_authority @ CoordinatorPoolError::InvalidRewardProgramAuthority,
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        mut,
        token::mint = pool_config.crnch_mint,
        token::authority = pool_config.key(),
    )]
    pub source_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = pool_config.crnch_mint,
        associated_token::authority = pool_config.key(),
    )]
    pub destination_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn recover_tokens(ctx: Context<RecoverTokens>, amount: u64, recover_all: bool) -> Result<()> {
    let pool_config = &ctx.accounts.pool_config;
    let source_token_account = &ctx.accounts.source_token_account;
    let destination_token_account = &ctx.accounts.destination_token_account;
    let token_program = &ctx.accounts.token_program;

    let amount_to_transfer = if recover_all {
        source_token_account.amount
    } else {
        require!(
            source_token_account.amount >= amount,
            CoordinatorPoolError::InsufficientRewards
        );
        amount
    };

    let cpi_accounts = Transfer {
        from: source_token_account.to_account_info(),
        to: destination_token_account.to_account_info(),
        authority: pool_config.to_account_info(),
    };

    let signer_seeds: &[&[&[u8]]] =
        &[&[COORDINATOR_POOL_CONFIG.as_bytes(), &[ctx.bumps.pool_config]]];

    let transfer_ctx =
        CpiContext::new(token_program.to_account_info(), cpi_accounts).with_signer(signer_seeds);

    anchor_spl::token::transfer(transfer_ctx, amount_to_transfer)?;

    msg!(
        "Recovered {} tokens from {} to {}",
        amount_to_transfer,
        source_token_account.key(),
        destination_token_account.key()
    );

    Ok(())
}
