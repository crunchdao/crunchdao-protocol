use anchor_lang::prelude::*;

use crate::constants::*;
use crate::errors::StakingPoolError;
use crate::utils::clock::get_current_epoch;
use crate::utils::types::frac64;

#[derive(Accounts)]
pub struct InitializePool<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    /*
    #[account(
        seeds = [staking::context::CONFIG_SEED.as_bytes()],
        bump,
        seeds::program = staking::ID,
    )]
    pub config_account: Account<'info, staking::state::global_config::GlobalConfig>,

    #[account(zero)]
    pub pool_data: AccountLoader<'info, PoolData>,

    #[account(init, payer = payer, seeds = [POOL_CONFIG.as_bytes()], space = PoolConfig::LEN, bump)]
    pub pool_config: Account<'info, PoolConfig>,

    #[account(
        token::mint = config_account.pyth_token_mint,
    )]
    pub slash_custody: Account<'info, TokenAccount>,*/
    pub system_program: Program<'info, System>,
}

pub fn initialize_pool(
    ctx: Context<InitializePool>,
    reward_program_authority: Pubkey,
    y: frac64,
) -> Result<()> {
    /*let global_config = &ctx.accounts.config_account;
        let pool_config = &mut ctx.accounts.pool_config;

        require_gte!(FRAC_64_MULTIPLIER / 100, y, StakingPoolError::InvalidY);

        pool_config.pool_data = ctx.accounts.pool_data.key();
        pool_config.reward_program_authority = reward_program_authority;
        pool_config.pyth_token_mint = global_config.pyth_token_mint;
        pool_config.y = y;
        pool_config.slash_custody = ctx.accounts.slash_custody.key();

        let mut pool_data = ctx.accounts.pool_data.load_init()?;
        pool_data.last_updated_epoch = get_current_epoch()? - 1;
    */
    Ok(())
}
