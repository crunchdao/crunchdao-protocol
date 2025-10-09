use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::*;
use crate::errors::ErrorCode;
use crate::state::*;
use crate::utils::clock::get_current_epoch;

#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct Stake<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account(mut)]
    pub staking_account: Account<'info, StakingAccount>,

    #[account(
      init_if_needed,
      payer = signer,
      space = DISCRIMINATOR + StakingPositions::INIT_SPACE,
      seeds = [
        STAKING_POSITIONS_SEED.as_bytes(),
        staking_account.key().as_ref() 
      ],
      bump
    )]
    pub staking_positions: Box<Account<'info, StakingPositions>>,

    #[account(
      mut,
      seeds = [
        STAKING_POOL_SEED.as_bytes(),
        coordinator.key().as_ref()
      ],
      bump = staking_pool.bump,
    )]
    pub staking_pool: Box<Account<'info, StakingPool>>,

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
      seeds = [DEPOSIT_SEED.as_bytes(), signer.key().as_ref(),
      ],
      bump,
      token::mint = crunch_mint,
      token::authority = deposit_authority
    )]
    pub user_deposit_token_account: Account<'info, TokenAccount>,

    /// CHECK not used
    #[account(seeds = [
        STAKING_POOL_AUTHORITY_SEED.as_bytes(), staking_pool.key().as_ref()],
        bump)]
    pub staking_pool_ata_authority: AccountInfo<'info>,

    #[account(
        mut,
        seeds = [STAKING_POOL_ATA_SEED.as_bytes(), staking_pool.key().as_ref()],
        bump,
        token::mint = crunch_mint,
        token::authority = staking_pool_ata_authority
    )]
    pub staking_pool_ata: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn stake(ctx: Context<Stake>, _coordinator: Pubkey, amount: u64) -> Result<()> {
    let staking_account = &mut ctx.accounts.staking_account;
    let staking_positions = &mut ctx.accounts.staking_positions;
    let staking_pool = &mut ctx.accounts.staking_pool;
    let user_deposit_token_account = &ctx.accounts.user_deposit_token_account;

    // check if the staker has enough funds in the deposit account to cover the current positions + the new stake
    require!(user_deposit_token_account.amount >= amount, ErrorCode::InsufficientCRNCHTokens);

    let current_epoch = get_current_epoch()?;
    let shares = staking_pool.add_stake(staking_account.key(), amount);
    staking_positions.add_stake(staking_pool.key(), current_epoch, amount, shares, TargetWithParameters::StakingPool { staking_pool: ctx.accounts.staking_pool.key() });

    //transfer to staking pool ATA

    let staking_account2 = &ctx.accounts.staking_account.key();
    let seeds = &[
        DEPOSIT_AUTHORITY_SEED.as_bytes().as_ref(),
        staking_account2.as_ref(),
        &[ctx.accounts.staking_account.authority_bump],
    ];

    let signer = &[&seeds[..]];

    let cpi_accounts = TransferChecked {
        from: ctx.accounts.user_deposit_token_account.to_account_info(),
        to: ctx.accounts.staking_pool_ata.to_account_info(),
        authority: ctx.accounts.deposit_authority.to_account_info(),
        mint: ctx.accounts.crunch_mint.to_account_info(),
    };

    let cpi_program = ctx.accounts.token_program.to_account_info();
    let cpi_ctx = CpiContext::new_with_signer(cpi_program, cpi_accounts, signer);
    token::transfer_checked(cpi_ctx, amount, ctx.accounts.crunch_mint.decimals)?;

    Ok(())
}

