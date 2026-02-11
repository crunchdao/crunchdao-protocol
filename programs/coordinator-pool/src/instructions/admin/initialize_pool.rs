use anchor_lang::prelude::*;

use crate::errors::CoordinatorPoolError;
use crate::state::address_index_map::AddressIndexMapper;
use crate::utils::clock::get_current_epoch;
use crate::{
    constants::*, state::config::CoordinatorPoolConfig,
    state::coordinator_pool::CoordinatorPoolData,
    state::emission_checkpoint::EmissionCheckpointsBuffer,
};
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

    #[account(zero)]
    pub emission_checkpoints_buffer: AccountLoader<'info, EmissionCheckpointsBuffer>,

    #[account(zero)]
    pub address_index_map: AccountLoader<'info, AddressIndexMapper>,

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
    base_emission: u64,
    coordinator_min_activation_selfstake: u64,
    coordinator_min_active_stake: u64,
    coordinator_max_effective_stake: u64,
    coordinator_fund_pct: u64,
    staker_fund_pct: u64,
    max_delegator_slash_ratio: u64,
) -> Result<()> {
    require!(
        max_delegator_slash_ratio <= 1_000_000,
        CoordinatorPoolError::InvalidMaxDelegatorSlashRatio
    );

    let global_config: &Account<'_, staking::state::StakingConfig> = &ctx.accounts.config_account;
    let pool_config = &mut ctx.accounts.pool_config;

    pool_config.coordinator_pool_data = ctx.accounts.coordinator_pool_data.key();
    pool_config.emission_checkpoints_buffer = ctx.accounts.emission_checkpoints_buffer.key();
    pool_config.address_index_map = ctx.accounts.address_index_map.key();
    pool_config.reward_program_authority = reward_program_authority;
    pool_config.proposed_reward_program_authority = None;
    pool_config.crnch_mint = global_config.crnch_mint;
    pool_config.base_emission = base_emission;
    pool_config.coordinator_min_activation_selfstake = coordinator_min_activation_selfstake;
    pool_config.coordinator_min_active_stake = coordinator_min_active_stake;
    pool_config.coordinator_max_effective_stake = coordinator_max_effective_stake;
    pool_config.coordinator_fund_pct = coordinator_fund_pct;
    pool_config.staker_fund_pct = staker_fund_pct;
    pool_config.max_delegator_slash_ratio = max_delegator_slash_ratio;
    pool_config.slash_custody = ctx.accounts.slash_custody.key();

    let mut coordinator_pool_data = ctx.accounts.coordinator_pool_data.load_init()?;
    coordinator_pool_data.last_updated_epoch = get_current_epoch()? - 1;

    let mut emission_checkpoints = ctx.accounts.emission_checkpoints_buffer.load_init()?;
    emission_checkpoints.last_processed_epoch = get_current_epoch()? - 1;
    emission_checkpoints.checkpoint_events.checkpoint_counts = [0; MAX_COORDINATORS];

    // Load the address_index_map to initialize it (zero-copy accounts are already zero-initialized)
    ctx.accounts.address_index_map.load_init()?;

    msg!(
        "Initialized coordinator pool set pooldata last updated epoch to {}",
        get_current_epoch()? - 1
    );
    msg!(
        "Initialized emission checkpoints buffer at {}",
        ctx.accounts.emission_checkpoints_buffer.key()
    );

    Ok(())
}
