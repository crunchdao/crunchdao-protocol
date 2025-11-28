use crate::errors::CoordinatorPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::{frac64, FRAC_64_MULTIPLIER};
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
};
use anchor_lang::prelude::*;
use anchor_spl::token::TokenAccount;
use staking::constants::STAKING_CONFIG_SEED;

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    #[account(
        seeds = [STAKING_CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking::ID,
    )]
    pub config_account: Account<'info, staking::state::StakingConfig>,

    #[account(zero)]
    pub coordinator_pool_data: AccountLoader<'info, CoordinatorPoolData>,

    #[account(
        init,
        payer = payer,
        space = ANCHOR_DISCRIMINATOR + CoordinatorPoolConfig::INIT_SPACE,
        seeds = [COORDINATOR_POOL_CONFIG.as_bytes()], bump
    )]
    pub pool_config: Account<'info, CoordinatorPoolConfig>,

    #[account(
        token::mint = config_account.crnch_mint,
    )]
    pub slash_custody: Account<'info, TokenAccount>,

    pub system_program: Program<'info, System>,
}

pub fn initialize_pool(
    ctx: Context<InitializePool>,
    reward_program_authority: Pubkey,
    y: frac64,
    coordinator_min_activation_amount: u64,
) -> Result<()> {
    let global_config: &Account<'_, staking::state::StakingConfig> = &ctx.accounts.config_account;
    let pool_config = &mut ctx.accounts.pool_config;

    require_gte!(FRAC_64_MULTIPLIER / 100, y, CoordinatorPoolError::InvalidY);

    pool_config.coordinator_pool_data = ctx.accounts.coordinator_pool_data.key();
    pool_config.reward_program_authority = reward_program_authority;
    pool_config.proposed_reward_program_authority = None;
    pool_config.crnch_mint = global_config.crnch_mint;
    pool_config.y = y;
    pool_config.slash_custody = ctx.accounts.slash_custody.key();
    pool_config.coordinator_min_activation_amount = coordinator_min_activation_amount;

    let mut coordinator_pool_data = ctx.accounts.coordinator_pool_data.load_init()?;
    coordinator_pool_data.last_updated_epoch = get_current_epoch()? - 1;

    msg!(
        "Initialized coordinator pool set pooldata last updated epoch to {}",
        get_current_epoch()? - 1
    );

    Ok(())
}
