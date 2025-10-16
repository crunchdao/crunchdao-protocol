use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::*;
use crate::state::*;

// why is this file called deposit.rs when it creates a staking account?
// should be renamed to create_stake_account.rs?

#[derive(Accounts)]
pub struct CreateStakeAccount<'info> {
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
        DEPOSIT_AUTHORITY_SEED.as_bytes(), staking_account.key().as_ref()],
        bump)]
    pub deposit_authority: AccountInfo<'info>,

    #[account(
        init,
        seeds = [DEPOSIT_SEED.as_bytes(), payer.key().as_ref()],
        bump,
        payer = payer,
        token::mint = crunch_mint,
        token::authority = deposit_authority
    )]
    pub user_deposit: Account<'info, TokenAccount>,

    #[account(
        init,
        seeds = [STAKING_ACCOUNT_SEED.as_bytes(), payer.key().as_ref()],
        bump,
        payer = payer,
        space = DISCRIMINATOR + StakingAccount::INIT_SPACE,
    )]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
        init,
        seeds = [STAKING_POSITIONS_SEED.as_bytes(), staking_account.key().as_ref()],
        bump,
        payer = payer,
        space = DISCRIMINATOR + StakingPositions::INIT_SPACE,
    )]
    pub staking_account_positions: Account<'info, StakingPositions>,

    pub rent: Sysvar<'info, Rent>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn create_stake_account(ctx: Context<CreateStakeAccount>) -> Result<()> {
    let deposit_authority_bump = ctx.bumps.deposit_authority;
    let staking_account = &mut ctx.accounts.staking_account;
    staking_account.authority_bump = deposit_authority_bump; //why do we store here the deposit_authority_bump
    staking_account.bump = ctx.bumps.staking_account; //but not the staking_account bump?
    staking_account.user_key = ctx.accounts.payer.key();

    let staking_positions = &mut ctx.accounts.staking_account_positions;
    staking_positions.stake_account_key = staking_account.key();
    staking_positions.bump = ctx.bumps.staking_account_positions;

    msg!(
        "User deposit accounts setup token {}, metadata {}",
        ctx.accounts.user_deposit.key(),
        staking_account.key(),
    );
    Ok(())
}
