use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    DISCRIMINATOR, STAKING_CONFIG_SEED, STAKING_POOL_ATA_SEED, STAKING_POOL_AUTHORITY_SEED,
    STAKING_POOL_SEED,
};
use crate::errors::ErrorCode;
use crate::state::*;

#[derive(Accounts)]
#[instruction(coordinator: Pubkey)]
pub struct CreateStakingPool<'info> {
    #[account(mut)]
    pub signer: Signer<'info>,

    #[account()]
    pub staking_account: Account<'info, StakingAccount>,

    /// CHECK not used
    #[account(seeds = [
        STAKING_POOL_AUTHORITY_SEED.as_bytes(), staking_pool.key().as_ref()],
        bump)]
    pub staking_pool_ata_authority: AccountInfo<'info>,

    /// CHECK: This is the CRNCH mint
    #[account(address = config.crnch_mint)]
    pub crunch_mint: Account<'info, Mint>,

    #[account(
        init,
        seeds = [STAKING_POOL_ATA_SEED.as_bytes(), staking_pool.key().as_ref()],
        bump,
        payer = signer,
        token::mint = crunch_mint,
        token::authority = staking_pool_ata_authority
    )]
    pub staking_pool_ata: Account<'info, TokenAccount>,

    #[account(
      init,
      payer = signer,
      space = DISCRIMINATOR + StakingPool::INIT_SPACE,
      seeds = [STAKING_POOL_SEED.as_bytes(), coordinator.key().as_ref()],
      bump
    )]
    pub staking_pool: Account<'info, StakingPool>,

    #[account(
        mut,
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump = config.bump,
    )]
    pub config: Account<'info, StakingConfig>,

    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

pub fn create_staking_pool(ctx: Context<CreateStakingPool>, coordinator: Pubkey) -> Result<()> {
    let config_account = &mut ctx.accounts.config;
    let staking_pool = &mut ctx.accounts.staking_pool;
    let staking_account = &ctx.accounts.staking_account;

    require!(
        *ctx.accounts.signer.key == config_account.staking_admin_authority,
        ErrorCode::OnlyAdminAllowed
    );

    staking_pool.coordinator = coordinator;
    staking_pool.coordinator_staking_account = staking_account.key();
    staking_pool.bump = ctx.bumps.staking_pool;
    staking_pool.staking_pool_ata_authority_bump = ctx.bumps.staking_pool_ata_authority;
    staking_pool.total_staked = 0;
    staking_pool.total_self_staked = 0;
    staking_pool.total_shares = 0;
    msg!(
        "Created a staking pool at {}, for coordinator {}",
        staking_pool.key(),
        coordinator.key(),
    );
    Ok(())
}
